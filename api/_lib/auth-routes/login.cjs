const { createUserSessionCookie } = require('../auth.cjs')
const { getDatabase } = require('../database.cjs')
const { assertSameOrigin, handleError, readJson, requireMethod, sendJson } = require('../http.cjs')
const { verifyPassword } = require('../passwords.cjs')

module.exports = async function handler(req, res) {
  if (!requireMethod(req, res, 'POST')) return
  try {
    assertSameOrigin(req)
    const body = await readJson(req, 16 * 1024)
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = typeof body.password === 'string' ? body.password : ''
    if (!email || email.length > 254 || !password || password.length > 128) {
      sendJson(res, 400, { error: 'Enter your email and password.' })
      return
    }

    const { database } = await getDatabase()
    const user = await database.collection('users').findOne({ email })
    if (!user || !verifyPassword(password, user.passwordHash || '')) {
      sendJson(res, 401, { error: 'Email or password is incorrect.' })
      return
    }
    if (user.status === 'suspended') {
      sendJson(res, 403, { error: 'This account is suspended. Contact an administrator.' })
      return
    }
    if (user.status !== 'active') {
      sendJson(res, 403, { error: 'This account has not been set up yet. Ask an administrator for a setup link.' })
      return
    }

    await database.collection('users').updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } })
    res.setHeader('Set-Cookie', createUserSessionCookie(user))
    sendJson(res, 200, {
      account: { id: String(user._id), name: user.name, email: user.email, role: user.role },
    })
  } catch (error) {
    handleError(res, error)
  }
}
