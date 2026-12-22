const { randomUUID } = require('node:crypto')
const { ObjectId } = require('mongodb')
const subjects = require('../../src/subjects.json')
const { getDatabase } = require('./database.cjs')
const { requireAccount } = require('./auth.cjs')
const { validateSubjectId } = require('./course-content.cjs')
const { assertSameOrigin, handleError, HttpError, readJson, requireMethod, sendJson } = require('./http.cjs')
const { createStudentNotification, sendStudentPushNotifications } = require('./notifications.cjs')

const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const questionLimitPerDay = 5
const answerLimitPerDay = 10
const allowedImages = new Set(['image/jpeg', 'image/png', 'image/webp'])
const subjectNames = new Map(subjects.map(subject => [subject.id, subject.name]))

async function readObjectBody(req, maxBytes) {
  const body = await readJson(req, maxBytes)
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'A valid JSON object is required.')
  }
  return body
}

function normalizeText(value, label, maxLength) {
  if (typeof value !== 'string') throw new HttpError(400, `${label} must be text.`)
  const text = value.trim()
  if (text.length > maxLength) throw new HttpError(400, `${label} must be ${maxLength} characters or fewer.`)
  return text
}

function parseImage(value) {
  if (value === undefined || value === null) return null
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
    !allowedImages.has(value.contentType) || typeof value.data !== 'string' ||
    value.data.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 4 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.data)) {
    throw new HttpError(400, 'Upload a JPEG, PNG, or WebP image under 2 MB.')
  }
  const data = Buffer.from(value.data, 'base64')
  if (!data.length || data.length > MAX_IMAGE_BYTES || data.toString('base64') !== value.data) {
    throw new HttpError(400, 'Upload a JPEG, PNG, or WebP image under 2 MB.')
  }
  const validSignature = value.contentType === 'image/png'
    ? data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : value.contentType === 'image/jpeg'
      ? data.length >= 3 && data.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
      : data.length >= 12 && data.subarray(0, 4).toString('ascii') === 'RIFF' &&
        data.subarray(8, 12).toString('ascii') === 'WEBP'
  if (!validSignature) throw new HttpError(400, 'The image file type does not match its contents.')
  const extension = value.contentType === 'image/jpeg' ? 'jpg' : value.contentType.slice(6)
  return { data, contentType: value.contentType, extension }
}

function normalizeVideoUrl(value) {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'string' || value.length > 2048) {
    throw new HttpError(400, 'Enter a valid YouTube or Vimeo video link.')
  }
  let url
  try {
    url = new URL(value)
  } catch {
    throw new HttpError(400, 'Enter a valid YouTube or Vimeo video link.')
  }
  const hostname = url.hostname.toLowerCase()
  const supportedHost = hostname === 'youtu.be' ||
    hostname === 'youtube.com' || hostname.endsWith('.youtube.com') ||
    hostname === 'vimeo.com' || hostname.endsWith('.vimeo.com')
  if (url.protocol !== 'https:' || !supportedHost || url.username || url.password) {
    throw new HttpError(400, 'Video links must use HTTPS and point to YouTube or Vimeo.')
  }
  return url.toString()
}

async function storeImage(bucket, image, ownerId) {
  if (!image) return null
  const upload = bucket.openUploadStream(`${randomUUID()}.${image.extension}`, {
    metadata: { contentType: image.contentType, ownerId },
  })
  await new Promise((resolve, reject) => {
    upload.once('finish', resolve)
    upload.once('error', reject)
    upload.end(image.data)
  })
  return String(upload.id)
}

async function deleteImage(bucket, id) {
  if (!id || !ObjectId.isValid(id)) return
  try {
    await bucket.delete(new ObjectId(id))
  } catch (error) {
    console.error('Could not remove a community image:', error.message)
  }
}

function imageUrl(id) {
  return id ? `/api/course-content?action=community-media&id=${encodeURIComponent(id)}` : null
}

function publicAnswer(answer) {
  return {
    id: String(answer._id),
    text: answer.text,
    imageUrl: imageUrl(answer.imageId),
    videoUrl: answer.videoUrl || '',
    authorName: answer.authorName,
    authorId: answer.authorId,
    authorRole: answer.authorRole,
    createdAt: answer.createdAt,
    verified: Boolean(answer.verifiedAt),
    verifiedByName: answer.verifiedByName || '',
  }
}

function publicQuestion(question, answers = []) {
  return {
    id: String(question._id),
    subjectId: question.subjectId,
    subjectName: subjectNames.get(question.subjectId) || question.subjectId,
    text: question.text,
    imageUrl: imageUrl(question.imageId),
    authorName: question.authorName,
    authorId: question.authorId,
    authorRole: question.authorRole,
    createdAt: question.createdAt,
    verified: Boolean(question.verifiedAt),
    verifiedByName: question.verifiedByName || '',
    answers: answers.map(publicAnswer),
  }
}

async function countRecent(collection, authorId) {
  return collection.countDocuments({ authorId, createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } })
}

async function loadQuestions(database, page) {
  const foundQuestions = await database.collection('community_questions')
    .find({ status: 'published' })
    .sort({ createdAt: -1 })
    .skip((page - 1) * 50)
    .limit(51)
    .toArray()
  const hasMore = foundQuestions.length > 50
  const questions = foundQuestions.slice(0, 50)
  if (!questions.length) return { questions: [], hasMore }
  const ids = questions.map(question => String(question._id))
  const answers = await database.collection('community_answers')
    .find({ questionId: { $in: ids } })
    .sort({ createdAt: 1 })
    .limit(500)
    .toArray()
  const grouped = new Map()
  for (const answer of answers) {
    const list = grouped.get(answer.questionId) || []
    list.push(answer)
    grouped.set(answer.questionId, list)
  }
  return {
    questions: questions.map(question => publicQuestion(question, grouped.get(String(question._id)) || [])),
    hasMore,
  }
}

async function loadVerifiedBank(database, page) {
  const foundQuestions = await database.collection('community_questions')
    .find({ status: 'published', verifiedAt: { $exists: true } })
    .sort({ verifiedAt: -1 })
    .skip((page - 1) * 50)
    .limit(51)
    .toArray()
  const hasMore = foundQuestions.length > 50
  const questions = foundQuestions.slice(0, 50)
  if (!questions.length) return { questions: [], hasMore }
  const ids = questions.map(question => String(question._id))
  const answers = await database.collection('community_answers')
    .find({ questionId: { $in: ids }, status: 'verified' })
    .sort({ verifiedAt: -1 })
    .limit(500)
    .toArray()
  const grouped = new Map()
  for (const answer of answers) {
    const list = grouped.get(answer.questionId) || []
    list.push(answer)
    grouped.set(answer.questionId, list)
  }
  const verifiedQuestions = questions
    .filter(question => grouped.has(String(question._id)))
    .map(question => publicQuestion(question, grouped.get(String(question._id))))
  return { questions: verifiedQuestions, hasMore }
}

async function listQuestions(req, res, database) {
  const url = new URL(req.url, 'http://localhost')
  const view = url.searchParams.get('view')
  const requestedPage = url.searchParams.get('page') || '1'
  if (!/^[1-9]\d{0,3}$/.test(requestedPage)) throw new HttpError(400, 'Choose a valid page number.')
  const page = Number(requestedPage)
  if (view === 'bank') {
    sendJson(res, 200, await loadVerifiedBank(database, page))
    return
  }
  sendJson(res, 200, await loadQuestions(database, page))
}

async function createQuestion(body, res, client, database, communityBucket, author) {
  validateSubjectId(body.subjectId)
  const text = normalizeText(body.text ?? '', 'Question', 3000)
  const image = parseImage(body.image)
  if (!text && !image) throw new HttpError(400, 'Add question text or an image.')
  if (await countRecent(database.collection('community_questions'), author.id) >= questionLimitPerDay) {
    throw new HttpError(429, 'You have reached the daily question limit. Please try again tomorrow.')
  }

  const questionId = randomUUID()
  const imageId = await storeImage(communityBucket, image, author.id)
  const now = new Date()
  const question = {
    _id: questionId,
    subjectId: body.subjectId,
    text,
    imageId,
    status: 'published',
    authorId: author.id,
    authorName: author.name,
    authorRole: author.role,
    createdAt: now,
    updatedAt: now,
  }
  const notification = createStudentNotification({
    type: 'community-question',
    title: `New question in ${subjectNames.get(body.subjectId) || body.subjectId}`,
    body: 'A new community question is available. Open Community Q&A to respond.',
    section: 'community',
    questionId,
  })
  let session
  try {
    session = client.startSession()
    await session.withTransaction(async () => {
      await database.collection('community_questions').insertOne(question, { session })
      await database.collection('notifications').insertOne(notification, { session })
    })
  } catch (error) {
    await deleteImage(communityBucket, imageId)
    throw error
  } finally {
    await session?.endSession()
  }
  const push = await sendStudentPushNotifications(database, notification)
  sendJson(res, 201, { question: publicQuestion(question), notificationDelivery: { inApp: true, push } })
}

async function createAnswer(body, res, database, communityBucket, author) {
  if (typeof body.questionId !== 'string' || !body.questionId || body.questionId.length > 64) {
    throw new HttpError(400, 'Choose a valid question.')
  }
  const question = await database.collection('community_questions').findOne({
    _id: body.questionId,
    status: 'published',
  })
  if (!question) throw new HttpError(404, 'The question was not found.')
  const text = normalizeText(body.text ?? '', 'Solution', 5000)
  const videoUrl = normalizeVideoUrl(body.videoUrl)
  const image = parseImage(body.image)
  if (!text && !videoUrl && !image) {
    throw new HttpError(400, 'Add solution text, an image, or a video link.')
  }
  if (await countRecent(database.collection('community_answers'), author.id) >= answerLimitPerDay) {
    throw new HttpError(429, 'You have reached the daily solution limit. Please try again tomorrow.')
  }

  const imageId = await storeImage(communityBucket, image, author.id)
  const answer = {
    _id: randomUUID(),
    questionId: body.questionId,
    text,
    videoUrl,
    imageId,
    status: 'pending',
    authorId: author.id,
    authorName: author.name,
    authorRole: author.role,
    createdAt: new Date(),
  }
  try {
    await database.collection('community_answers').insertOne(answer)
  } catch (error) {
    await deleteImage(communityBucket, imageId)
    throw error
  }
  sendJson(res, 201, { answer: publicAnswer(answer) })
}

async function verifyAnswer(req, res, client, database, account) {
  if (!['teacher', 'admin'].includes(account.role)) {
    throw new HttpError(403, 'Only teachers or administrators can verify solutions.')
  }
  const body = await readObjectBody(req)
  if (typeof body.answerId !== 'string' || !body.answerId || body.answerId.length > 64) {
    throw new HttpError(400, 'Choose a valid solution.')
  }
  const answer = await database.collection('community_answers').findOne({ _id: body.answerId })
  if (!answer) throw new HttpError(404, 'The solution was not found.')
  const question = await database.collection('community_questions').findOne({
    _id: answer.questionId,
    status: 'published',
  })
  if (!question) throw new HttpError(404, 'The question was not found.')
  const verifiedAt = new Date()
  const session = client.startSession()
  try {
    await session.withTransaction(async () => {
      await database.collection('community_answers').updateOne(
        { _id: answer._id },
        { $set: { status: 'verified', verifiedAt, verifiedBy: account.id, verifiedByName: account.name } },
        { session },
      )
      await database.collection('community_questions').updateOne(
        { _id: question._id },
        { $set: { status: 'published', verifiedAt, verifiedBy: account.id, verifiedByName: account.name } },
        { session },
      )
    })
  } finally {
    await session.endSession()
  }
  sendJson(res, 200, { success: true })
}

async function removeQuestionOrAnswer(req, res, database, communityBucket, account) {
  const body = await readObjectBody(req)
  if (!['question', 'answer'].includes(body.kind) ||
    typeof body.id !== 'string' || !body.id || body.id.length > 64) {
    throw new HttpError(400, 'Choose a valid question or solution.')
  }
  const moderators = ['teacher', 'admin'].includes(account.role)
  const questions = database.collection('community_questions')
  const answers = database.collection('community_answers')
  if (body.kind === 'answer') {
    const filter = moderators ? { _id: body.id } : { _id: body.id, authorId: account.id }
    const answer = await answers.findOne(filter)
    if (!answer) throw new HttpError(404, 'The solution was not found or cannot be removed.')
    await answers.deleteOne({ _id: answer._id })
    if (answer.status === 'verified') {
      const verifiedCount = await answers.countDocuments({ questionId: answer.questionId, status: 'verified' })
      if (!verifiedCount) {
        await questions.updateOne(
          { _id: answer.questionId },
          { $unset: { verifiedAt: '', verifiedBy: '', verifiedByName: '' } },
        )
      }
    }
    await deleteImage(communityBucket, answer.imageId)
  } else {
    const filter = moderators ? { _id: body.id } : { _id: body.id, authorId: account.id }
    const question = await questions.findOne(filter)
    if (!question) throw new HttpError(404, 'The question was not found or cannot be removed.')
    const relatedAnswers = await answers.find({ questionId: body.id }).toArray()
    await answers.deleteMany({ questionId: body.id })
    await questions.deleteOne({ _id: question._id })
    await Promise.all([
      deleteImage(communityBucket, question.imageId),
      ...relatedAnswers.map(answer => deleteImage(communityBucket, answer.imageId)),
    ])
  }
  sendJson(res, 200, { success: true })
}

async function handler(req, res) {
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, POST, PUT, DELETE')
    sendJson(res, 405, { error: 'Method not allowed.' })
    return
  }
  try {
    if (req.method !== 'GET') assertSameOrigin(req)
    const { client, database, communityBucket } = await getDatabase()
    const account = await requireAccount(req, res, database, ['student', 'teacher', 'admin'])
    if (!account) return

    if (req.method === 'GET') {
      await listQuestions(req, res, database)
    } else if (req.method === 'POST') {
      const body = await readObjectBody(req, 3 * 1024 * 1024)
      if (body.kind === 'question') {
        await createQuestion(body, res, client, database, communityBucket, account)
      } else if (body.kind === 'answer') {
        await createAnswer(body, res, database, communityBucket, account)
      } else {
        throw new HttpError(400, 'Choose question or solution.')
      }
    } else if (req.method === 'PUT') {
      await verifyAnswer(req, res, client, database, account)
    } else {
      await removeQuestionOrAnswer(req, res, database, communityBucket, account)
    }
  } catch (error) {
    handleError(res, error)
  }
}

async function mediaHandler(req, res) {
  if (!requireMethod(req, res, 'GET')) return
  try {
    const { database, communityBucket } = await getDatabase()
    const account = await requireAccount(req, res, database, ['student', 'teacher', 'admin'])
    if (!account) return
    const id = new URL(req.url, 'http://localhost').searchParams.get('id')
    if (!id || !/^[a-f\d]{24}$/i.test(id)) throw new HttpError(400, 'Choose a valid image.')
    const file = await database.collection('community_media.files').findOne({ _id: new ObjectId(id) })
    if (!file || !allowedImages.has(file.metadata?.contentType)) throw new HttpError(404, 'The image was not found.')
    res.setHeader('Content-Type', file.metadata.contentType)
    res.setHeader('Content-Length', file.length)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'private, max-age=3600')
    await new Promise((resolve, reject) => {
      const stream = communityBucket.openDownloadStream(file._id)
      stream.once('error', reject)
      res.once('finish', resolve)
      res.once('error', reject)
      stream.pipe(res)
    })
  } catch (error) {
    if (!res.headersSent) handleError(res, error)
    else res.destroy(error)
  }
}

module.exports = { handler, mediaHandler, normalizeVideoUrl, parseImage }
