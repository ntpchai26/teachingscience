export const QUIZ_HISTORY_KEY = 'science-quiz-history'
export const DAILY_PRACTICE_GOAL_KEY = 'science-daily-practice-goal'

function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function getDailyPracticeSummary(history, goal = 1, now = new Date()) {
  if (![1, 2, 3].includes(goal)) throw new RangeError('Daily practice goal must be between one and three quizzes.')
  const currentDate = new Date(now)
  if (!Number.isFinite(currentDate.getTime())) throw new TypeError('Practice date must be valid.')

  const todayStart = new Date(currentDate)
  todayStart.setHours(0, 0, 0, 0)
  const tomorrowStart = new Date(todayStart)
  tomorrowStart.setDate(tomorrowStart.getDate() + 1)
  const practiceDates = new Set()
  let completed = 0

  for (const entry of Object.values(normalizeHistory(history))) {
    for (const attempt of entry.attempts) {
      const attemptDate = new Date(attempt.at)
      if (attemptDate > currentDate) continue
      if (attemptDate >= todayStart && attemptDate < tomorrowStart) completed += 1
      practiceDates.add(localDateKey(attemptDate))
    }
  }

  const todayKey = localDateKey(todayStart)
  const streakStart = new Date(todayStart)
  if (!practiceDates.has(todayKey)) streakStart.setDate(streakStart.getDate() - 1)
  let streak = 0
  while (practiceDates.has(localDateKey(streakStart))) {
    streak += 1
    streakStart.setDate(streakStart.getDate() - 1)
  }

  return { goal, completed, remaining: Math.max(goal - completed, 0), streak }
}

function isValidAttempt(attempt) {
  return Number.isInteger(attempt?.score) &&
    Number.isInteger(attempt?.total) &&
    attempt.total > 0 &&
    attempt.score >= 0 &&
    attempt.score <= attempt.total &&
    typeof attempt.at === 'string' &&
    Number.isFinite(Date.parse(attempt.at))
}

export function getReviewIntervalDays(score, total) {
  if (!Number.isInteger(score) || !Number.isInteger(total) || total < 1 || score < 0 || score > total) {
    throw new RangeError('Quiz score must be an integer between zero and the total question count.')
  }
  const mastery = score / total
  if (mastery < 0.5) return 1
  if (mastery < 0.7) return 2
  if (mastery < 0.85) return 4
  if (mastery < 1) return 7
  return 14
}

export function getReviewDueAt(score, total, at) {
  const attemptDate = new Date(at)
  if (!Number.isFinite(attemptDate.getTime())) throw new TypeError('Quiz attempt date must be valid.')
  attemptDate.setUTCDate(attemptDate.getUTCDate() + getReviewIntervalDays(score, total))
  return attemptDate.toISOString()
}

function normalizeHistory(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}

  return Object.fromEntries(Object.entries(value).flatMap(([chapterId, entry]) => {
    if (!chapterId || !entry || typeof entry !== 'object' || !Array.isArray(entry.attempts)) return []
    const attempts = entry.attempts
      .filter(isValidAttempt)
      .map(attempt => ({
        ...attempt,
        dueAt: typeof attempt.dueAt === 'string' && Number.isFinite(Date.parse(attempt.dueAt))
          ? attempt.dueAt
          : getReviewDueAt(attempt.score, attempt.total, attempt.at),
      }))
      .slice(-12)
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
  const dueAt = getReviewDueAt(score, total, at)

  const current = normalizeHistory(history)
  const previous = current[chapterId]
  const attempts = [...(previous?.attempts || []), { score, total, at, dueAt }].slice(-12)
  const best = attempts.reduce((highest, attempt) =>
    attempt.score / attempt.total > highest.score / highest.total ? attempt : highest
  )

  return {
    ...current,
    [chapterId]: { attempts, bestScore: best.score, total: best.total },
  }
}

export function getDueReviews(history, now = new Date()) {
  const nowTime = new Date(now).getTime()
  if (!Number.isFinite(nowTime)) throw new TypeError('Review date must be valid.')

  return Object.entries(normalizeHistory(history))
    .flatMap(([chapterId, entry]) => {
      const latestAttempt = entry.attempts.at(-1)
      const dueTime = Date.parse(latestAttempt.dueAt)
      return dueTime <= nowTime
        ? [{
          chapterId,
          dueAt: latestAttempt.dueAt,
          mastery: Math.round((latestAttempt.score / latestAttempt.total) * 100),
        }]
        : []
    })
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt))
}

export function getChapterMastery(historyEntry) {
  if (!historyEntry?.bestScore || !historyEntry?.total) return 0
  return Math.round((historyEntry.bestScore / historyEntry.total) * 100)
}

export function getRecommendedChapter(chapters, history, completed = {}, now = new Date()) {
  const chapterIds = new Set(chapters.map(chapter => chapter.id))
  const dueReview = getDueReviews(history, now).find(review => chapterIds.has(review.chapterId))
  const dueChapter = chapters.find(chapter => chapter.id === dueReview?.chapterId)
  if (dueChapter && dueReview) {
    return {
      ...dueChapter,
      reason: 'review-due',
      dueAt: dueReview.dueAt,
      mastery: dueReview.mastery,
    }
  }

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
