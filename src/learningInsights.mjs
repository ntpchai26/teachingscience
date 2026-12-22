export const QUIZ_HISTORY_KEY = 'science-quiz-history'

function isValidAttempt(attempt) {
  return Number.isInteger(attempt?.score) &&
    Number.isInteger(attempt?.total) &&
    attempt.total > 0 &&
    attempt.score >= 0 &&
    attempt.score <= attempt.total &&
    typeof attempt.at === 'string'
}

function normalizeHistory(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}

  return Object.fromEntries(Object.entries(value).flatMap(([chapterId, entry]) => {
    if (!chapterId || !entry || typeof entry !== 'object' || !Array.isArray(entry.attempts)) return []
    const attempts = entry.attempts.filter(isValidAttempt).slice(-12)
    if (!attempts.length) return []
    const best = attempts.reduce((highest, attempt) =>
      attempt.score / attempt.total > highest.score / highest.total ? attempt : highest
    )
    return [[chapterId, { attempts, bestScore: best.score, total: best.total }]]
  }))
}

export function readQuizHistory(storage) {
  try {
    const source = storage ?? globalThis.localStorage
    return normalizeHistory(JSON.parse(source?.getItem(QUIZ_HISTORY_KEY) || '{}'))
  } catch {
    return {}
  }
}

export function recordQuizAttempt(history, { chapterId, score, total, at = new Date().toISOString() }) {
  if (typeof chapterId !== 'string' || !chapterId.trim()) throw new TypeError('A chapter ID is required.')
  if (!Number.isInteger(score) || !Number.isInteger(total) || total < 1 || score < 0 || score > total) {
    throw new RangeError('Quiz score must be an integer between zero and the total question count.')
  }

  const current = normalizeHistory(history)
  const previous = current[chapterId]
  const attempts = [...(previous?.attempts || []), { score, total, at }].slice(-12)
  const best = attempts.reduce((highest, attempt) =>
    attempt.score / attempt.total > highest.score / highest.total ? attempt : highest
  )

  return {
    ...current,
    [chapterId]: { attempts, bestScore: best.score, total: best.total },
  }
}

export function getChapterMastery(historyEntry) {
  if (!historyEntry?.bestScore || !historyEntry?.total) return 0
  return Math.round((historyEntry.bestScore / historyEntry.total) * 100)
}

export function getRecommendedChapter(chapters, history, completed = {}) {
  const attempted = chapters
    .filter(chapter => history[chapter.id]?.attempts?.length)
    .map(chapter => ({ chapter, mastery: getChapterMastery(history[chapter.id]) }))
    .filter(item => item.mastery < 70)
    .sort((a, b) => a.mastery - b.mastery)

  if (attempted.length) return { ...attempted[0].chapter, reason: 'needs-practice' }

  const incomplete = chapters.find(chapter => !completed[chapter.id])
  if (incomplete) return { ...incomplete, reason: 'not-started' }

  const review = chapters
    .filter(chapter => history[chapter.id]?.attempts?.length)
    .map(chapter => ({ chapter, mastery: getChapterMastery(history[chapter.id]) }))
    .sort((a, b) => a.mastery - b.mastery)

  return review[0] ? { ...review[0].chapter, reason: 'review' } : null
}

export function getQuizAttemptCount(history) {
  return Object.values(history).reduce((count, entry) => count + (entry.attempts?.length || 0), 0)
}

export function getAverageMastery(history) {
  const scores = Object.values(history)
    .filter(entry => entry.attempts?.length)
    .map(getChapterMastery)
  return scores.length
    ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
    : 0
}
