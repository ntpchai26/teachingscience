const { randomInt, randomUUID } = require('node:crypto')
const { readdirSync, readFileSync, statSync } = require('node:fs')
const path = require('node:path')
const { requireAdmin } = require('../_lib/auth.cjs')
const { handleError, HttpError, requireMethod, sendJson } = require('../_lib/http.cjs')

const QUESTION_COUNT_PER_BANK = 15
const questionBankDirectory = path.resolve(process.cwd(), 'befor10th')
const knownSubjects = [
  ['Mathematics 1', /\bmath(?:ematics)?[\s_-]*(?:part[\s_-]*)?1\b/i],
  ['Mathematics 2', /\bmath(?:ematics)?[\s_-]*(?:part[\s_-]*)?2\b/i],
  ['Science 1', /\bscience[\s_-]*(?:part[\s_-]*)?1\b/i],
  ['Science 2', /\bscience[\s_-]*(?:part[\s_-]*)?2\b/i],
  ['Mathematics', /\bmath(?:ematics)?\b/i],
  ['Science', /\bscience\b/i],
  ['Hindi Grammar', /\bhindi[\s_-]*grammar\b/i],
  ['English Grammar', /\benglish[\s_-]*grammar\b/i],
  ['Marathi Grammar', /\bmarathi[\s_-]*grammar\b/i],
  ['Hindi', /\bhindi\b/i],
  ['English', /\benglish\b/i],
  ['Marathi', /\bmarathi\b/i],
  ['History', /\bhistory\b/i],
  ['Civics', /\bcivics\b/i],
  ['Geography', /\bgeography\b/i],
]

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1)
    ;[items[index], items[swapIndex]] = [items[swapIndex], items[index]]
  }
  return items
}

function getSubject(bank, fileName) {
  if (typeof bank.subject === 'string' && bank.subject.trim()) return bank.subject.trim()
  const source = `${bank.title || ''} ${fileName}`.replace(/[_-]+/g, ' ')
  return knownSubjects.find(([, pattern]) => pattern.test(source))?.[0] ||
    (typeof bank.title === 'string' && bank.title.trim()) ||
    path.basename(fileName, path.extname(fileName))
}

function readQuestionBank(fileName) {
  const filePath = path.join(questionBankDirectory, fileName)
  if (statSync(filePath).size > 5 * 1024 * 1024) {
    throw new HttpError(413, `Question bank "${fileName}" is larger than 5 MB.`)
  }

  let bank
  try {
    bank = JSON.parse(readFileSync(filePath, 'utf8'))
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new HttpError(500, `Question bank "${fileName}" is not valid JSON.`)
    }
    throw error
  }

  if (!bank || typeof bank !== 'object' || !Array.isArray(bank.questions) || !bank.questions.length) {
    throw new HttpError(500, `Question bank "${fileName}" must contain a non-empty questions array.`)
  }
  bank.questions.forEach((question, index) => {
    if (!question || typeof question.question !== 'string' || !question.question.trim() ||
      !Array.isArray(question.options) || question.options.length < 2 || question.options.length > 8 ||
      question.options.some(option => typeof option !== 'string' || !option.trim()) ||
      !Number.isInteger(question.correctIndex) || question.correctIndex < 0 ||
      question.correctIndex >= question.options.length) {
      throw new HttpError(500, `Question ${index + 1} in "${fileName}" has invalid question or answer data.`)
    }
  })

  return bank
}

function selectQuestions(questions) {
  const questionIndexes = shuffle(questions.map((_, index) => index))
    .slice(0, QUESTION_COUNT_PER_BANK)
  return questionIndexes.map(index => {
    const source = questions[index]
    const optionIndexes = shuffle(source.options.map((_, optionIndex) => optionIndex))
    return {
      id: String(index),
      question: source.question,
      options: optionIndexes.map(optionIndex => source.options[optionIndex]),
      correctIndex: optionIndexes.indexOf(source.correctIndex),
      explanation: typeof source.explanation === 'string' ? source.explanation : '',
    }
  })
}

module.exports = async function handler(req, res) {
  if (!requireMethod(req, res, 'GET')) return
  if (!requireAdmin(req, res)) return

  try {
    let files
    try {
      files = readdirSync(questionBankDirectory, { withFileTypes: true })
        .filter(entry => entry.isFile() && /\.json$/i.test(entry.name))
        .map(entry => entry.name)
        .sort((left, right) => left.localeCompare(right))
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new HttpError(503, 'The question bank folder is not available.')
      }
      throw error
    }

    const tests = files.map(fileName => {
      const bank = readQuestionBank(fileName)
      return {
        id: randomUUID(),
        subject: getSubject(bank, fileName),
        title: typeof bank.title === 'string' && bank.title.trim()
          ? bank.title.trim()
          : path.basename(fileName, path.extname(fileName)),
        questions: selectQuestions(bank.questions),
      }
    })
    sendJson(res, 200, { tests, questionCountPerBank: QUESTION_COUNT_PER_BANK })
  } catch (error) {
    handleError(res, error)
  }
}
