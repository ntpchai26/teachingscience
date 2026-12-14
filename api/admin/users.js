const { requireAdmin } = require('../_lib/auth.cjs')
const { getDatabase } = require('../_lib/database.cjs')
const { assertSameOrigin, handleError, readJson, requireMethod, sendJson } = require('../_lib/http.cjs')
const { createSetupLink, createUserRecord } = require('../_lib/user-management.cjs')

function accountSummary(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt || null,
  }
}

module.exports = async function handler(req, res) {
  const action = new URL(req.url, 'http://localhost').searchParams.get('action')
  if (action === 'reset') {
    return require('../_lib/admin-user-reset.cjs')(req, res)
  }

  if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PATCH, DELETE')
    sendJson(res, 405, { error: 'Method not allowed.' })
    return
  }

  try {
    if (req.method !== 'GET') assertSameOrigin(req)
    if (!requireAdmin(req, res)) return
    const { database } = await getDatabase()

    if (req.method === 'GET') {
      const users = await database.collection('users')
        .find({}, { projection: { passwordHash: 0 } })
        .sort({ createdAt: -1 })
        .toArray()
      sendJson(res, 200, { users: users.map(accountSummary) })
      return
    }

    if (req.method === 'PATCH') {
      const body = await readJson(req, 16 * 1024)
      const userId = typeof body.userId === 'string' ? body.userId : ''
      const status = body.status
      if (!userId || userId.length > 100 || !['active', 'suspended'].includes(status)) {
        sendJson(res, 400, { error: 'Choose a valid user and account status.' })
        return
      }

      const users = database.collection('users')
      const currentUser = await users.findOne({
        _id: userId,
        role: { $in: ['student', 'teacher'] },
      })
      if (!currentUser) {
        sendJson(res, 404, { error: 'Account not found.' })
        return
      }
      if (!['active', 'suspended'].includes(currentUser.status) || currentUser.status === status) {
        sendJson(res, 409, { error: 'This account cannot be changed to that status.' })
        return
      }

      const updatedAt = new Date()
      const result = await users.updateOne(
        { _id: userId, status: currentUser.status, role: { $in: ['student', 'teacher'] } },
        { $set: { status, updatedAt }, $inc: { sessionVersion: 1 } },
      )
      if (!result.matchedCount) {
        sendJson(res, 409, { error: 'The account changed before this update. Refresh the list and try again.' })
        return
      }
      sendJson(res, 200, {
        user: accountSummary({ ...currentUser, status, updatedAt }),
      })
      return
    }

    if (req.method === 'DELETE') {
      const body = await readJson(req, 16 * 1024)
      const userId = typeof body.userId === 'string' ? body.userId : ''
      if (!userId || userId.length > 100) {
        sendJson(res, 400, { error: 'Choose a valid account to delete.' })
        return
      }

      const users = database.collection('users')
      const currentUser = await users.findOne({
        _id: userId,
        role: { $in: ['student', 'teacher'] },
      })
      if (!currentUser) {
        sendJson(res, 404, { error: 'Account not found.' })
        return
      }

      await Promise.all([
        database.collection('user_reset_tokens').deleteMany({ userId }),
        database.collection('push_subscriptions').deleteMany({ userId }),
        database.collection('notification_reads').deleteMany({ userId }),
      ])
      const result = await users.deleteOne({
        _id: userId,
        role: { $in: ['student', 'teacher'] },
      })
      if (!result.deletedCount) {
        sendJson(res, 409, { error: 'The account changed before deletion. Refresh the list and try again.' })
        return
      }

      sendJson(res, 200, { success: true })
      return
    }

    const body = await readJson(req, 16 * 1024)
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const role = body.role
    if (!name || name.length > 100) {
      sendJson(res, 400, { error: 'Name must contain 1 to 100 characters.' })
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      sendJson(res, 400, { error: 'Enter a valid email address.' })
      return
    }
    if (!['student', 'teacher'].includes(role)) {
      sendJson(res, 400, { error: 'Choose student or teacher for the account role.' })
      return
    }

    const user = createUserRecord({ name, email, role, createdBy: process.env.ADMIN_USERNAME || 'admin' })
    try {
      await database.collection('users').insertOne(user)
    } catch (error) {
      if (error.code === 11000) {
        sendJson(res, 409, { error: 'An account with that email already exists.' })
        return
      }
      throw error
    }
    const setupPath = await createSetupLink(database, user._id, 'setup')
    sendJson(res, 201, { user: accountSummary(user), setupPath })
  } catch (error) {
    handleError(res, error)
  }
}
