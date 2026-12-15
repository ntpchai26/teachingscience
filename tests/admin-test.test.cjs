const { after, before, test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createSessionCookie } = require('../api/_lib/auth.cjs')

const originalEnvironment = {
  ADMIN_USERNAME: process.env.ADMIN_USERNAME,
  ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
}
const handler = require('../api/admin/test.js')
let adminCookie

before(() => {
  process.env.ADMIN_USERNAME = 'test-admin'
  process.env.ADMIN_SESSION_SECRET = 'test-admin-session-secret-with-more-than-32-bytes'
  adminCookie = createSessionCookie('test-admin').split(';')[0]
})

after(() => {
  for (const [key, value] of Object.entries(originalEnvironment)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

async function call({ method = 'GET', cookie } = {}) {
  const req = {
    method,
    url: '/api/admin/test',
    headers: { host: 'science.test', ...(cookie ? { cookie } : {}) },
  }
  const res = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value },
    end(value) { this.body = value },
  }
  await handler(req, res)
  return { status: res.statusCode, headers: res.headers, body: JSON.parse(res.body) }
}

test('test generation requires an admin session and only supports GET', async () => {
  const anonymous = await call()
  assert.equal(anonymous.status, 401)

  const unsupportedMethod = await call({ method: 'POST', cookie: adminCookie })
  assert.equal(unsupportedMethod.status, 405)
  assert.equal(unsupportedMethod.headers.Allow, 'GET')
})

test('admin test generation samples 15 questions per source file and keeps shuffled answer keys valid', async () => {
  const result = await call({ cookie: adminCookie })
  assert.equal(result.status, 200)
  assert.ok(result.body.tests.length > 0)
  assert.equal(result.body.questionCountPerBank, 15)

  const bankDirectory = path.join(__dirname, '..', 'befor10th')
  const fileNames = fs.readdirSync(bankDirectory)
    .filter(fileName => /\.json$/i.test(fileName))
    .sort((left, right) => left.localeCompare(right))
  assert.equal(result.body.tests.length, fileNames.length)

  for (const [testIndex, generatedTest] of result.body.tests.entries()) {
    assert.equal(generatedTest.questions.length, 15)
    assert.ok(generatedTest.subject)
    assert.equal(new Set(generatedTest.questions.map(question => question.id)).size, 15)

    const sourceQuestions = JSON.parse(
      fs.readFileSync(path.join(bankDirectory, fileNames[testIndex]), 'utf8'),
    ).questions
    for (const question of generatedTest.questions) {
      const source = sourceQuestions[Number(question.id)]
      assert.equal(question.options[question.correctIndex], source.options[source.correctIndex])
    }
  }

  const hindiFileName = 'maharashtra_ssc_hindi_300_mcqs.json'
  assert.ok(fileNames.includes(hindiFileName), 'Hindi question bank should be discovered')
  const hindiSource = JSON.parse(
    fs.readFileSync(path.join(bankDirectory, hindiFileName), 'utf8'),
  )
  const hindiTest = result.body.tests.find(generatedTest => generatedTest.title === hindiSource.title)
  assert.ok(hindiTest, 'Hindi question bank should generate a test')
  assert.equal(hindiTest.subject, 'हिंदी')
  assert.equal(hindiTest.questions.length, 15)
  for (const question of hindiTest.questions) {
    const source = hindiSource.questions[Number(question.id)]
    assert.equal(question.question, source.question)
    assert.equal(question.options[question.correctIndex], source.options[source.correctIndex])
  }
})
