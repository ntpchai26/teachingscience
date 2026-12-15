const { randomUUID } = require('node:crypto')
const { ObjectId } = require('mongodb')
const { getDatabase } = require('../database.cjs')
const { isAdminSession, requireAccount } = require('../auth.cjs')
const { normalizeMcqPayload, validateContentTitle, validateCourseTarget, validateSubjectId } = require('../course-content.cjs')
const { assertSameOrigin, handleError, HttpError, readJson, sendJson } = require('../http.cjs')
const { createStudentNotification, sendStudentPushNotifications } = require('../notifications.cjs')

function requestUrl(req) {
  return new URL(req.url, 'http://localhost')
}

function publicItem(item) {
  return {
    id: String(item._id),
    title: item.title,
    type: item.type,
    section: item.section,
    subjectId: item.subjectId,
    payload: item.type === 'mcq' ? item.payload : undefined,
    fileUrl: item.type === 'pdf' ? `/api/content/file?id=${encodeURIComponent(item._id)}` : undefined,
    authorName: item.authorName,
    createdAt: item.createdAt,
  }
}

module.exports = async function handler(req, res) {
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PUT, DELETE')
    sendJson(res, 405, { error: 'Method not allowed.' })
    return
  }

  try {
    if (req.method !== 'GET') assertSameOrigin(req)
    const { client, database, contentBucket } = await getDatabase()
    const items = database.collection('content_items')

    if (req.method === 'GET') {
      const url = requestUrl(req)
      const section = url.searchParams.get('section') || ''
      const subjectId = url.searchParams.get('subjectId') || ''
      const allSections = section === 'all'
      if (allSections) {
        if (subjectId) validateSubjectId(subjectId)
      } else {
        validateCourseTarget(section, subjectId)
      }
      const includeAll = url.searchParams.get('all') === '1'
      if (includeAll && !await requireAccount(req, res, database, ['admin'])) return
      const filter = {}
      if (subjectId) filter.subjectId = subjectId
      if (allSections) filter.type = 'mcq'
      else filter.section = section
      if (!includeAll) filter.status = 'published'
      const records = await items.find(filter).sort({ createdAt: -1 }).toArray()
      sendJson(res, 200, { items: records.map(publicItem) })
      return
    }

    if (req.method === 'POST') {
      const author = await requireAccount(req, res, database, ['teacher', 'admin'])
      if (!author) return
      const body = await readJson(req, 2 * 1024 * 1024)
      validateCourseTarget(body.section, body.subjectId)
      const title = validateContentTitle(body.title)
      if (body.type !== 'mcq') throw new HttpError(400, 'Upload PDF files using the PDF upload form.')
      const payload = normalizeMcqPayload(body.payload)
      const item = {
        _id: randomUUID(),
        title,
        type: 'mcq',
        section: body.section,
        subjectId: body.subjectId,
        payload,
        status: 'published',
        authorId: author.id,
        authorName: author.name,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
      const notification = createStudentNotification({
        type: 'course-content',
        title: `New course content: ${title}`,
        body: `New ${item.type === 'mcq' ? 'MCQ practice' : 'PDF resource'} is available for ${item.subjectId}.`,
        section: item.section,
        subjectId: item.subjectId,
        contentId: item._id,
      })
      const session = client.startSession()
      try {
        await session.withTransaction(async () => {
          await items.insertOne(item, { session })
          await database.collection('notifications').insertOne(notification, { session })
        })
      } finally {
        await session.endSession()
      }
      const push = await sendStudentPushNotifications(database, notification)
      sendJson(res, 201, { item: publicItem(item), notificationDelivery: { inApp: true, push } })
      return
    }

    if (!isAdminSession(req)) {
      sendJson(res, 401, { error: 'Admin sign-in is required.' })
      return
    }

    const body = await readJson(req, 2 * 1024 * 1024)
    if (typeof body.id !== 'string' || body.id.length > 64) throw new HttpError(400, 'Choose valid content.')
    const existing = await items.findOne({ _id: body.id })
    if (!existing) throw new HttpError(404, 'Content was not found.')

    if (req.method === 'PUT') {
      const update = { updatedAt: new Date() }
      if (body.title !== undefined) update.title = validateContentTitle(body.title)
      if (body.section !== undefined || body.subjectId !== undefined) {
        const section = body.section ?? existing.section
        const subjectId = body.subjectId ?? existing.subjectId
        validateCourseTarget(section, subjectId)
        update.section = section
        update.subjectId = subjectId
      }
      if (body.payload !== undefined) {
        if (existing.type !== 'mcq') throw new HttpError(400, 'PDF content can only have its title or course location updated.')
        update.payload = normalizeMcqPayload(body.payload)
      }
      await items.updateOne({ _id: existing._id }, { $set: update })
      sendJson(res, 200, { item: publicItem({ ...existing, ...update }) })
      return
    }

    if (existing.type === 'pdf' && existing.fileId) {
      await contentBucket.delete(new ObjectId(existing.fileId))
    }
    await items.deleteOne({ _id: existing._id })
    sendJson(res, 200, { success: true })
  } catch (error) {
    handleError(res, error)
  }
}
