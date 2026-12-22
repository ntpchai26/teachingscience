const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const { Writable, Readable } = require('node:stream')
const { ObjectId } = require('mongodb')
const auth = require('../api/_lib/auth.cjs')
const databaseModule = require('../api/_lib/database.cjs')

const originalGetDatabase = databaseModule.getDatabase
const originalEnvironment = {
  ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT,
}
const questions = []
const answers = []
const notifications = []
const users = new Map()
const media = new Map()

function matches(document, filter) {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = document[key]
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if ('$in' in expected && !expected.$in.includes(actual)) return false
      if ('$gte' in expected && !(actual >= expected.$gte)) return false
      if ('$exists' in expected && (actual !== undefined) !== expected.$exists) return false
      return true
    }
    return actual === expected
  })
}

function collection(records) {
  return {
    find(filter = {}) {
      let result = records.filter(record => matches(record, filter))
      const cursor = {
        sort(fields) {
          const [[field, direction]] = Object.entries(fields)
          result = [...result].sort((a, b) => direction * (
            a[field] instanceof Date ? a[field].getTime() - b[field].getTime() : a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0
          ))
          return this
        },
        skip(count) { result = result.slice(count); return this },
        limit(count) { result = result.slice(0, count); return this },
        async toArray() { return result },
      }
      return cursor
    },
    async findOne(filter) { return records.find(record => matches(record, filter)) || null },
    async countDocuments(filter) { return records.filter(record => matches(record, filter)).length },
    async insertOne(record) { records.push(record); return { insertedId: record._id } },
    async updateOne(filter, update) {
      const record = records.find(item => matches(item, filter))
      if (!record) return { matchedCount: 0 }
      Object.assign(record, update.$set)
      if (update.$unset) {
        for (const key of Object.keys(update.$unset)) delete record[key]
      }
      return { matchedCount: 1 }
    },
    async deleteOne(filter) {
      const index = records.findIndex(record => matches(record, filter))
      if (index >= 0) records.splice(index, 1)
      return { deletedCount: index >= 0 ? 1 : 0 }
    },
    async deleteMany(filter) {
      const kept = records.filter(record => !matches(record, filter))
      const deletedCount = records.length - kept.length
      records.splice(0, records.length, ...kept)
      return { deletedCount }
    },
  }
}

const questionCollection = collection(questions)
const answerCollection = collection(answers)
const notificationCollection = collection(notifications)
const mediaFilesCollection = {
  async findOne(filter) { return media.get(String(filter._id))?.file || null },
}
const database = {
  collection(name) {
    if (name === 'users') return { async findOne(filter) { return users.get(filter._id) || null } }
    if (name === 'community_questions') return questionCollection
    if (name === 'community_answers') return answerCollection
    if (name === 'notifications') return notificationCollection
    if (name === 'push_subscriptions') return collection([])
    if (name === 'community_media.files') return mediaFilesCollection
    if (name === 'notification_reads') return collection([])
    throw new Error(`Unexpected collection: ${name}`)
  },
}
const client = {
  startSession() {
    return {
      async withTransaction(operation) { await operation() },
      async endSession() {},
    }
  },
}
const communityBucket = {
  openUploadStream(name, options) {
    const id = new ObjectId()
    const chunks = []
    const upload = new Writable({
      write(chunk, encoding, callback) {
        chunks.push(Buffer.from(chunk))
        callback()
      },
    })
    upload.id = id
    upload.on('finish', () => {
      media.set(String(id), {
        file: { _id: id, length: Buffer.concat(chunks).length, metadata: options.metadata, filename: name },
        data: Buffer.concat(chunks),
      })
    })
    return upload
  },
  async delete(id) { media.delete(String(id)) },
  openDownloadStream(id) { return Readable.from([media.get(String(id)).data]) },
}

databaseModule.getDatabase = async () => ({ client, database, communityBucket })
const handler = require('../api/course-content.js')

const student = { _id: 'community-student', name: 'Student One', email: 'one@example.test', role: 'student', status: 'active', sessionVersion: 0 }
const otherStudent = { _id: 'community-student-two', name: 'Student Two', email: 'two@example.test', role: 'student', status: 'active', sessionVersion: 0 }
const teacher = { _id: 'community-teacher', name: 'Teacher One', email: 'teacher@example.test', role: 'teacher', status: 'active', sessionVersion: 0 }
let studentCookie
let otherStudentCookie
let teacherCookie

before(() => {
  process.env.ADMIN_SESSION_SECRET = 'community-test-secret-that-is-long-enough'
  delete process.env.VAPID_PUBLIC_KEY
  delete process.env.VAPID_PRIVATE_KEY
  delete process.env.VAPID_SUBJECT
  for (const account of [student, otherStudent, teacher]) users.set(account._id, account)
  studentCookie = auth.createUserSessionCookie(student).split(';')[0]
  otherStudentCookie = auth.createUserSessionCookie(otherStudent).split(';')[0]
  teacherCookie = auth.createUserSessionCookie(teacher).split(';')[0]
})

after(() => {
  databaseModule.getDatabase = originalGetDatabase
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

function clearRecords() {
  questions.length = 0
  answers.length = 0
  notifications.length = 0
  media.clear()
}

async function callApi({ action = 'community', body, cookie = studentCookie, method = 'GET', query = '' } = {}) {
  const req = {
    method,
    url: `/api/course-content?action=${action}${query}`,
    headers: { host: 'science.test', origin: 'https://science.test', ...(cookie ? { cookie } : {}) },
    body,
  }
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value },
    end(value) { this.body = value },
  }
  await handler(req, res)
  return { status: res.statusCode, body: JSON.parse(res.body) }
}

test('signed-in users can post cross-subject questions and all accounts receive a global notice', async () => {
  clearRecords()
  const posted = await callApi({
    method: 'POST',
    body: { kind: 'question', subjectId: 'science2', text: 'How does refraction change light direction?' },
  })
  assert.equal(posted.status, 201, JSON.stringify(posted.body))
  assert.equal(questions[0].status, 'published')
  assert.equal(notifications.length, 1)
  assert.equal(notifications[0].questionId, questions[0]._id)

  const listed = await callApi({ cookie: otherStudentCookie })
  assert.equal(listed.status, 200)
  assert.equal(listed.body.questions[0].subjectName, 'Science 2')
  assert.equal(listed.body.questions[0].authorId, student._id)

  const teacherNotices = await callApi({
    action: 'notifications',
    cookie: teacherCookie,
    method: 'GET',
    query: '&operation=notifications',
  })
  assert.equal(teacherNotices.status, 200)
  assert.equal(teacherNotices.body.notifications[0].questionId, posted.body.question.id)
})

test('teacher verification adds the question and its solution to the verified all-subject bank', async () => {
  clearRecords()
  const posted = await callApi({
    method: 'POST',
    body: { kind: 'question', subjectId: 'math1', text: 'What is the area of a triangle?' },
  })
  const questionId = posted.body.question.id
  const solution = await callApi({
    method: 'POST',
    cookie: otherStudentCookie,
    body: { kind: 'answer', questionId, text: 'Area = one half × base × height.', videoUrl: 'https://youtu.be/example' },
  })
  assert.equal(solution.status, 201)
  assert.equal(answers[0].status, 'pending')
  assert.equal((await callApi({ query: '&view=bank' })).body.questions.length, 0)

  const forbidden = await callApi({
    method: 'PUT',
    cookie: otherStudentCookie,
    body: { answerId: solution.body.answer.id },
  })
  assert.equal(forbidden.status, 403)

  const verified = await callApi({
    method: 'PUT',
    cookie: teacherCookie,
    body: { answerId: solution.body.answer.id },
  })
  assert.equal(verified.status, 200)
  assert.ok(questions[0].verifiedAt)
  assert.equal(answers[0].status, 'verified')
  const bank = await callApi({ cookie: teacherCookie, query: '&view=bank' })
  assert.equal(bank.body.questions.length, 1)
  assert.equal(bank.body.questions[0].subjectId, 'math1')
  assert.equal(bank.body.questions[0].answers[0].verified, true)
})

test('community and verified-bank feeds paginate without hiding older subjects', async () => {
  clearRecords()
  for (let index = 0; index < 51; index += 1) {
    const id = `question-${index}`
    const createdAt = new Date(Date.UTC(2026, 0, index + 1))
    questions.push({
      _id: id,
      subjectId: index % 2 ? 'science1' : 'math1',
      text: `Question ${index}`,
      status: 'published',
      authorId: student._id,
      authorName: student.name,
      authorRole: student.role,
      createdAt,
      verifiedAt: createdAt,
    })
    answers.push({
      _id: `answer-${index}`,
      questionId: id,
      text: `Solution ${index}`,
      status: 'verified',
      verifiedAt: createdAt,
      authorId: teacher._id,
      authorName: teacher.name,
      authorRole: teacher.role,
      createdAt,
    })
  }
  const firstCommunityPage = await callApi()
  const secondCommunityPage = await callApi({ query: '&page=2' })
  assert.equal(firstCommunityPage.body.questions.length, 50)
  assert.equal(firstCommunityPage.body.hasMore, true)
  assert.equal(secondCommunityPage.body.questions.length, 1)
  assert.equal(secondCommunityPage.body.hasMore, false)

  const firstBankPage = await callApi({ query: '&view=bank&page=1' })
  const secondBankPage = await callApi({ query: '&view=bank&page=2' })
  assert.equal(firstBankPage.body.questions.length, 50)
  assert.equal(firstBankPage.body.hasMore, true)
  assert.equal(secondBankPage.body.questions.length, 1)
  assert.equal(secondBankPage.body.hasMore, false)
  assert.equal((await callApi({ query: '&page=0' })).status, 400)
})

test('question images are validated, stored privately, and served only to signed-in users', async () => {
  clearRecords()
  const image = { contentType: 'image/png', data: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64') }
  const posted = await callApi({
    method: 'POST',
    body: { kind: 'question', subjectId: 'science1', text: '', image },
  })
  assert.equal(posted.status, 201, JSON.stringify(posted.body))
  const imageId = new URL(posted.body.question.imageUrl, 'https://science.test').searchParams.get('id')
  const chunks = []
  const response = new Writable({ write(chunk, encoding, callback) { chunks.push(Buffer.from(chunk)); callback() } })
  response.headers = {}
  response.setHeader = function setHeader(name, value) { this.headers[name] = value }
  response.statusCode = 200
  const mediaHandler = require('../api/_lib/community.cjs').mediaHandler
  const request = {
    method: 'GET',
    url: `/api/course-content?action=community-media&id=${imageId}`,
    headers: { cookie: studentCookie },
  }
  await mediaHandler(request, response)
  assert.equal(response.headers['Content-Type'], 'image/png')
  assert.deepEqual(Buffer.concat(chunks), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))

  const anonymousResponse = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value },
    end(value) { this.body = value },
  }
  await mediaHandler({ ...request, headers: {} }, anonymousResponse)
  assert.equal(anonymousResponse.statusCode, 401)

  assert.throws(() => require('../api/_lib/community.cjs').parseImage({
    contentType: 'image/png',
    data: Buffer.from('<svg></svg>').toString('base64'),
  }), { status: 400 })
  const { normalizeVideoUrl } = require('../api/_lib/community.cjs')
  assert.equal(normalizeVideoUrl('https://youtu.be/example'), 'https://youtu.be/example')
  assert.throws(() => normalizeVideoUrl('https://youtube.com.attacker.test/video'), { status: 400 })
})

test('community posting requires sign-in and limits question spam', async () => {
  clearRecords()
  const unauthorized = await callApi({
    method: 'POST',
    cookie: '',
    body: { kind: 'question', subjectId: 'science1', text: 'A question' },
  })
  assert.equal(unauthorized.status, 401)

  for (let index = 0; index < 5; index += 1) {
    const result = await callApi({
      method: 'POST',
      body: { kind: 'question', subjectId: 'science1', text: `Question ${index + 1}` },
    })
    assert.equal(result.status, 201)
  }
  const limited = await callApi({
    method: 'POST',
    body: { kind: 'question', subjectId: 'science1', text: 'One too many questions' },
  })
  assert.equal(limited.status, 429)
  assert.equal(notifications.length, 5)
})
