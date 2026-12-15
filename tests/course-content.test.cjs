const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const auth = require('../api/_lib/auth.cjs')
const databaseModule = require('../api/_lib/database.cjs')
const { normalizeMcqPayload, validateMcqPayload } = require('../api/_lib/course-content.cjs')

const originalEnvironment = {
  ADMIN_USERNAME: process.env.ADMIN_USERNAME,
  ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
  VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY: process.env.VAPID_PRIVATE_KEY,
  VAPID_SUBJECT: process.env.VAPID_SUBJECT,
}
const originalGetDatabase = databaseModule.getDatabase
const savedItems = []
const savedNotifications = []
const accounts = new Map()
let nextAccount

const itemCollection = {
  async insertOne(item) {
    savedItems.push(item)
  },
  find(filter = {}) {
    return {
      sort() { return this },
      async toArray() {
        return savedItems.filter(item => Object.entries(filter).every(([key, value]) => item[key] === value))
      },
    }
  },
}
const notificationCollection = {
  async insertOne(notification) {
    savedNotifications.push(notification)
  },
}
const pushSubscriptionCollection = {
  find() {
    return { async toArray() { return [] } }
  },
}
const usersCollection = {
  async findOne(filter) {
    return accounts.get(filter._id) || null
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
databaseModule.getDatabase = async () => ({
  client,
  database: {
    collection(name) {
      if (name === 'users') return usersCollection
      if (name === 'content_items') return itemCollection
      if (name === 'notifications') return notificationCollection
      if (name === 'push_subscriptions') return pushSubscriptionCollection
      throw new Error(`Unexpected collection: ${name}`)
    },
  },
})
const handler = require('../api/course-content.js')

before(() => {
  process.env.ADMIN_USERNAME = 'course-admin'
  process.env.ADMIN_SESSION_SECRET = 'course-test-secret-that-is-long-enough'
  delete process.env.VAPID_PUBLIC_KEY
  delete process.env.VAPID_PRIVATE_KEY
  delete process.env.VAPID_SUBJECT
})

after(() => {
  databaseModule.getDatabase = originalGetDatabase
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

async function callApi({ body, cookie, method = 'POST', url = '/api/course-content?action=items' } = {}) {
  const headers = { host: 'science.test', origin: 'https://science.test' }
  if (cookie) headers.cookie = cookie
  const req = { method, url, headers, body }
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value },
    end(value) { this.body = value },
  }
  await handler(req, res)
  return { status: res.statusCode, body: JSON.parse(res.body) }
}

test('MCQ validation rejects incorrect answer indexes and empty question sets', () => {
  assert.throws(() => validateMcqPayload({ questions: [] }), /1 to 100 questions/)
  assert.throws(() => validateMcqPayload({
    questions: [{ question: 'Question?', options: ['A', 'B'], correctIndex: 2 }],
  }), /invalid correctIndex/)
})

test('MCQ normalization keeps only validated fields and trims answer text', () => {
  const normalized = normalizeMcqPayload({
    unrelated: 'discarded',
    questions: [{
      question: '  Question?  ',
      options: [' A ', ' B '],
      correctIndex: 1,
      explanation: ' Why. ',
      ignored: 'discarded',
    }],
  })
  assert.deepEqual(normalized, {
    questions: [{
      question: 'Question?',
      options: ['A', 'B'],
      correctIndex: 1,
      explanation: 'Why.',
    }],
  })
})

test('AI Teacher can load published course MCQs across subjects without a subject filter', async () => {
  savedItems.length = 0
  savedItems.push(
    {
      _id: 'science-question',
      title: 'Science practice',
      type: 'mcq',
      section: 'question-bank',
      subjectId: 'science1',
      payload: { questions: [{ question: 'What is gravity?', options: ['A force', 'A colour'], correctIndex: 0 }] },
      status: 'published',
      createdAt: new Date(),
    },
    {
      _id: 'hindi-question',
      title: 'Hindi practice',
      type: 'mcq',
      section: 'question-bank',
      subjectId: 'hindi',
      payload: { questions: [{ question: 'सूर्य का पर्यायवाची चुनिए।', options: ['रवि', 'पवन'], correctIndex: 0 }] },
      status: 'published',
      createdAt: new Date(),
    },
  )

  const allSubjects = await callApi({
    method: 'GET',
    url: '/api/course-content?action=items&section=all',
  })
  assert.equal(allSubjects.status, 200)
  assert.deepEqual(
    allSubjects.body.items.map(item => item.subjectId).sort(),
    ['hindi', 'science1'],
  )

  const oneSubject = await callApi({
    method: 'GET',
    url: '/api/course-content?action=items&section=all&subjectId=hindi',
  })
  assert.equal(oneSubject.status, 200)
  assert.equal(oneSubject.body.items.length, 1)
  assert.equal(oneSubject.body.items[0].subjectId, 'hindi')
})

test('teachers can publish validated MCQs and students cannot author content', async () => {
  savedItems.length = 0
  savedNotifications.length = 0
  accounts.clear()
  const teacher = { _id: 'teacher-1', name: 'Teacher', email: 'teacher@example.test', role: 'teacher', status: 'active', sessionVersion: 0 }
  accounts.set(teacher._id, teacher)
  const teacherCookie = auth.createUserSessionCookie(teacher).split(';')[0]
  const content = {
    title: 'Gravity practice',
    section: 'question-bank',
    subjectId: 'science1',
    type: 'mcq',
    payload: {
      questions: [{
        question: 'Which force attracts objects toward Earth?',
        options: ['Gravity', 'Friction'],
        correctIndex: 0,
        explanation: 'Gravity attracts masses.',
      }],
    },
  }
  const created = await callApi({ body: content, cookie: teacherCookie })
  assert.equal(created.status, 201)
  assert.equal(savedItems[0].status, 'published')
  assert.equal(created.body.item.payload.questions[0].correctIndex, 0)
  assert.equal(savedNotifications.length, 1)
  assert.equal(savedNotifications[0].section, 'question-bank')
  assert.equal(created.body.notificationDelivery.inApp, true)
  assert.equal(created.body.notificationDelivery.push.configured, false)
  const teacherContext = await callApi({
    method: 'GET',
    url: '/api/course-content?action=items&section=all&subjectId=science1',
  })
  assert.equal(teacherContext.status, 200)
  assert.equal(teacherContext.body.items.length, 1)
  assert.equal(teacherContext.body.items[0].payload.questions[0].question, 'Which force attracts objects toward Earth?')

  const student = { ...teacher, _id: 'student-1', role: 'student' }
  accounts.set(student._id, student)
  const studentCookie = auth.createUserSessionCookie(student).split(';')[0]
  const forbidden = await callApi({ body: content, cookie: studentCookie })
  assert.equal(forbidden.status, 403)
  assert.equal(savedItems.length, 1)
})
