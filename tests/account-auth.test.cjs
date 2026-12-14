const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const auth = require('../api/_lib/auth.cjs')
const databaseModule = require('../api/_lib/database.cjs')
const { hashPassword } = require('../api/_lib/passwords.cjs')

const originalEnvironment = {
  ADMIN_USERNAME: process.env.ADMIN_USERNAME,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
}
const originalGetDatabase = databaseModule.getDatabase
const users = new Map()
const resetTokens = new Map()
const userRecords = new Map([
  ['push_subscriptions', new Map()],
  ['notification_reads', new Map()],
])
let databaseUnavailable = false

const userCollection = {
  async findOne(filter) {
    if (filter.email) return [...users.values()].find(user => user.email === filter.email) || null
    const user = users.get(filter._id)
    if (!user || (filter.role?.$in && !filter.role.$in.includes(user.role)) ||
      (typeof filter.role === 'string' && filter.role !== user.role) ||
      (filter.status && filter.status !== user.status)) return null
    return user
  },
  find() {
    return {
      sort() { return this },
      async toArray() { return [...users.values()] },
    }
  },
  async insertOne(user) {
    users.set(user._id, user)
    return { insertedId: user._id }
  },
  async updateOne(filter, update) {
    const user = users.get(filter._id)
    if (!user || (filter.status && user.status !== filter.status) ||
      (typeof filter.role === 'string' && user.role !== filter.role) ||
      (filter.role?.$in && !filter.role.$in.includes(user.role))) return { matchedCount: 0 }
    Object.assign(user, update.$set || {})
    if (update.$inc) {
      for (const [field, amount] of Object.entries(update.$inc)) user[field] = (user[field] || 0) + amount
    }
    return { matchedCount: 1 }
  },
  async deleteOne(filter) {
    const user = users.get(filter._id)
    if (!user || (filter.role?.$in && !filter.role.$in.includes(user.role))) return { deletedCount: 0 }
    users.delete(filter._id)
    return { deletedCount: 1 }
  },
}

const tokenCollection = {
  async deleteMany(filter) {
    let deletedCount = 0
    for (const [id, token] of resetTokens) {
      if (token.userId === filter.userId) {
        resetTokens.delete(id)
        deletedCount += 1
      }
    }
    return { deletedCount }
  },
  async insertOne(token) {
    resetTokens.set(token._id, token)
    return { insertedId: token._id }
  },
  async findOneAndDelete(filter) {
    const token = resetTokens.get(filter._id)
    if (!token || token.expiresAt <= filter.expiresAt.$gt) return null
    resetTokens.delete(filter._id)
    return token
  },
}

databaseModule.getDatabase = async () => {
  if (databaseUnavailable) throw new Error('Database unavailable in this test.')
  return {
    database: {
      collection(name) {
        if (name === 'users') return userCollection
        if (name === 'user_reset_tokens') return tokenCollection
        if (userRecords.has(name)) {
          return {
            async deleteMany(filter) {
              const records = userRecords.get(name)
              let deletedCount = 0
              for (const [id, record] of records) {
                if (record.userId === filter.userId) {
                  records.delete(id)
                  deletedCount += 1
                }
              }
              return { deletedCount }
            },
          }
        }
        throw new Error(`Unexpected collection: ${name}`)
      },
    },
  }
}

const createUserHandler = require('../api/admin/users.js')
const resetAccountHandler = createUserHandler
const authHandler = require('../api/auth.js')
let adminCookie

before(() => {
  process.env.ADMIN_USERNAME = 'account-admin'
  process.env.ADMIN_PASSWORD = 'admin-password'
  process.env.ADMIN_SESSION_SECRET = 'account-test-secret-that-is-long-enough'
  adminCookie = auth.createSessionCookie('account-admin').split(';')[0]
})

after(() => {
  databaseModule.getDatabase = originalGetDatabase
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

test('anonymous and environment-admin session checks do not require MongoDB', async () => {
  databaseUnavailable = true
  const result = await call(authHandler, { method: 'GET', url: '/api/auth?action=session', cookie: null })
  const adminResult = await call(authHandler, { method: 'GET', url: '/api/auth?action=session', cookie: adminCookie })
  databaseUnavailable = false
  assert.equal(result.status, 200)
  assert.equal(result.body.authenticated, false)
  assert.equal(adminResult.status, 200)
  assert.equal(adminResult.body.account.role, 'admin')
})

async function call(handler, { method = 'POST', url = '/', body, cookie, origin = 'https://science.test' } = {}) {
  const headers = { host: 'science.test', origin }
  if (cookie) headers.cookie = cookie
  const req = { method, url, headers, body }
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value },
    end(value) { this.body = value },
  }
  await handler(req, res)
  return { status: res.statusCode, headers: res.headers, body: JSON.parse(res.body) }
}

test('admin setup link activates an account once, then the user can sign in', async () => {
  users.clear()
  resetTokens.clear()
  const created = await call(createUserHandler, {
    body: { name: 'Student Example', email: 'student@example.test', role: 'student' },
    cookie: adminCookie,
  })
  assert.equal(created.status, 201)
  assert.equal(created.body.user.status, 'pending')
  assert.equal(created.body.user.role, 'student')

  const setupUrl = new URL(created.body.setupPath, 'https://science.test')
  const token = setupUrl.searchParams.get('token')
  assert.ok(token)
  const storedToken = [...resetTokens.values()][0]
  assert.notEqual(storedToken._id, token)
  assert.equal(storedToken.purpose, 'setup')
  assert.ok(storedToken.expiresAt.getTime() > Date.now())

  const password = 'a-long-private-password'
  const activated = await call(authHandler, {
    url: '/api/auth?action=reset',
    body: { token, password },
  })
  assert.equal(activated.status, 200)
  assert.equal(users.get(created.body.user.id).status, 'active')
  assert.equal(users.get(created.body.user.id).passwordHash.includes(password), false)

  const reused = await call(authHandler, {
    url: '/api/auth?action=reset',
    body: { token, password },
  })
  assert.equal(reused.status, 400)

  const signedIn = await call(authHandler, {
    url: '/api/auth?action=login',
    body: { email: 'student@example.test', password },
  })
  assert.equal(signedIn.status, 200)
  assert.match(signedIn.headers['Set-Cookie'], /^science_account=/)

  const cookie = signedIn.headers['Set-Cookie'].split(';')[0]
  const session = await call(authHandler, {
    method: 'GET',
    url: '/api/auth?action=session',
    origin: undefined,
    cookie,
  })
  assert.equal(session.status, 200)
  assert.equal(session.body.account.role, 'student')

  const resetLinkResult = await call(resetAccountHandler, {
    url: '/api/admin/users?action=reset',
    body: { userId: created.body.user.id },
    cookie: adminCookie,
  })
  assert.equal(resetLinkResult.status, 200)
  const resetToken = new URL(resetLinkResult.body.resetPath, 'https://science.test').searchParams.get('token')
  const reset = await call(authHandler, {
    url: '/api/auth?action=reset',
    body: { token: resetToken, password: 'a-different-long-password' },
  })
  assert.equal(reset.status, 200)
  const invalidatedSession = await call(authHandler, {
    method: 'GET',
    url: '/api/auth?action=session',
    cookie,
  })
  assert.equal(invalidatedSession.body.authenticated, false)

  const expiredLinkResult = await call(resetAccountHandler, {
    url: '/api/admin/users?action=reset',
    body: { userId: created.body.user.id },
    cookie: adminCookie,
  })
  const expiredToken = new URL(expiredLinkResult.body.resetPath, 'https://science.test').searchParams.get('token')
  const expiredRecord = [...resetTokens.values()][0]
  expiredRecord.expiresAt = new Date(Date.now() - 1000)
  const expired = await call(authHandler, {
    url: '/api/auth?action=reset',
    body: { token: expiredToken, password: 'another-long-password' },
  })
  assert.equal(expired.status, 400)
})

test('admin can list accounts and suspend or reactivate users with session revocation', async () => {
  users.clear()
  const user = {
    _id: 'managed-user',
    name: 'Managed Student',
    email: 'managed@example.test',
    role: 'student',
    status: 'active',
    passwordHash: hashPassword('managed-account-password'),
    sessionVersion: 0,
    createdAt: new Date(),
  }
  users.set(user._id, user)
  const userCookie = auth.createUserSessionCookie(user).split(';')[0]

  const denied = await call(createUserHandler, {
    method: 'PATCH',
    body: { userId: user._id, status: 'suspended' },
  })
  assert.equal(denied.status, 401)

  const listed = await call(createUserHandler, { method: 'GET', cookie: adminCookie })
  assert.equal(listed.status, 200)
  assert.equal(listed.body.users.length, 1)
  assert.equal('passwordHash' in listed.body.users[0], false)

  const suspended = await call(createUserHandler, {
    method: 'PATCH',
    body: { userId: user._id, status: 'suspended' },
    cookie: adminCookie,
  })
  assert.equal(suspended.status, 200)
  assert.equal(suspended.body.user.status, 'suspended')
  assert.equal(user.sessionVersion, 1)
  const revokedSession = await call(authHandler, { method: 'GET', url: '/api/auth?action=session', cookie: userCookie })
  assert.equal(revokedSession.body.authenticated, false)
  const suspendedLogin = await call(authHandler, {
    url: '/api/auth?action=login',
    body: { email: user.email, password: 'managed-account-password' },
  })
  assert.equal(suspendedLogin.status, 403)
  assert.match(suspendedLogin.body.error, /account is suspended/i)

  const reactivated = await call(createUserHandler, {
    method: 'PATCH',
    body: { userId: user._id, status: 'active' },
    cookie: adminCookie,
  })
  assert.equal(reactivated.status, 200)
  assert.equal(user.sessionVersion, 2)
  const freshCookie = auth.createUserSessionCookie(user).split(';')[0]
  const activeSession = await call(authHandler, { method: 'GET', url: '/api/auth?action=session', cookie: freshCookie })
  assert.equal(activeSession.body.authenticated, true)
})

test('admin deletion removes account tokens and user-specific records without deleting admin records', async () => {
  users.clear()
  resetTokens.clear()
  const userId = 'user-to-delete'
  users.set(userId, { _id: userId, name: 'Delete Me', email: 'delete@example.test', role: 'teacher' })
  users.set('protected-admin', { _id: 'protected-admin', role: 'admin' })
  resetTokens.set('token-for-user', { _id: 'token-for-user', userId })
  userRecords.get('push_subscriptions').set('push-for-user', { userId })
  userRecords.get('notification_reads').set('read-for-user', { userId })

  const deleted = await call(createUserHandler, {
    method: 'DELETE',
    body: { userId },
    cookie: adminCookie,
  })
  assert.equal(deleted.status, 200)
  assert.equal(users.has(userId), false)
  assert.equal(resetTokens.has('token-for-user'), false)
  assert.equal(userRecords.get('push_subscriptions').has('push-for-user'), false)
  assert.equal(userRecords.get('notification_reads').has('read-for-user'), false)

  const protectedDelete = await call(createUserHandler, {
    method: 'DELETE',
    body: { userId: 'protected-admin' },
    cookie: adminCookie,
  })
  assert.equal(protectedDelete.status, 404)
  assert.equal(users.has('protected-admin'), true)
})
