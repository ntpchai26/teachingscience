import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getAverageMastery,
  getChapterMastery,
  getDailyPracticeSummary,
  getDueReviews,
  getQuizAttemptCount,
  getReviewDueAt,
  getReviewIntervalDays,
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
  const weakHistory = recordQuizAttempt({}, {
    chapterId: 'two',
    score: 1,
    total: 4,
    at: '2026-01-01T00:00:00.000Z',
  })
  const beforeReview = '2026-01-01T12:00:00.000Z'
  assert.equal(getRecommendedChapter(chapters, weakHistory, { one: true }, beforeReview).id, 'two')
  assert.equal(getRecommendedChapter(chapters, {}, { one: true }).id, 'two')
  assert.equal(getRecommendedChapter(chapters, {}, { one: true, two: true }), null)
})

test('review intervals adapt to quiz mastery and overdue reviews sort oldest first', () => {
  assert.equal(getReviewIntervalDays(0, 4), 1)
  assert.equal(getReviewIntervalDays(2, 4), 2)
  assert.equal(getReviewIntervalDays(3, 4), 4)
  assert.equal(getReviewIntervalDays(4, 4), 14)
  assert.equal(getReviewDueAt(3, 4, '2026-01-01T00:00:00.000Z'), '2026-01-05T00:00:00.000Z')

  const history = recordQuizAttempt({}, {
    chapterId: 'one',
    score: 0,
    total: 4,
    at: '2026-01-01T00:00:00.000Z',
  })
  const withSecondAttempt = recordQuizAttempt(history, {
    chapterId: 'two',
    score: 0,
    total: 4,
    at: '2026-01-03T00:00:00.000Z',
  })
  const withOtherCourse = recordQuizAttempt(withSecondAttempt, {
    chapterId: 'outside-this-course',
    score: 0,
    total: 4,
    at: '2025-12-01T00:00:00.000Z',
  })
  const due = getDueReviews(withSecondAttempt, '2026-01-10T00:00:00.000Z')
  const secondChapterRecommendation = getRecommendedChapter(
    [chapters[1]],
    withOtherCourse,
    {},
    '2026-01-10T00:00:00.000Z',
  )

  assert.deepEqual(due.map(review => review.chapterId), ['one', 'two'])
  assert.equal(secondChapterRecommendation.id, 'two')
  assert.equal(secondChapterRecommendation.reason, 'review-due')
})

test('daily practice goal counts local quiz activity and consecutive practice days', () => {
  let history = {}
  history = recordQuizAttempt(history, {
    chapterId: 'one',
    score: 1,
    total: 2,
    at: '2026-01-01T12:00:00',
  })
  history = recordQuizAttempt(history, {
    chapterId: 'two',
    score: 2,
    total: 2,
    at: '2026-01-02T12:00:00',
  })
  history = recordQuizAttempt(history, {
    chapterId: 'one',
    score: 2,
    total: 2,
    at: '2026-01-03T12:00:00',
  })

  assert.deepEqual(getDailyPracticeSummary(history, 2, '2026-01-03T18:00:00'), {
    goal: 2,
    completed: 1,
    remaining: 1,
    streak: 3,
  })
  assert.deepEqual(getDailyPracticeSummary(history, 1, '2026-01-05T18:00:00'), {
    goal: 1,
    completed: 0,
    remaining: 1,
    streak: 0,
  })
  assert.throws(() => getDailyPracticeSummary(history, 4), RangeError)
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
