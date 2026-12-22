import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getAverageMastery,
  getChapterMastery,
  getQuizAttemptCount,
  getRecommendedChapter,
  readQuizHistory,
  recordQuizAttempt,
} from '../src/learningInsights.mjs'
import { shuffleAnswers } from '../src/quizUtils.mjs'

const chapters = [
  { id: 'one', title: 'Chapter One' },
  { id: 'two', title: 'Chapter Two' },
]

test('quiz history records attempts and retains each chapter best score', () => {
  const first = recordQuizAttempt({}, { chapterId: 'one', score: 2, total: 4, at: '2026-01-01' })
  const second = recordQuizAttempt(first, { chapterId: 'one', score: 4, total: 4, at: '2026-01-02' })

  assert.equal(second.one.attempts.length, 2)
  assert.equal(getChapterMastery(second.one), 100)
  assert.equal(getQuizAttemptCount(second), 2)
  assert.equal(getAverageMastery(second), 100)
  assert.equal(first.one.bestScore, 2)
})

test('recommendation prioritizes low mastery, then incomplete chapters', () => {
  const weakHistory = recordQuizAttempt({}, { chapterId: 'two', score: 1, total: 4 })
  assert.equal(getRecommendedChapter(chapters, weakHistory, { one: true }).id, 'two')
  assert.equal(getRecommendedChapter(chapters, {}, { one: true }).id, 'two')
  assert.equal(getRecommendedChapter(chapters, {}, { one: true, two: true }), null)
})

test('quiz history ignores malformed storage and invalid attempts', () => {
  assert.deepEqual(readQuizHistory({ getItem: () => '{not json' }), {})
  const history = readQuizHistory({
    getItem: () => JSON.stringify({
      valid: { attempts: [{ score: 1, total: 2, at: '2026-01-01' }] },
      invalid: { attempts: [{ score: 4, total: 2, at: '2026-01-01' }] },
    }),
  })

  assert.deepEqual(Object.keys(history), ['valid'])
  assert.throws(() => recordQuizAttempt({}, { chapterId: 'one', score: 5, total: 4 }), RangeError)
})

test('answer shuffling preserves every answer and does not mutate the source', () => {
  const answers = ['correct', 'wrong one', 'wrong two', 'wrong three']
  const shuffled = shuffleAnswers(answers)

  assert.deepEqual([...shuffled].sort(), [...answers].sort())
  assert.deepEqual(answers, ['correct', 'wrong one', 'wrong two', 'wrong three'])
})
