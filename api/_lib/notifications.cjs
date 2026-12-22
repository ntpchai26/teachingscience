const { createHash, randomUUID } = require('node:crypto')
const { requireAccount } = require('./auth.cjs')
const { getDatabase } = require('./database.cjs')
const { assertSameOrigin, handleError, HttpError, readJson, sendJson } = require('./http.cjs')

const notificationExpiryMs = 90 * 24 * 60 * 60 * 1000
const allowedPushHosts = new Set([
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
])

function createStudentNotification({ type, title, body, section, subjectId, chapterId, questionId }) {
  const createdAt = new Date()
  const notification = {
    _id: randomUUID(),
    type,
    title: String(title).trim().slice(0, 160),
    body: String(body).trim().slice(0, 300),
    createdAt,
    expiresAt: new Date(createdAt.getTime() + notificationExpiryMs),
  }
  if (section) notification.section = section
  if (subjectId) notification.subjectId = subjectId
  if (chapterId) notification.chapterId = chapterId
  if (questionId) notification.questionId = questionId
  return notification
}

function pushConfig() {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return null
  return { publicKey: VAPID_PUBLIC_KEY, privateKey: VAPID_PRIVATE_KEY, subject: VAPID_SUBJECT }
}

function validatePushEndpoint(value) {
  if (typeof value !== 'string' || value.length > 4096) {
    throw new HttpError(400, 'A valid browser push endpoint is required.')
  }
  let endpoint
  try {
    endpoint = new URL(value)
  } catch {
    throw new HttpError(400, 'A valid browser push endpoint is required.')
  }
  const hostAllowed = allowedPushHosts.has(endpoint.hostname) ||
    endpoint.hostname.endsWith('.notify.windows.com')
  if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password ||
    (endpoint.port && endpoint.port !== '443') || !hostAllowed) {
    throw new HttpError(400, 'This browser push endpoint is not supported.')
  }
  return endpoint.toString()
}

function validatePushSubscription(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    !value.keys || typeof value.keys !== 'object') {
    throw new HttpError(400, 'A valid browser push subscription is required.')
  }
  const endpoint = validatePushEndpoint(value.endpoint)
  const { p256dh, auth } = value.keys
  const validKey = key => typeof key === 'string' && key.length <= 256 && /^[A-Za-z0-9_-]+$/.test(key)
  if (!validKey(p256dh) || !validKey(auth)) {
    throw new HttpError(400, 'The browser push subscription keys are invalid.')
  }
  return { endpoint, keys: { p256dh, auth } }
}

async function sendStudentPushNotifications(database, notification) {
  const subscriptions = database.collection('push_subscriptions')
  const config = pushConfig()
  if (!config) {
    return { configured: false, subscribers: 0, sent: 0, failed: 0 }
  }

  let records
  try {
    records = await subscriptions.find({}).toArray()
  } catch (error) {
    console.error('Could not load browser push subscriptions:', error.message)
    return {
      configured: true,
      subscribers: 0,
      sent: 0,
      failed: 1,
      error: 'Could not load browser push subscriptions.',
    }
  }
  if (!records.length) return { configured: true, subscribers: 0, sent: 0, failed: 0 }

  let webPush
  try {
    webPush = await import('web-push')
  } catch (error) {
    console.error('Could not load browser push library:', error.message)
    return {
      configured: true,
      subscribers: records.length,
      sent: 0,
      failed: records.length,
      error: 'Browser push library could not be loaded.',
    }
  }

  try {
    webPush.setVapidDetails(config.subject, config.publicKey, config.privateKey)
  } catch (error) {
    console.error('Browser push configuration is invalid:', error.message)
    return {
      configured: false,
      subscribers: records.length,
      sent: 0,
      failed: records.length,
      error: 'Browser push configuration is invalid.',
    }
  }

  let sent = 0
  let failed = 0
  const payload = JSON.stringify({
    title: notification.title,
    body: notification.body,
    data: {
      notificationId: String(notification._id),
      section: notification.section,
      subjectId: notification.subjectId,
      chapterId: notification.chapterId,
      questionId: notification.questionId,
    },
  })

  await Promise.all(records.map(async record => {
    try {
      await webPush.sendNotification(record.subscription, payload)
      sent += 1
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        try {
          await subscriptions.deleteOne({ _id: record._id })
        } catch {
          failed += 1
          console.error('Could not remove an expired browser push subscription.')
        }
        return
      }
      failed += 1
      console.error('Browser push delivery failed with status:', error.statusCode || 'unknown')
    }
  }))

  return { configured: true, subscribers: records.length, sent, failed }
}

async function requireStudent(req, res, database) {
  return requireAccount(req, res, database, ['student', 'teacher', 'admin'])
}

async function handleNotifications(req, res, database, account) {
  if (req.method === 'GET') {
    const records = await database.collection('notifications')
      .find({ expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray()
    const ids = records.map(record => record._id)
    const readRecords = ids.length
      ? await database.collection('notification_reads')
        .find({ userId: account.id, notificationId: { $in: ids } })
        .toArray()
      : []
    const readIds = new Set(readRecords.map(record => record.notificationId))
    sendJson(res, 200, {
      notifications: records.map(record => ({
        id: String(record._id),
        type: record.type,
        title: record.title,
        body: record.body,
        section: record.section,
        subjectId: record.subjectId,
        chapterId: record.chapterId,
        questionId: record.questionId,
        createdAt: record.createdAt,
        read: readIds.has(String(record._id)),
      })),
    })
    return
  }

  if (req.method === 'POST') {
    assertSameOrigin(req)
    const body = await readJson(req, 16 * 1024)
    if (!Array.isArray(body.notificationIds) || body.notificationIds.length > 30 ||
      body.notificationIds.some(id => typeof id !== 'string' || id.length > 64)) {
      throw new HttpError(400, 'Choose valid notifications to mark as read.')
    }
    const collection = database.collection('notification_reads')
    await Promise.all(body.notificationIds.map(notificationId => collection.updateOne(
      { userId: account.id, notificationId },
      { $setOnInsert: { userId: account.id, notificationId, readAt: new Date() } },
      { upsert: true },
    )))
    sendJson(res, 200, { success: true })
    return
  }

  res.setHeader('Allow', 'GET, POST')
  sendJson(res, 405, { error: 'Method not allowed.' })
}

async function handleSubscription(req, res, database, account) {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.setHeader('Allow', 'POST, DELETE')
    sendJson(res, 405, { error: 'Method not allowed.' })
    return
  }
  assertSameOrigin(req)
  const body = await readJson(req, 16 * 1024)
  const subscriptions = database.collection('push_subscriptions')

  if (req.method === 'DELETE') {
    const endpoint = validatePushEndpoint(body.endpoint)
    const id = createHash('sha256').update(endpoint).digest('hex')
    await subscriptions.deleteOne({ _id: id, userId: account.id })
    sendJson(res, 200, { success: true })
    return
  }

  if (!pushConfig()) throw new HttpError(503, 'Browser push notifications are not configured yet.')
  const subscription = validatePushSubscription(body)
  const id = createHash('sha256').update(subscription.endpoint).digest('hex')
  const now = new Date()
  await subscriptions.updateOne(
    { _id: id },
    {
      $set: { userId: account.id, subscription, updatedAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  )
  sendJson(res, 200, { success: true })
}

async function handlePushKey(req, res, database, account) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    sendJson(res, 405, { error: 'Method not allowed.' })
    return
  }
  const config = pushConfig()
  sendJson(res, 200, { publicKey: config?.publicKey || null, enabled: Boolean(config) })
}

async function handler(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost')
    const action = url.searchParams.get('operation') || url.searchParams.get('action')
    if (!['notifications', 'key', 'subscription'].includes(action)) {
      sendJson(res, 404, { error: 'Notification endpoint was not found.' })
      return
    }
    const { database } = await getDatabase()
    const account = await requireStudent(req, res, database)
    if (!account) return

    if (action === 'notifications') {
      await handleNotifications(req, res, database, account)
    } else if (action === 'key') {
      await handlePushKey(req, res, database, account)
    } else {
      await handleSubscription(req, res, database, account)
    }
  } catch (error) {
    handleError(res, error)
  }
}

module.exports = {
  createStudentNotification,
  handler,
  sendStudentPushNotifications,
  validatePushEndpoint,
  validatePushSubscription,
}
