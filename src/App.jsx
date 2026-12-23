import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Atom, Bell, BookOpen, Calculator, Check, ChevronRight, CircleUserRound, FlaskConical,
  Eye, EyeOff, GraduationCap, Home, Languages, LayoutDashboard, LogOut, Menu, MessageCircle, Moon, Play,
  RotateCcw, Search, Send, Sparkles, Sun, Trophy, X, ZoomIn, ZoomOut
} from 'lucide-react'
import curriculum from './curriculum.json'
import science2Curriculum from './science2Curriculum.json'
import math1Curriculum from './math1Curriculum.json'
import math2Curriculum from './math2Curriculum.json'
import math1FormulaLibrary from './math1Formulas.json'
import marathiCurriculum from './marathiCurriculum.json'
import contentSections from './contentSections.json'
import formulaLibrary from './formulas.json'
import { gravitationHindiPages, gravitationText } from './gravitationHindi'
import gravitationQuestions from './gravitationQuestions'
import { getTeacherAnswer } from './teacherKnowledge.mjs'
import {
  DAILY_PRACTICE_GOAL_KEY,
  getAverageMastery,
  getChapterMastery,
  getDailyPracticeSummary,
  getDueReviews,
  getQuizAttemptCount,
  getReviewIntervalDays,
  getRecommendedChapter,
  QUIZ_HISTORY_KEY,
  readQuizHistory,
  recordQuizAttempt,
} from './learningInsights.mjs'
import { shuffleAnswers } from './quizUtils.mjs'
import subjects from './subjects'
import './account-content.css'

const Science2ChapterPage = lazy(() => import('./Science2ChapterPage'))
const Science2ActivityPage = lazy(() => import('./Science2ChapterPage').then(module => ({ default: module.Science2ActivityPage })))
const Science2QuestionBankPage = lazy(() => import('./Science2ChapterPage').then(module => ({ default: module.Science2QuestionBankPage })))
const Science2QuizPage = lazy(() => import('./Science2ChapterPage').then(module => ({ default: module.Science2QuizPage })))

const navItems = [
  ['home', 'Home', Home],
  ['library', 'Library', BookOpen],
  ['formulas', 'Formulas', Calculator],
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['teacher', 'AI Teacher', Sparkles],
  ['lab', 'Simulation Lab', FlaskConical],
  ['quiz', 'Assessments', Trophy],
  ['question-bank', 'Question Bank', BookOpen],
  ['community', 'Community Q&A', MessageCircle],
  ['revision', 'Revision', GraduationCap],
  ['account', 'Account', CircleUserRound],
]

const CONTENT_SECTION_IDS = new Set(contentSections.map(section => section.id))
const science2Chapters = science2Curriculum.chapters.map((chapter, index, chapters) => {
  const lastBookPage = (chapters[index + 1]?.pageStart || 121) - 1
  return {
    ...chapter,
    pages: Array.from({ length: lastBookPage - chapter.pageStart + 1 }, (_, pageIndex) => {
      const bookPage = chapter.pageStart + pageIndex
      return { bookPage, pdfPage: bookPage + 10 }
    }),
  }
})
const math1Chapters = math1Curriculum.chapters
const math2Chapters = math2Curriculum.chapters

const chaptersForSubject = subjectId => subjectId === 'science2'
  ? science2Chapters
  : subjectId === 'math1'
    ? math1Chapters
    : subjectId === 'math2'
      ? math2Chapters
      : subjectId === 'science1'
        ? curriculum.chapters
        : subjectId === 'marathi'
          ? marathiCurriculum.chapters
          : []
const guestChaptersForSubject = subjectId => chaptersForSubject(subjectId).slice(0, 1)
const allCourseChapters = [...curriculum.chapters, ...science2Chapters, ...marathiCurriculum.chapters, ...math1Chapters, ...math2Chapters]

const localized = (language, english, hindi, marathi) => language === 'Hindi'
  ? (hindi || english)
  : language === 'Marathi'
    ? (marathi || english)
    : english

const subjectIdForChapter = id =>
  math1Chapters.some(chapter => chapter.id === id)
    ? 'math1'
    : math2Chapters.some(chapter => chapter.id === id)
      ? 'math2'
      : marathiCurriculum.chapters.some(chapter => chapter.id === id)
        ? 'marathi'
        : science2Chapters.some(chapter => chapter.id === id)
          ? 'science2'
          : 'science1'

function readResumeLocation() {
  try {
    const saved = JSON.parse(localStorage.getItem('science-resume-location'))
    const chapter = chaptersForSubject(saved?.subjectId).find(item => item.id === saved?.chapterId)
    if (!chapter) return null
    const pageIndex = Number.isInteger(saved.pageIndex) ? saved.pageIndex : 0
    return {
      subjectId: saved.subjectId,
      chapterId: saved.chapterId,
      pageIndex: Math.max(0, Math.min(pageIndex, chapter.pages.length - 1)),
    }
  } catch {
    return null
  }
}

function readRecentChapters() {
  try {
    const saved = JSON.parse(localStorage.getItem('science-recent-chapters'))
    return Array.isArray(saved)
      ? saved.filter(item => chaptersForSubject(item.subjectId).some(chapter => chapter.id === item.chapterId)).slice(0, 4)
      : []
  } catch {
    return []
  }
}

function readPreferredLanguage() {
  try {
    const saved = localStorage.getItem('science-language') || localStorage.getItem('science2-language')
    return ['English', 'Hindi', 'Marathi'].includes(saved) ? saved : 'English'
  } catch {
    return 'English'
  }
}

function readPreferredTextSize() {
  try {
    const saved = localStorage.getItem('science-text-size')
    return ['normal', 'large', 'largest'].includes(saved) ? saved : 'normal'
  } catch {
    return 'normal'
  }
}

const quizData = {
  gravitation: [
    ['The force that attracts every object towards Earth is called?', 'Gravitational force', 'Magnetic force', 'Friction', 'Nuclear force'],
    ['Escape velocity is the velocity needed to?', 'Escape Earth’s gravitational field', 'Orbit the Moon', 'Fall freely', 'Float in air'],
    ['Kepler’s laws describe the motion of?', 'Planets', 'Atoms', 'Electric charges', 'Chemical molecules'],
  ],
  'math1-linear-equations': [
    ['Which ordered pair satisfies 2x + y = 8?', '(3, 2)', '(2, 2)', '(1, 4)', '(0, 7)'],
    ['What is the x-intercept of 2x + 3y = 12?', '(6, 0)', '(0, 4)', '(3, 2)', '(12, 0)'],
    ['The lines x + y = 5 and x − y = 1 intersect at?', '(3, 2)', '(2, 3)', '(5, 1)', '(1, 5)'],
    ['When the determinant of a pair of linear equations is non-zero, the pair has?', 'One unique solution', 'No solution', 'Infinitely many solutions', 'Only y = 0 as a solution'],
    ['In elimination, why do we add equations after making coefficients opposite?', 'One variable cancels', 'Both variables cancel', 'The constants become zero', 'The equations become quadratic'],
  ],
  'math1-quadratic-equations': [
    ['Which is the standard form of a quadratic equation?', 'ax² + bx + c = 0, a ≠ 0', 'ax + b = 0', 'ax³ + bx² + c = 0', 'ax² + bx + c = 1 only'],
    ['What are the roots of x² − 5x + 6 = 0?', '2 and 3', '−2 and −3', '1 and 6', '−1 and −6'],
    ['The discriminant of x² + 2x + 5 = 0 is?', '−16', '16', '0', '−4'],
    ['If D = 0, a quadratic has?', 'One repeated real root', 'Two distinct real roots', 'No real roots', 'Three real roots'],
    ['For ax² + bx + c = 0, the product of the roots is?', 'c/a', '−b/a', '−c/a', 'b/c'],
  ],
  'math1-arithmetic-progression': [
    ['What is the common difference of 7, 11, 15, 19, …?', '4', '3', '−4', '11'],
    ['Which is the nth-term formula for an A.P.?', 'a + (n − 1)d', 'a + nd', 'n/2(a + l)', 'a × dⁿ'],
    ['Find the 10th term of 3, 7, 11, 15, ….', '39', '35', '40', '43'],
    ['Which formula gives the sum when the last term is known?', 'Sₙ = n/2(a + l)', 'Sₙ = a + (n − 1)d', 'Sₙ = nd', 'Sₙ = a × l'],
    ['How many equal steps are there when four means are inserted between two endpoints?', '5', '4', '3', '6'],
  ],
  'math1-financial-planning': [
    ['GST on a taxable value of ₹1,000 at 5% is?', '₹50', '₹5', '₹100', '₹1,050'],
    ['For an intra-state supply, total GST is split into?', 'CGST and SGST equally', 'IGST only', 'CGST only', 'SGST only'],
    ['Net GST payable after ITC is calculated as?', 'Output tax − eligible ITC', 'Output tax + eligible ITC', 'ITC − taxable value', 'Invoice value × GST rate'],
    ['Investment in shares before charges uses the share’s?', 'Market value', 'Dividend rate', 'GST rate', 'Face value only'],
    ['Units purchased in a mutual fund are found by?', 'Investment amount ÷ NAV', 'NAV ÷ investment amount', 'Investment amount × NAV', 'NAV + investment amount'],
  ],
  'math1-probability': [
    ['The set of all possible outcomes is called the?', 'Sample space', 'Event', 'Frequency', 'Complement'],
    ['Two coin tosses have how many ordered outcomes?', '4', '2', '3', '8'],
    ['For equally likely outcomes, P(E) equals?', 'n(E)/n(S)', 'n(S)/n(E)', 'n(E) + n(S)', '1 − n(S)'],
    ['If P(E) = 0.3, what is P(E′)?', '0.7', '0.3', '1.3', '0'],
    ['A probability must be in which interval?', '0 to 1 inclusive', '−1 to 1', '0 to 100 only', 'Greater than 1'],
  ],
  'math1-statistics': [
    ['The class mark of 10–20 is?', '15', '10', '20', '30'],
    ['The grouped direct mean is calculated as?', 'Σfᵢxᵢ/Σfᵢ', 'Σxᵢ/Σfᵢ', 'Σfᵢ/Σxᵢ', 'Σfᵢxᵢ'],
    ['In the assumed-mean method, dᵢ is?', 'xᵢ − A', 'xᵢ + A', 'A/xᵢ', 'fᵢ − xᵢ'],
    ['The median class is located using?', 'Cumulative frequency and N/2', 'The greatest class mark', 'The smallest frequency', 'The sum of class marks'],
    ['A frequency polygon plots class marks against?', 'Frequencies', 'Cumulative class widths', 'The mean', 'The median'],
  ],
  'math2-similarity': [
    ['The area of a triangle is?', '½ × base × perpendicular height', 'base × height', 'base + height', '2 × base × height'],
    ['If DE ∥ BC in triangle ABC, which ratio follows from the basic proportionality theorem?', 'AD/DB = AE/EC', 'AD/AB = EC/AC', 'AB/DB = AC/EC', 'AD/EC = DB/AE'],
    ['Which is a valid test for triangle similarity?', 'AA', 'AAA only', 'SSA in every case', 'Equal perimeters only'],
    ['An angle bisector divides the opposite side in the ratio of?', 'The adjacent sides', 'The triangle areas', 'The two angles', 'The altitudes'],
    ['If similar triangles have side ratio 2:5, their area ratio is?', '4:25', '2:5', '5:2', '4:10'],
  ],
  periodic: [
    ['Modern periodic table is arranged by?', 'Atomic number', 'Atomic mass only', 'Date of discovery', 'Density'],
    ['Elements in a group have similar?', 'Valence electrons', 'Atomic mass', 'Melting point only', 'Number of shells'],
    ['Metallic character generally from left to right?', 'Decreases', 'Increases', 'Does not change', 'Becomes zero'],
  ],
  reactions: [
    ['A reaction in which heat is released is?', 'Exothermic', 'Endothermic', 'Displacement', 'Neutralization'],
    ['Corrosion of iron is commonly called?', 'Rusting', 'Rancidity', 'Reduction', 'Sublimation'],
    ['A balanced equation has equal numbers of?', 'Atoms on both sides', 'Products only', 'Molecules only', 'Coefficients only'],
  ],
  electric: [
    ['Electric power is measured in?', 'Watts', 'Volts', 'Amperes', 'Ohms'],
    ['A motor converts electrical energy into?', 'Mechanical energy', 'Light only', 'Chemical energy', 'Heat only'],
    ['The heating effect follows Joule’s law and is proportional to?', 'I²Rt', 'IR', 'V/R²', 'P/t²'],
  ],
  heat: [
    ['Heat required to change state without temperature change is?', 'Latent heat', 'Specific heat', 'Conduction', 'Radiation'],
    ['Specific heat capacity depends on the?', 'Substance', 'Shape only', 'Location', 'Time of day'],
  ],
  refraction: [
    ['Light bends when it changes medium because of?', 'A change in speed', 'A change in colour', 'A change in mass', 'Gravity'],
    ['Snell’s law relates angles and?', 'Refractive indices', 'Colours', 'Wavelength only', 'Current'],
  ],
  lenses: [
    ['A convex lens is?', 'Converging', 'Diverging', 'Flat', 'Opaque'],
    ['The near point for a normal human eye is approximately?', '25 cm', '1 cm', '100 m', '1 m'],
  ],
  metallurgy: [
    ['A pure metal coated with a less reactive metal can be protected by?', 'Electroplating', 'Calcination', 'Leaching', 'Roasting'],
    ['Ionic compounds conduct electricity when?', 'Molten or dissolved', 'Dry and solid', 'Powdered but dry', 'In vacuum'],
  ],
  carbon: [
    ['A carbon atom normally forms?', 'Four covalent bonds', 'Two ionic bonds', 'One metallic bond', 'No bonds'],
    ['Ethanoic acid is commonly found in?', 'Vinegar', 'Petrol', 'Table salt', 'Bleach'],
  ],
  space: [
    ['A satellite in orbit remains in motion due to?', 'Gravity and tangential velocity', 'Magnetism', 'Air pressure', 'Solar electricity'],
    ['A launching base in India mentioned in the book is?', 'Sriharikota', 'Mumbai', 'Delhi', 'Pune'],
  ],
}

marathiCurriculum.chapters.forEach(chapter => {
  quizData[chapter.id] = chapter.questions.map(question => [
    question.question,
    question.answer,
    ...['अपूर्ण माहिती', 'योग्य पर्याय नाही', 'विरुद्ध अर्थ'].filter(option => option !== question.answer),
  ])
})

const localQuestionBankModules = import.meta.glob('../befor10th/*.json', { eager: true, import: 'default' })

function getQuestionBankSubjectIds(bank, filePath) {
  const source = `${bank.subject || ''} ${bank.title || ''} ${filePath}`.toLocaleLowerCase()
  if (/hindi|हिंदी/.test(source)) return /grammar|व्याकरण/.test(source) ? ['hindi-grammar', 'hindi'] : ['hindi']
  if (/english|अंग्रेज़ी/.test(source)) return /grammar/.test(source) ? ['english-grammar', 'english'] : ['english']
  if (/marathi|मराठी/.test(source)) return /grammar/.test(source) ? ['marathi-grammar', 'marathi'] : ['marathi']
  if (/math|गणित/.test(source)) return ['math1', 'math2']
  if (/science[\s_-]*(?:part[\s_-]*)?1/.test(source)) return ['science1']
  if (/science[\s_-]*(?:part[\s_-]*)?2/.test(source)) return ['science2']
  if (/history/.test(source)) return ['history']
  if (/civics/.test(source)) return ['civics']
  if (/geography/.test(source)) return ['geography']
  return []
}

const localQuestionBankMaterials = Object.entries(localQuestionBankModules).map(([filePath, bank]) => {
  const subjectIds = getQuestionBankSubjectIds(bank, filePath)
  return {
    subjectId: subjectIds[0],
    subjectIds,
    title: bank.title || filePath.split('/').pop(),
    subjectName: subjects.find(subject => subject.id === subjectIds[0])?.name,
    payload: bank,
  }
})

const assessmentMaterials = Object.entries(quizData).map(([chapterId, questions]) => {
  const chapter = allCourseChapters.find(item => item.id === chapterId)
  return {
    subjectId: subjectIdForChapter(chapterId),
    title: `${chapter?.title || chapterId} assessment`,
    payload: {
      questions: questions.map(([question, answer, ...otherOptions]) => ({
        question,
        options: [answer, ...otherOptions],
        correctIndex: 0,
      })),
    },
  }
})

const science2AssessmentMaterials = science2Chapters.map(chapter => ({
  subjectId: 'science2',
  title: `${chapter.title} assessment`,
  payload: {
    questions: chapter.topics.map(topic => ({
      question: topic.question,
      options: [topic.answer, ...topic.distractors],
      correctIndex: 0,
      explanation: topic.explanation,
    })),
  },
}))

const builtInTeacherMaterials = [
  ...localQuestionBankMaterials,
  ...assessmentMaterials,
  ...science2AssessmentMaterials,
  {
    subjectId: 'science1',
    title: 'Gravitation Question Bank',
    payload: { questions: gravitationQuestions },
  },
]

function readProgress() {
  try { return JSON.parse(localStorage.getItem('science-progress')) || {} } catch { return {} }
}

async function readApiJson(response) {
  const contentType = response.headers.get('content-type') || ''
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    if (text.includes('DEPLOYMENT_NOT_FOUND')) {
      throw new Error('Vercel has no deployment assigned to this domain. Deploy the latest commit and check the project domain settings.')
    }
    if (!contentType.includes('application/json')) {
      const hostname = new URL(response.url).hostname
      if (['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname)) {
        throw new Error('The Vite dev server does not run API functions. Start local development with `npm run dev:vercel`.')
      }
      if (contentType.includes('javascript')) {
        throw new Error('This API route was served as JavaScript instead of running as a function. Restart with `npm run dev:vercel` locally, or check that Vercel deployed the API functions.')
      }
      throw new Error(`Expected JSON from the API but received ${contentType || 'a non-JSON response'} (HTTP ${response.status}). Check the Vercel deployment logs and API functions.`)
    }
    throw new Error(`The API returned invalid JSON (${response.status}).`)
  }
}

function getNotificationDeliveryMessage(delivery) {
  if (!delivery?.inApp) return 'Published, but the in-app student notification could not be saved.'
  const push = delivery.push
  if (push?.error) return `In-app notification saved. Browser push issue: ${push.error}`
  if (!push?.configured) return 'In-app notification saved. Browser push needs VAPID keys configured in Vercel.'
  if (!push.subscribers) return 'In-app notification saved. No students have enabled browser push yet.'
  if (push.failed) return `In-app notification saved. Browser push sent to ${push.sent} device(s); ${push.failed} delivery failed.`
  return `In-app notification saved. Browser push sent to ${push.sent} device(s).`
}

function applicationServerKey(value) {
  const padding = '='.repeat((4 - value.length % 4) % 4)
  const binary = window.atob((value + padding).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, character => character.charCodeAt(0))
}

function getInitialPage() {
  if (new URLSearchParams(window.location.search).get('open') === 'community') return 'community'
  return ({
    '/admin': 'admin',
    '/admin/test': 'admin-test',
    '/login': 'account',
    '/register': 'account',
    '/reset-password': 'reset-password',
  })[window.location.pathname] || 'home'
}

function PublicPage({ children }) {
  return <div className="public-shell">
    <header className="public-brand"><span className="brand-mark"><Atom size={21} /></span><span><strong>Science<span>X</span></strong><small>Learning platform</small></span></header>
    {children}
  </div>
}

function AuthAccessPage({ account, adminSession, authError, setAccount, setAdminSession, onGuestAccess, navigate }) {
  return <div className="auth-access">
    <div className="auth-sign-in-label">SIGN IN</div>
    {authError && <p className="admin-error auth-system-error" role="alert">{authError}</p>}
    <AccountPage
      account={account}
      adminSession={adminSession}
      setAccount={setAccount}
      setAdminSession={setAdminSession}
      navigate={navigate}
    />
    <section className="guest-preview">
      <h2>Just looking around?</h2>
      <p>Browse the available lessons and textbooks without an account. Sign in to save chapter progress on this device.</p>
      <button className="secondary" type="button" onClick={onGuestAccess}>Explore as guest</button>
    </section>
  </div>
}

function StudentNotificationCenter({ account, openSubject, openChapter, navigate }) {
  const [notifications, setNotifications] = useState([])
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [pushMessage, setPushMessage] = useState('')
  const [pushEnabled, setPushEnabled] = useState(false)
  const [busy, setBusy] = useState(false)
  const unreadCount = notifications.filter(notification => !notification.read).length
  const latestUnreadNotifications = notifications.filter(notification => !notification.read).slice(0, 5)

  const loadNotifications = useCallback(async () => {
    try {
      const response = await fetch('/api/notifications', { credentials: 'same-origin' })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not load notifications.')
      setNotifications(result.notifications || [])
      setError('')
    } catch (loadError) {
      setError(loadError.message)
    }
  }, [])

  useEffect(() => {
    void loadNotifications()
    const timer = window.setInterval(() => { void loadNotifications() }, 60_000)
    return () => window.clearInterval(timer)
  }, [account.id, loadNotifications])

  useEffect(() => {
    let active = true
    async function checkSubscription() {
      if (!('serviceWorker' in navigator)) return
      try {
        const registration = await navigator.serviceWorker.getRegistration('/')
        const subscription = await registration?.pushManager.getSubscription()
        if (active) setPushEnabled(Boolean(subscription))
      } catch {
        if (active) setPushMessage('Could not check browser notification status.')
      }
    }
    void checkSubscription()
    return () => { active = false }
  }, [])

  async function markAsRead(notificationIds) {
    if (!notificationIds.length) return
    const response = await fetch('/api/notifications', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notificationIds }),
    })
    const result = await readApiJson(response)
    if (!response.ok) throw new Error(result.error || 'Could not update notification status.')
    setNotifications(current => current.map(notification => notificationIds.includes(notification.id)
      ? { ...notification, read: true }
      : notification))
  }

  async function openNotification(notification) {
    try {
      await markAsRead([notification.id])
    } catch (markError) {
      setError(markError.message)
    }
    setOpen(false)
    if (notification.questionId || notification.section === 'community') navigate('community')
    else if (notification.chapterId) openChapter(notification.chapterId)
    else if (notification.subjectId && notification.section) {
      openSubject(notification.subjectId, notification.section)
    }
  }

  async function enablePush() {
    setBusy(true)
    setPushMessage('')
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Browser push notifications are not supported on this device.')
      }
      const keyResponse = await fetch('/api/notifications/key', { credentials: 'same-origin' })
      const keyResult = await readApiJson(keyResponse)
      if (!keyResponse.ok) throw new Error(keyResult.error || 'Could not prepare browser notifications.')
      if (!keyResult.enabled || !keyResult.publicKey) {
        throw new Error('Browser push is not configured yet. Contact the administrator.')
      }

      const permission = Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission()
      if (permission !== 'granted') throw new Error('Allow browser notifications to receive course updates.')

      const registration = await navigator.serviceWorker.register('/service-worker.js')
      let subscription = await registration.pushManager.getSubscription()
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey(keyResult.publicKey),
        })
      }
      const response = await fetch('/api/notifications/subscription', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(subscription),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not enable browser notifications.')
      setPushEnabled(true)
      setPushMessage('Browser notifications are enabled.')
    } catch (pushError) {
      setPushMessage(pushError.message)
    } finally {
      setBusy(false)
    }
  }

  async function disablePush() {
    setBusy(true)
    setPushMessage('')
    try {
      const registration = await navigator.serviceWorker.getRegistration('/')
      const subscription = await registration?.pushManager.getSubscription()
      if (subscription) {
        const response = await fetch('/api/notifications/subscription', {
          method: 'DELETE',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        })
        const result = await readApiJson(response)
        if (!response.ok) throw new Error(result.error || 'Could not disable browser notifications.')
        await subscription.unsubscribe()
      }
      setPushEnabled(false)
      setPushMessage('Browser notifications are disabled.')
    } catch (pushError) {
      setPushMessage(pushError.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="notification-center">
    <button
      className="icon-button notification-toggle"
      type="button"
      aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      aria-expanded={open}
      onClick={() => { setOpen(value => !value); if (!open) void loadNotifications() }}
    >
      <Bell size={18} />
      {unreadCount > 0 && <span className="notification-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </button>
    {open && <section className="notification-popover" aria-label="Student notifications">
      <div className="notification-popover-heading">
        <strong>Notifications</strong>
        <button className="icon-button" type="button" aria-label="Close notifications" onClick={() => setOpen(false)}><X size={15} /></button>
      </div>
      {error && <p className="notification-error" role="alert">{error}</p>}
      {!notifications.length && !error && <p className="notification-empty">No notifications yet.</p>}
      {notifications.length > 0 && !latestUnreadNotifications.length && !error && <p className="notification-empty">You’re all caught up.</p>}
      {latestUnreadNotifications.length > 0 && <div className="notification-list">
        {latestUnreadNotifications.map(notification => <button
          className="notification-item unread"
          key={notification.id}
          type="button"
          onClick={() => void openNotification(notification)}
        >
          <strong>{notification.title}</strong>
          <span>{notification.body}</span>
          <small>{new Date(notification.createdAt).toLocaleString()}</small>
        </button>)}
      </div>}
      {pushEnabled
        ? <button className="secondary notification-push-button" type="button" onClick={() => void disablePush()} disabled={busy}>
          {busy ? 'Updating…' : 'Disable browser notifications'}
        </button>
        : <button className="secondary notification-push-button" type="button" onClick={() => void enablePush()} disabled={busy}>
          {busy ? 'Enabling…' : 'Enable browser notifications'}
        </button>}
      {pushMessage && <p className="notification-error" role="status">{pushMessage}</p>}
    </section>}
  </div>
}

function App() {
  const [initialStudyLocation] = useState(readResumeLocation)
  const [page, setPage] = useState(getInitialPage)
  const [subjectId, setSubjectId] = useState(initialStudyLocation?.subjectId || 'science1')
  const [sectionToOpen, setSectionToOpen] = useState('dashboard')
  const [chapterId, setChapterId] = useState(initialStudyLocation?.chapterId || 'gravitation')
  const [resumeLocation, setResumeLocation] = useState(initialStudyLocation)
  const [recentChapters, setRecentChapters] = useState(readRecentChapters)
  const [progress, setProgress] = useState(readProgress)
  const [quizHistory, setQuizHistory] = useState(() => readQuizHistory())
  const [language, setLanguage] = useState(readPreferredLanguage)
  const [textSize, setTextSize] = useState(readPreferredTextSize)
  const [sidebar, setSidebar] = useState(false)
  const [dark, setDark] = useState(false)
  const [guestMode, setGuestMode] = useState(false)
  const [search, setSearch] = useState('')
  const [account, setAccount] = useState(null)
  const [adminSession, setAdminSession] = useState(false)
  const [authStatus, setAuthStatus] = useState('checking')
  const [authError, setAuthError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const [offline, setOffline] = useState(() => navigator.onLine === false)
  const [installPrompt, setInstallPrompt] = useState(null)
  const [pwaError, setPwaError] = useState('')

  useEffect(() => {
    let active = true
    const updateConnection = () => setOffline(navigator.onLine === false)
    const captureInstallPrompt = event => {
      event.preventDefault()
      setInstallPrompt(event)
    }
    const clearInstallPrompt = () => setInstallPrompt(null)

    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)
    window.addEventListener('beforeinstallprompt', captureInstallPrompt)
    window.addEventListener('appinstalled', clearInstallPrompt)
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/service-worker.js').catch(error => {
        console.error('Science X offline support could not start', error)
        if (active) setPwaError('Offline support could not be enabled. Check your connection and reload.')
      })
    }
    return () => {
      active = false
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt)
      window.removeEventListener('appinstalled', clearInstallPrompt)
    }
  }, [])

  useEffect(() => {
    if (authStatus === 'authenticated' && !guestMode) {
      localStorage.setItem('science-progress', JSON.stringify(progress))
    }
  }, [progress, authStatus, guestMode])
  useEffect(() => {
    try { localStorage.setItem('science-language', language) } catch { /* Optional preference storage. */ }
  }, [language])
  useEffect(() => {
    try { localStorage.setItem('science-text-size', textSize) } catch { /* Optional preference storage. */ }
    document.documentElement.dataset.textSize = textSize
  }, [textSize])
  useEffect(() => {
    if (resumeLocation) {
      try { localStorage.setItem('science-resume-location', JSON.stringify(resumeLocation)) } catch { /* Optional preference storage. */ }
    }
  }, [resumeLocation])
  useEffect(() => {
    try { localStorage.setItem('science-recent-chapters', JSON.stringify(recentChapters)) } catch { /* Optional preference storage. */ }
  }, [recentChapters])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  useEffect(() => {
    let active = true
    const readSession = async path => {
      const response = await fetch(path, { credentials: 'same-origin' })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || `Could not check sign-in (${response.status}).`)
      return result
    }

    Promise.allSettled([readSession('/api/auth/session'), readSession('/api/admin/session')])
      .then(([accountResult, adminResult]) => {
        if (!active) return
        const signedInAccount = accountResult.status === 'fulfilled' && accountResult.value.authenticated
          ? accountResult.value.account
          : null
        const signedInAdmin = adminResult.status === 'fulfilled' && Boolean(adminResult.value.authenticated)
        setAccount(signedInAccount)
        setAdminSession(signedInAdmin)
        if (signedInAccount || signedInAdmin) {
          setAuthStatus('authenticated')
          return
        }
        setProgress({})
        const failures = [accountResult, adminResult].filter(result => result.status === 'rejected')
        if (failures.length) {
          if (navigator.onLine === false) {
            setProgress({})
            setGuestMode(true)
            setAuthStatus('unauthenticated')
            return
          }
          setAuthError([...new Set(failures.map(result => result.reason?.message).filter(Boolean))].join(' '))
          setAuthStatus('error')
        } else {
          setAuthStatus('unauthenticated')
        }
      })
    return () => { active = false }
  }, [])

  const offlineGuest = guestMode && offline
  const chapters = guestMode && !offlineGuest ? guestChaptersForSubject(subjectId) : chaptersForSubject(subjectId)
  const chapter = chapters.find(c => c.id === chapterId) || chapters[0] || curriculum.chapters[0]
  const subject = subjects.find(item => item.id === subjectId) || subjects.find(item => item.id === 'science1')
  const subjectHasContent = chapters.length > 0
  const lessonLanguage = subjectId === 'marathi'
    ? (language === 'Hindi' ? 'Hindi' : 'Marathi')
    : (language === 'Marathi' ? 'English' : language)
  const completed = chapters.filter(item => progress[item.id]).length
  const completionPercent = chapters.length ? Math.round(completed / chapters.length * 100) : 0
  const saveQuizAttempt = (id, score, total) => {
    const nextHistory = recordQuizAttempt(quizHistory, { chapterId: id, score, total })
    setQuizHistory(nextHistory)
    try {
      localStorage.setItem(QUIZ_HISTORY_KEY, JSON.stringify(nextHistory))
      return true
    } catch (error) {
      console.error('Science X could not save quiz history', error)
      return false
    }
  }
  const installApp = async () => {
    if (!installPrompt) return
    try {
      await installPrompt.prompt()
      await installPrompt.userChoice
      setInstallPrompt(null)
    } catch (error) {
      console.error('Science X install prompt failed', error)
      setPwaError('The app could not be installed. Try again from your browser menu.')
    }
  }
  const authenticated = Boolean(account || adminSession)
  const canSaveProgress = authenticated && !guestMode
  const resumeChapter = allCourseChapters.find(item => item.id === resumeLocation?.chapterId)
  const navigate = useCallback((next) => {
    setPage(next)
    setSidebar(false)
    const route = { admin: '/admin', 'admin-test': '/admin/test' }[next]
    if (route) {
      window.history.replaceState(null, '', route)
    } else if (window.location.pathname !== '/' || window.location.search) {
      window.history.replaceState(null, '', '/')
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const handleServiceWorkerMessage = event => {
      if (event.data?.type === 'science-navigate' && event.data.section === 'community') navigate('community')
    }
    navigator.serviceWorker.addEventListener('message', handleServiceWorkerMessage)
    return () => navigator.serviceWorker.removeEventListener('message', handleServiceWorkerMessage)
  }, [navigate])
  async function signOutFromTopbar() {
    setSigningOut(true)
    setSignOutError('')
    try {
      const endpoint = adminSession || account?.role === 'admin'
        ? '/api/admin/logout'
        : '/api/auth/logout'
      const response = await fetch(endpoint, { method: 'POST', credentials: 'same-origin' })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Sign-out failed.')
      setAccount(null)
      setAdminSession(false)
      setAuthStatus('unauthenticated')
      setAuthError('')
    } catch (error) {
      setSignOutError(error.message)
    } finally {
      setSigningOut(false)
    }
  }
  const saveResumePage = useCallback((id, pageIndex) => {
    const owner = subjectIdForChapter(id)
    setResumeLocation({ subjectId: owner, chapterId: id, pageIndex })
  }, [])
  const openChapter = (id, pageIndex = 0) => {
    const owner = subjectIdForChapter(id)
    if (guestMode && !offline) {
      const firstChapter = guestChaptersForSubject(owner)[0]
      if (!firstChapter || firstChapter.id !== id) {
        openSignIn()
        return
      }
    }
    setSubjectId(owner)
    setChapterId(id)
    setResumeLocation({ subjectId: owner, chapterId: id, pageIndex })
    setRecentChapters(current => [{ subjectId: owner, chapterId: id }, ...current.filter(item => item.chapterId !== id)].slice(0, 4))
    navigate('chapter')
  }
  const openQuizChapter = id => {
    const owner = subjectIdForChapter(id)
    if (guestMode && !offline && guestChaptersForSubject(owner)[0]?.id !== id) {
      openSignIn()
      return
    }
    setSubjectId(owner)
    setChapterId(id)
    navigate('quiz')
  }
  const openSubject = (id, destination = 'subject') => {
    setSubjectId(id)
    const firstChapter = chaptersForSubject(id)[0]
    if (firstChapter) setChapterId(firstChapter.id)
    navigate(destination)
  }
  const openSection = (section) => {
    if (guestMode && !offline && !['home', 'library', 'subject', 'chapter'].includes(section)) {
      openSignIn()
      return
    }
    if (section === 'community' && !account && !adminSession) {
      openSignIn()
      return
    }
    if (section === 'teacher') {
      navigate(section)
      return
    }
    if (['dashboard', 'lab', 'quiz', 'question-bank', 'revision'].includes(section)) {
      setSectionToOpen(section)
      navigate('subject-picker')
      return
    }
    navigate(section)
  }
  const sectionTitle = navItems.find(([id]) => id === sectionToOpen)?.[1] || 'this section'
  const continueLearning = () => {
    if (resumeLocation) openChapter(resumeLocation.chapterId, resumeLocation.pageIndex)
    else openChapter(chapter.id)
  }
  const enterGuestMode = () => {
    setGuestMode(true)
    setProgress({})
    setSubjectId('science1')
    setChapterId('gravitation')
    setResumeLocation({ subjectId: 'science1', chapterId: 'gravitation', pageIndex: 0 })
    navigate('home')
  }
  const openSignIn = () => {
    setGuestMode(false)
    navigate('account')
  }
  const updateAccount = nextAccount => {
    setAccount(nextAccount)
    if (nextAccount) {
      setGuestMode(false)
      setAuthStatus('authenticated')
      setProgress(readProgress())
    } else {
      setAuthStatus('unauthenticated')
    }
  }
  const changeTextSize = direction => {
    const sizes = ['normal', 'large', 'largest']
    const currentIndex = sizes.indexOf(textSize)
    const nextIndex = Math.max(0, Math.min(sizes.length - 1, currentIndex + direction))
    setTextSize(sizes[nextIndex])
  }

  if (authStatus === 'checking' && !['admin', 'admin-test', 'reset-password'].includes(page)) {
    return <PublicPage><div className="auth-loading">Checking your sign-in…</div></PublicPage>
  }
  if (!authenticated && !guestMode && !['admin', 'admin-test'].includes(page)) {
    if (page === 'reset-password') {
      return <PublicPage><PasswordSetupPage navigate={navigate} /></PublicPage>
    }
    return <PublicPage>
      <AuthAccessPage
        account={account}
        adminSession={adminSession}
        authError={authError}
        setAccount={updateAccount}
        setAdminSession={setAdminSession}
        onGuestAccess={enterGuestMode}
        navigate={navigate}
      />
    </PublicPage>
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <aside id="primary-sidebar" className={`sidebar ${sidebar ? 'open' : ''}`}>
        <button className="brand" onClick={() => navigate('home')}>
          <span className="brand-mark"><Atom size={21} /></span>
          <span><strong>Science<span>X</span></strong><small>Learning platform</small></span>
        </button>
        <nav aria-label="Main navigation">
          <p className="nav-label">LEARNING</p>
          {(guestMode
            ? offlineGuest
              ? navItems.filter(([id]) => !['account', 'community'].includes(id))
              : navItems.filter(([id]) => ['home', 'library'].includes(id))
            : navItems).map(([id, label, Icon]) => (
            <button key={id} className={page === id || (page === 'subject-picker' && sectionToOpen === id) ? 'active' : ''} onClick={() => openSection(id)}>
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <AppPreferences
          className="sidebar-preferences"
          language={lessonLanguage}
          subjectId={subjectId}
          setLanguage={setLanguage}
          textSize={textSize}
          changeTextSize={changeTextSize}
        />
        <div className="sidebar-progress">
          <div className="progress-head"><span>{guestMode ? 'Sign in to save progress' : 'Course progress'}</span><b>{completionPercent}%</b></div>
          <div
            className="track"
            role="progressbar"
            aria-label={`${subject.name} progress`}
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={completionPercent}
            aria-valuetext={`${completed} of ${chapters.length} chapters completed`}
          ><div style={{ width: `${completionPercent}%` }} /></div>
        </div>
        <button className="profile" onClick={guestMode ? openSignIn : () => navigate('account')}>
          <span className="avatar"><CircleUserRound size={22} /></span>
          <span><strong>{account?.name || (adminSession ? 'Administrator' : guestMode ? 'Guest learner' : 'Science Student')}</strong><small>{account?.role || (adminSession ? 'Admin' : guestMode ? 'Preview mode' : 'Std X learner')}</small></span>
          <ChevronRight size={16} />
        </button>
      </aside>
      {sidebar && <button className="backdrop" aria-label="Close menu" onClick={() => setSidebar(false)} />}

      <main>
        <header className="topbar">
          <button
            className="icon-button menu-button"
            type="button"
            aria-label="Open navigation menu"
            aria-controls="primary-sidebar"
            aria-expanded={sidebar}
            onClick={() => setSidebar(true)}
          ><Menu size={20} /></button>
          <div className="global-search">
            <Search size={17} />
            <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && navigate('library')} placeholder="Search subjects and chapters..." />
            <kbd>⌘ K</kbd>
          </div>
          <AppPreferences
            className="topbar-preferences"
            language={lessonLanguage}
            subjectId={subjectId}
            setLanguage={setLanguage}
            textSize={textSize}
            changeTextSize={changeTextSize}
          />
          {signOutError && <span className="topbar-signout-error" role="alert">{signOutError}</span>}
          <div className="top-actions">
            <button className="icon-button" type="button" aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'} onClick={() => setDark(v => !v)}>{dark ? <Sun size={18} /> : <Moon size={18} />}</button>
            <button className="continue-button" onClick={continueLearning} aria-label={resumeChapter ? `Continue ${resumeChapter.title}` : 'Start learning'}><Play size={15} fill="currentColor" /> Continue</button>
            {(account || adminSession) && <StudentNotificationCenter
              account={account || { id: 'environment-admin' }}
              openSubject={openSubject}
              openChapter={openChapter}
              navigate={navigate}
            />}
            {guestMode && <span className="guest-mode-badge">Guest · progress not saved</span>}
            {guestMode && <button className="secondary top-sign-out" onClick={openSignIn}>Sign in</button>}
            {authenticated && <button className="secondary top-sign-out" onClick={signOutFromTopbar} disabled={signingOut}>
              <LogOut size={15} />{signingOut ? 'Signing out…' : 'Sign out'}
            </button>}
          </div>
        </header>
        {(offline || installPrompt || pwaError) && <div className={`app-status-banner ${offline ? 'offline' : ''}`} role="status">
          <span>
            {offline
              ? 'You’re offline. Previously loaded lessons and practice may still be available.'
              : pwaError || 'Install Science X for faster access to your lessons and practice.'}
          </span>
          {installPrompt && <button className="secondary" type="button" onClick={() => void installApp()}>Install app</button>}
        </div>}

        <div id="main-content" tabIndex={-1}>
        {page === 'home' && <HomePage
          completed={completed}
          progress={progress}
          navigate={navigate}
          subjects={subjects}
          openSubject={openSubject}
          openChapter={openChapter}
          continueLearning={continueLearning}
          resumeChapter={resumeChapter}
          resumeLocation={resumeLocation}
          recentChapters={recentChapters}
          allChapters={guestMode && !offlineGuest ? allCourseChapters.filter(chapter => chapter.number === 1) : allCourseChapters}
          guestMode={guestMode}
        />}
        {page === 'library' && <LibraryPage subjects={subjects} search={search} setSearch={setSearch} openSubject={openSubject} />}
        {page === 'subject' && <SubjectPage subject={subject} navigate={navigate} openChapter={openChapter}         guestMode={guestMode} language={lessonLanguage} />}
        {page === 'subject-picker' && <SubjectPicker subjects={subjects} sectionTitle={sectionTitle} openSubject={openSubject} destination={sectionToOpen} guestMode={guestMode} />}
        {page !== 'home' && page !== 'library' && page !== 'formulas' && page !== 'subject' && page !== 'subject-picker' && page !== 'teacher' && page !== 'community' && <CourseContext subject={subject} navigate={navigate} />}
        {page === 'dashboard' && (subjectHasContent ? <DashboardPage chapters={chapters} openChapter={openChapter} openQuizChapter={openQuizChapter} progress={progress} completed={completed} quizHistory={quizHistory} /> : <SubjectComingSoon subject={subject} navigate={navigate} />)}
        {page === 'chapter' && subjectHasContent && (subject.id === 'science2'
          ? <Suspense fallback={<div className="content" role="status">Loading chapter…</div>}>
              <Science2ChapterPage
                key={chapter.id}
                chapter={chapter}
                chapters={chapters}
                complete={!!progress[chapter.id]}
                canSaveProgress={canSaveProgress}
                initialPageIndex={resumeLocation?.chapterId === chapter.id ? resumeLocation.pageIndex : 0}
                onPageChange={saveResumePage}
                onComplete={() => {
                  if (canSaveProgress) setProgress(current => ({ ...current, [chapter.id]: true }))
                  else openSignIn()
                }}
                openChapter={openChapter}
                navigate={navigate}
                openSection={openSection}
                language={lessonLanguage}
                setLanguage={setLanguage}
              />
            </Suspense>
          : <ChapterPage
            key={chapter.id}
            chapter={chapter}
            chapters={chapters}
            openChapter={openChapter}
            progress={progress}
            setProgress={setProgress}
            canSaveProgress={canSaveProgress}
            onRequireSignIn={openSignIn}
            initialPageIndex={resumeLocation?.chapterId === chapter.id ? resumeLocation.pageIndex : 0}
            onPageChange={saveResumePage}
            language={lessonLanguage}
            setLanguage={setLanguage}
            navigate={navigate}
            openSection={openSection}
          />)}
        {page === 'formulas' && <FormulaLibraryPage subjects={subjects} guestMode={guestMode} />}
        {page === 'teacher' && <TeacherPage />}
        {page === 'community' && <CommunityPage account={account || { id: 'environment-admin', name: 'Administrator', role: 'admin' }} />}
        {page === 'lab' && (subject.id === 'science2'
          ? <Suspense fallback={<div className="content" role="status">Loading activities…</div>}>
              <Science2ActivityPage chapters={chapters} openChapter={openChapter} language={lessonLanguage} setLanguage={setLanguage} />
            </Suspense>
          : subject.id === 'math1'
            ? <div className="content"><PageHeading eyebrow="SIMULATION LAB" title="Math simulations coming soon" text="The Math 1 Chapter 1 lessons, worked practice, and formulas are available from the Library and Formula section." /></div>
            : subjectHasContent ? <LabPage /> : <SubjectComingSoon subject={subject} navigate={navigate} />)}
        {page === 'quiz' && (subject.id === 'science2'
          ? <Suspense fallback={<div className="content" role="status">Loading quiz…</div>}>
              <Science2QuizPage chapter={chapter} language={lessonLanguage} setLanguage={setLanguage} onQuizComplete={saveQuizAttempt} />
            </Suspense>
          : subjectHasContent ? <QuizPage chapter={chapter} language={lessonLanguage} onQuizComplete={saveQuizAttempt} /> : <SubjectComingSoon subject={subject} navigate={navigate} />)}
        {page === 'question-bank' && (subject.id === 'science2'
          ? <Suspense fallback={<div className="content" role="status">Loading questions…</div>}>
              <Science2QuestionBankPage chapter={chapter} language={lessonLanguage} setLanguage={setLanguage} />
            </Suspense>
          : subjectHasContent ? <QuestionBankPage chapter={chapter} openChapter={openChapter} language={lessonLanguage} /> : <SubjectComingSoon subject={subject} navigate={navigate} />)}
        {page === 'revision' && (subjectHasContent ? <RevisionPage chapters={chapters} openChapter={openChapter} language={lessonLanguage} setLanguage={setLanguage} /> : <SubjectComingSoon subject={subject} navigate={navigate} />)}
        {page === 'account' && !guestMode && <AccountPage account={account} adminSession={adminSession} setAccount={updateAccount} setAdminSession={setAdminSession} navigate={navigate} />}
        {page === 'reset-password' && <PasswordSetupPage navigate={navigate} />}
        {CONTENT_SECTION_IDS.has(page === 'chapter' ? 'library' : page) && (
          <CourseContentPanel
            key={`${page === 'chapter' ? 'library' : page}-${subjectId}`}
            currentSection={page === 'chapter' ? 'library' : page}
            currentSubject={subjectId}
            account={guestMode ? null : account}
            adminSession={guestMode ? false : adminSession}
            guestMode={guestMode}
          />
        )}
        {page === 'admin' && <AdminPage onAdminSessionChange={setAdminSession} adminSession={adminSession} account={account} navigate={navigate} />}
        {page === 'admin-test' && (adminSession
          ? <AdminTestPage navigate={navigate} />
          : <AdminPage onAdminSessionChange={setAdminSession} adminSession={adminSession} account={account} navigate={navigate} />)}
        </div>
      </main>
      <nav className="mobile-bottom-nav" aria-label="Primary navigation">
        <button className={page === 'home' ? 'active' : ''} onClick={() => navigate('home')}><Home size={18} /><span>Home</span></button>
        <button className={page === 'library' || page === 'subject' ? 'active' : ''} onClick={() => navigate('library')}><BookOpen size={18} /><span>Courses</span></button>
        <button onClick={continueLearning}><Play size={18} /><span>Continue</span></button>
        <button className={page === 'dashboard' ? 'active' : ''} onClick={() => openSection('dashboard')}><LayoutDashboard size={18} /><span>Progress</span></button>
      </nav>
    </div>
  )
}

function HomePage({
  completed,
  progress,
  navigate,
  subjects,
  openSubject,
  openChapter,
  continueLearning,
  resumeChapter,
  resumeLocation,
  recentChapters,
  allChapters,
  guestMode,
}) {
  const recent = recentChapters
    .map(item => ({
      ...item,
      chapter: allChapters.find(chapter => chapter.id === item.chapterId),
      subject: subjects.find(subject => subject.id === item.subjectId),
    }))
    .filter(item => item.chapter && item.subject)
  const resumePage = resumeChapter?.pages?.[resumeLocation?.pageIndex]

  return (
    <div className="content">
      <section className="hero">
        <div>
          <span className="eyebrow"><Sparkles size={14} /> YOUR LEARNING COMPANION</span>
          <h1>Learn every subject.<br /><em>Understand the world.</em></h1>
          <p>Choose a subject, explore its chapters, and learn with focused practice and interactive lessons.</p>
          <div className="hero-actions">
            <button className="primary" onClick={resumeChapter ? continueLearning : () => navigate('library')}>
              <Play size={15} fill="currentColor" /> {resumeChapter ? 'Continue learning' : 'Explore subjects'}
            </button>
            <button className="secondary" onClick={() => navigate('library')}>Browse all courses</button>
          </div>
        </div>
        <div className="hero-visual" aria-label="Science illustration">
          <div className="orbit orbit-one"><span /></div>
          <div className="orbit orbit-two"><span /></div>
          <div className="atom-core"><Atom size={64} /></div>
          <div className="floating-card card-a"><FlaskConical size={18} /><span><small>Experiments</small><b>Explore safely</b></span></div>
          <div className="floating-card card-b"><Trophy size={18} /><span><small>Progress</small><b>{completed}/10 chapters</b></span></div>
        </div>
      </section>

      {guestMode && <p className="guest-home-notice" role="status">You’re browsing as a guest. Sign in to save chapter progress.</p>}

      {resumeChapter && <section className="resume-panel">
        <div>
          <span className="eyebrow">PICK UP WHERE YOU LEFT OFF</span>
          <h2>{resumeChapter.title}</h2>
          <p>{subjects.find(item => item.id === resumeLocation.subjectId)?.name}
            {resumePage ? ` · Book page ${resumePage.bookPage}` : ''}
          </p>
        </div>
        <button className="primary" onClick={continueLearning}><Play size={15} fill="currentColor" /> Continue</button>
      </section>}

      {recent.length > 0 && <section className="recent-section">
        <div className="section-head">
          <div><span className="eyebrow">YOUR ACTIVITY</span><h2>Recently opened</h2></div>
        </div>
        <div className="recent-chapter-grid">
          {recent.map(({ chapter, subject: recentSubject }) => <button
            className="recent-chapter-card"
            key={chapter.id}
            onClick={() => openChapter(chapter.id)}
          >
            <span>{recentSubject.name} · CHAPTER {String(chapter.number).padStart(2, '0')}</span>
            <strong>{chapter.title}</strong>
            <small>Open chapter <ChevronRight size={14} /></small>
          </button>)}
        </div>
      </section>}

      <section className="section-head">
        <div><span className="eyebrow">COURSE CONTENT</span><h2>Explore subjects</h2></div>
        <button className="text-button" onClick={() => navigate('library')}>View all subjects <ChevronRight size={16} /></button>
      </section>
      <p className="subject-intro">Select a subject to see its chapters. Science 1, Science 2, and Mathematics 1 Chapter 1 are available.</p>
      <div className="subject-grid">
        {subjects.map((item, index) => {
          const subjectChapters = chaptersForSubject(item.id)
          const courseProgress = subjectChapters.length
            ? { completed: subjectChapters.filter(chapter => progress[chapter.id]).length, total: subjectChapters.length }
            : null
          return <SubjectCard key={item.id} subject={item} index={index} openSubject={openSubject} courseProgress={courseProgress} />
        })}
      </div>
    </div>
  )
}

function ChapterCard({ chapter, index, openChapter, language = 'English' }) {
  const icons = [Atom, LayoutDashboard, FlaskConical, ZapIcon, ThermometerIcon, SunIcon]
  const Icon = icons[index] || BookOpen
  return (
    <button className="chapter-card" onClick={() => openChapter(chapter.id)} style={{ '--accent': chapter.accent }}>
      <span className="chapter-icon"><Icon size={22} /></span>
      <span className="chapter-number">{language === 'Hindi' ? 'अध्याय' : 'CHAPTER'} {String(chapter.number).padStart(2, '0')}</span>
      <strong>{localized(language, chapter.title, chapter.titleHindi)}</strong>
      <small>{chapter.pages.length} {chapter.localLesson ? 'lessons' : language === 'Hindi' ? 'पाठ्यपुस्तक पृष्ठ' : 'source pages'}</small>
      <span className="card-arrow"><ChevronRight size={17} /></span>
    </button>
  )
}

function SubjectCard({ subject, index, openSubject, courseProgress }) {
  const ready = !!subject.available
  return (
    <button className={`subject-card ${ready ? 'ready' : ''}`} onClick={() => openSubject(subject.id)}>
      <span className="subject-card-icon"><BookOpen size={20} /></span>
      <span className="subject-card-number">SUBJECT {String(index + 1).padStart(2, '0')}</span>
      <strong>{subject.name}</strong>
      <small>{subject.description}</small>
      {courseProgress && <span className="subject-progress">
        <span>{courseProgress.completed}/{courseProgress.total} chapters · {Math.round(courseProgress.completed / courseProgress.total * 100)}%</span>
        <span className="track"><span style={{ width: `${courseProgress.completed / courseProgress.total * 100}%` }} /></span>
      </span>}
      <span className={`subject-status ${ready ? 'available' : ''}`}>{ready ? 'CONTENT AVAILABLE' : 'COMING SOON'}</span>
    </button>
  )
}

function ZapIcon(props) { return <Sparkles {...props} /> }
function ThermometerIcon(props) { return <Atom {...props} /> }
function SunIcon(props) { return <Sun {...props} /> }

function LibraryPage({ subjects, search, setSearch, openSubject }) {
  const query = search.trim().toLowerCase()
  const filteredSubjects = subjects.filter(subject =>
    !query || `${subject.name} ${subject.description}`.toLowerCase().includes(query) ||
    chaptersForSubject(subject.id).some(chapter =>
      `${chapter.title} ${chapter.titleHindi || ''} ${chapter.subtitle} ${chapter.subtitleHindi || ''} ${chapter.objectives.join(' ')} ${chapter.objectivesHindi?.join(' ') || ''} ${chapter.topics?.map(topic => `${topic.title} ${topic.titleHindi} ${topic.explanation} ${topic.explanationHindi}`).join(' ') || ''}`.toLowerCase().includes(query)
    )
  )
  return (
    <div className="content">
      <PageHeading eyebrow="COURSE CONTENT" title="Explore subjects" text="Choose a subject to browse its chapters and learning materials." />
      <div className="library-tools">
        <div className="inline-search"><Search size={18} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search subjects and chapters..." /></div>
        <span>{filteredSubjects.length} of {subjects.length} subjects</span>
      </div>
      <div className="subject-grid">
        {filteredSubjects.map((subject, index) => <SubjectCard key={subject.id} subject={subject} index={subjects.indexOf(subject)} openSubject={openSubject} />)}
        {filteredSubjects.length === 0 && <p className="subject-intro">No subjects match that search.</p>}
      </div>
    </div>
  )
}

function FormulaLibraryPage({ subjects, guestMode }) {
  const [selectedSubjectId, setSelectedSubjectId] = useState('science1')
  const [selectedChapterId, setSelectedChapterId] = useState('gravitation')
  const selectedSubject = subjects.find(item => item.id === selectedSubjectId)
  const chapters = guestMode ? guestChaptersForSubject(selectedSubjectId) : chaptersForSubject(selectedSubjectId)
  const selectedChapter = chapters.find(chapter => chapter.id === selectedChapterId)
  const formulas = formulaLibrary[selectedSubjectId]?.[selectedChapterId] ||
    math1FormulaLibrary[selectedChapterId] ||
    []
  const categories = [...new Set(formulas.map(formula => formula.category))]

  function selectSubject(id) {
    setSelectedSubjectId(id)
    setSelectedChapterId(chaptersForSubject(id)[0]?.id || '')
  }

  return <div className="content formula-library-page">
    <PageHeading eyebrow="QUICK REFERENCE" title="Formula library" text="Browse formulas by subject and chapter." />
    <div className="panel formula-controls">
      <label>Subject
        <select value={selectedSubjectId} onChange={event => selectSubject(event.target.value)}>
          {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
      </label>
      <label>Chapter
        <select value={selectedChapterId} disabled={!chapters.length} onChange={event => setSelectedChapterId(event.target.value)}>
          {chapters.length
            ? chapters.map(chapter => <option key={chapter.id} value={chapter.id}>Chapter {chapter.number}: {chapter.title}</option>)
            : <option value="">Select a subject with chapters</option>}
        </select>
      </label>
    </div>
    {!chapters.length
      ? <div className="panel formula-empty"><Calculator size={22} /><h2>{selectedSubject?.name} formulas are coming soon</h2><p>Science 1 Chapters 1–4 and Mathematics 1 Chapter 1 are available now.</p></div>
      : selectedChapter && formulas.length
        ? <>
          <div className="formula-library-heading"><h2>{selectedSubject.name} · Chapter {selectedChapter.number}: {selectedChapter.title}</h2><span>{formulas.length} formulas and relationships</span></div>
          {categories.map(category => <section className="formula-category-section" key={category}>
            <h3>{category}</h3>
            <div className="formula-grid">
              {formulas.filter(formula => formula.category === category).map(formula => <article className="panel formula-card" key={formula.title}>
                <h4>{formula.title}</h4>
                <code className="formula-expression">{formula.equation}</code>
                <p>{formula.description}</p>
                <small>{formula.symbols}</small>
              </article>)}
            </div>
          </section>)}
        </>
        : <div className="panel formula-empty"><Calculator size={22} /><h2>No quick-reference formulas for this chapter yet</h2><p>Science 1 Chapters 1–4 and Mathematics 1 Chapter 1 are available now.</p></div>}
  </div>
}

function SubjectPage({ subject, navigate, openChapter, guestMode, language = 'English' }) {
  const chapters = guestMode ? guestChaptersForSubject(subject.id) : chaptersForSubject(subject.id)
  const hasContent = chapters.length > 0
  return (
    <div className="content">
      <button className="back-library" onClick={() => navigate('library')}>← All subjects</button>
      <PageHeading
        eyebrow="COURSE CONTENT"
        title={hasContent
          ? (language === 'Hindi' ? 'अध्याय देखें' : 'Explore chapters')
          : `${subject.name} chapters`}
        text={hasContent
          ? `${subject.name} · ${subject.description}${guestMode ? (language === 'Hindi' ? ' · अतिथि पूर्वावलोकन: केवल अध्याय 1' : ' · Guest preview: Chapter 1 only') : ''}`
          : `${subject.description} · Subject content will be added later.`}
      />
      {hasContent
        ? <div className="chapter-grid">{chapters.map((chapter, index) => <ChapterCard key={chapter.id} chapter={chapter} index={index} openChapter={openChapter} language={language} />)}</div>
        : <section className="subject-placeholder">
          <span>CONTENT COMING SOON</span>
          <h2>{subject.name} chapters will be added later.</h2>
          <p>This subject is ready for its chapter list and learning materials.</p>
          <button className="secondary" onClick={() => navigate('library')}>Explore all subjects <ChevronRight size={16} /></button>
        </section>}
    </div>
  )
}

function SubjectPicker({ subjects, sectionTitle, openSubject, destination, guestMode }) {
  return (
    <div className="content">
      <PageHeading eyebrow="COURSE CONTENT" title="Explore subjects" text={`Choose a subject to open ${sectionTitle}.`} />
      <p className="subject-intro">Science 1 and Science 2 are ready. Other subjects will open when their learning content is added.</p>
      <div className="subject-grid">
        {subjects.map((subject, index) => (
          <SubjectCard
            key={subject.id}
            subject={subject}
            index={index}
            openSubject={id => openSubject(id, destination)}
          />
        ))}
      </div>
    </div>
  )
}

function CourseContext({ subject, navigate }) {
  return (
    <div className="course-context">
      <span>COURSE CONTENT</span>
      <button onClick={() => navigate('library')}>Explore subjects</button>
      <ChevronRight size={14} />
      <strong>{subject.name}</strong>
      <button onClick={() => navigate('subject')}>Explore chapters</button>
    </div>
  )
}

function SubjectComingSoon({ subject, navigate }) {
  return (
    <div className="content">
      <PageHeading eyebrow="COURSE CONTENT" title={`${subject.name} content coming soon`} text="This subject has been added to the course structure. Its chapters and lessons can be added when the content is ready." />
      <button className="secondary" onClick={() => navigate('subject')}>Explore chapters <ChevronRight size={16} /></button>
      <button className="text-button subject-back-button" onClick={() => navigate('library')}>Explore all subjects</button>
    </div>
  )
}

function PageHeading({ eyebrow, title, text }) {
  return <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{text && <p>{text}</p>}</div>
}

function AppPreferences({ className = '', language, subjectId = 'science1', setLanguage, textSize, changeTextSize }) {
  const sizes = ['normal', 'large', 'largest']
  const sizeIndex = sizes.indexOf(textSize)
  const options = subjectId === 'marathi'
    ? [{ value: 'Marathi', label: 'Marathi' }, { value: 'Hindi', label: 'Hindi' }]
    : [{ value: 'English', label: 'English' }, { value: 'Hindi', label: 'Hindi' }]
  return <div className={`app-preferences ${className}`}>
    <label className="preference-language">
      <Languages size={16} aria-hidden="true" />
      <span className="sr-only">Lesson language, where translations are available</span>
      <select
        value={language}
        onChange={event => setLanguage(event.target.value)}
        aria-label="Lesson language, where translations are available"
        title="Choose the language for translated lessons"
      >
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
    <div className="text-size-control" role="group" aria-label="Text size">
      <button type="button" aria-label="Decrease text size" disabled={sizeIndex === 0} onClick={() => changeTextSize(-1)}>A−</button>
      <span aria-hidden="true">Text</span>
      <button type="button" aria-label="Increase text size" disabled={sizeIndex === sizes.length - 1} onClick={() => changeTextSize(1)}>A+</button>
    </div>
  </div>
}

function ChapterPage({
  chapter,
  chapters,
  openChapter,
  progress,
  setProgress,
  canSaveProgress,
  onRequireSignIn,
  initialPageIndex = 0,
  onPageChange,
  language,
  setLanguage,
  navigate,
  openSection,
}) {
  const [tab, setTab] = useState(chapter.localLesson ? 'concepts' : 'visual')
  const [pageIndex, setPageIndex] = useState(initialPageIndex)
  const [learnContent, setLearnContent] = useState({ status: 'loading', pages: [] })
  const source = chapter.pages[pageIndex]
  const complete = !!progress[chapter.id]
  const markComplete = () => {
    if (canSaveProgress) setProgress(current => ({ ...current, [chapter.id]: true }))
    else onRequireSignIn()
  }
  const nextChapter = chapters[Math.min(chapter.number, chapters.length - 1)] || chapter
  const pageProgress = Math.round(((pageIndex + 1) / chapter.pages.length) * 100)

  useEffect(() => onPageChange(chapter.id, pageIndex), [chapter.id, pageIndex, onPageChange])

  useEffect(() => {
    let active = true
    if (chapter.localLesson) {
      setLearnContent({ status: 'ready', pages: [] })
      return () => { active = false }
    }
    setLearnContent({ status: 'loading', pages: [] })
    fetch(`/api/content?chapterId=${encodeURIComponent(chapter.id)}`)
      .then(async response => {
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'Could not load lesson text.')
        return result.pages
      })
      .then(pages => {
        if (active) setLearnContent({ status: 'ready', pages })
      })
      .catch(error => {
        if (active) setLearnContent({ status: 'error', pages: [], error: error.message })
      })
    return () => { active = false }
  }, [chapter.id, chapter.localLesson])

  const uploadedPage = learnContent.pages.find(page => page.pageIndex === pageIndex)
  const uploadedText = uploadedPage?.text.trim()
  const wordCount = uploadedText ? uploadedText.split(/\s+/).length : 0
  const readingMinutes = wordCount ? Math.max(1, Math.ceil(wordCount / 220)) : null

  return (
    <div className="content chapter-layout">
      <aside className="chapter-sidebar">
        <button className="back-library" onClick={() => navigate('library')}>{language === 'Hindi' ? '← सभी अध्याय' : '← All chapters'}</button>
        <span className="chapter-kicker">{language === 'Hindi' ? 'अध्याय' : 'CHAPTER'} {String(chapter.number).padStart(2, '0')}</span>
        <h2>{localized(language, chapter.title, chapter.titleHindi)}</h2>
        <div className="chapter-tabs">
          {['visual', 'concepts', 'learn', 'overview', ...(chapter.localLesson && !chapter.pdf ? [] : ['source'])].map(t => <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>{
            language === 'Hindi'
              ? { visual: 'चित्र पृष्ठ', concepts: 'अवधारणाएँ', learn: 'अध्ययन', overview: 'अवलोकन', source: 'PDF पुस्तक' }[t]
              : { visual: 'Picture Pages', concepts: 'Concepts', learn: 'Learn', overview: 'Overview', source: 'PDF Source' }[t]
          }</button>)}
        </div>
        <div className="chapter-pages">
          {chapter.pages.map((p, i) => (
            <button key={p.pdfPage} className={pageIndex === i ? 'active' : ''} onClick={() => { setPageIndex(i); setTab('learn') }}>
              <span>{i + 1}</span><b>{chapter.localLesson ? `Lesson ${i + 1}` : `Page ${p.bookPage}`}</b>
            </button>
          ))}
        </div>
      </aside>
      <article className="lesson">
        {tab === 'visual' && (chapter.id === 'gravitation'
          ? <GravitationVisualPages language={language} setLanguage={setLanguage} />
          : chapter.id === 'periodic'
            ? <PeriodicVisualPages />
            : chapter.id === 'reactions'
              ? <ChemicalReactionVisualPages />
            : chapter.id === 'electric'
              ? <ElectricVisualPages />
            : chapter.id === 'heat'
              ? <HeatVisualPages />
            : chapter.id === 'refraction'
              ? <RefractionVisualPages />
            : chapter.id === 'lenses'
              ? <LensVisualPages />
            : chapter.id === 'metallurgy'
              ? <MetallurgyVisualPages />
            : chapter.id === 'carbon'
              ? <CarbonVisualPages />
            : chapter.id === 'space'
              ? <SpaceVisualPages />
            : <ChapterVisualPages chapter={chapter} language={language} setLanguage={setLanguage} />)}
        {tab === 'concepts' && <ConceptGuide chapter={chapter} language={language} />}
        {tab === 'learn' && <>
          <div className="lesson-meta"><span>{language === 'Hindi'
            ? chapter.id.startsWith('math1-')
              ? 'दसवीं गणित भाग 1'
              : (chapter.id.startsWith('marathi-') ? 'दसवीं मराठी' : 'दसवीं विज्ञान')
            : chapter.id.startsWith('math1-')
              ? 'STANDARD X MATHEMATICS 1'
              : (chapter.id.startsWith('marathi-') ? 'STANDARD X MARATHI' : 'STANDARD X SCIENCE')
          } · {language === 'Hindi' ? 'अध्याय' : 'CHAPTER'} {String(chapter.number).padStart(2, '0')}</span><span>{language === 'Hindi' ? (complete ? 'अध्याय पूर्ण' : chapter.localLesson ? 'अध्ययन पाठ' : 'पाठ्यपुस्तक पाठ') : (complete ? 'CHAPTER COMPLETED' : chapter.localLesson ? 'GUIDED LESSON' : 'TEXTBOOK LESSON')}</span></div>
          <h1>{localized(language, chapter.title, chapter.titleHindi)}</h1>
          <section className="reader-progress-card" aria-label="Reading progress">
            <div className="reader-progress-heading">
              <span>{language === 'Hindi' ? 'आपकी अध्ययन प्रगति' : 'YOUR READING PROGRESS'}</span>
              <strong>{language === 'Hindi' ? `पृष्ठ ${pageIndex + 1} / ${chapter.pages.length}` : `${chapter.localLesson ? 'Lesson' : 'Page'} ${pageIndex + 1} of ${chapter.pages.length}`}</strong>
            </div>
            <div
              className="reader-progress-track"
              role="progressbar"
              aria-label="Chapter reading progress"
              aria-valuemin={1}
              aria-valuemax={chapter.pages.length}
              aria-valuenow={pageIndex + 1}
              aria-valuetext={`Page ${pageIndex + 1} of ${chapter.pages.length}`}
            >
              <span style={{ width: `${pageProgress}%` }} />
            </div>
            <div className="reader-page-details">
              <span><b>{chapter.localLesson && !chapter.pdf ? 'LESSON' : language === 'Hindi' ? 'पाठ्यपुस्तक पृष्ठ' : 'TEXTBOOK PAGE'}</b>{chapter.localLesson && !chapter.pdf ? pageIndex + 1 : source.bookPage}</span>
              {(!chapter.localLesson || chapter.pdf) && <span><b>{language === 'Hindi' ? 'PDF स्रोत' : 'PDF SOURCE'}</b>{source.pdfPage}</span>}
              <span><b>{language === 'Hindi' ? 'पठन समय' : 'READING TIME'}</b>{readingMinutes ? `~${readingMinutes} ${language === 'Hindi' ? 'मिनट' : 'min'}` : '—'}</span>
            </div>
          </section>
          <div className="lead-note"><Sparkles size={18} /><div><b>{language === 'Hindi' ? 'अध्ययन लक्ष्य' : 'Learning goal'}</b><p>{(language === 'Hindi' ? chapter.objectivesHindi || chapter.objectives : chapter.objectives).join(' · ')}</p></div></div>
          <div className="reader-content">
            {learnContent.status === 'loading' && <div className="learn-empty"><span className="reader-state-icon"><BookOpen size={20} /></span><strong>Preparing your lesson</strong><span>Loading published textbook text…</span></div>}
            {learnContent.status === 'error' && <div className="learn-empty learn-error"><strong>Lesson text couldn’t be loaded</strong><span>{learnContent.error}</span><button className="text-button" onClick={() => setTab('source')}>View original PDF page <ChevronRight size={15} /></button></div>}
            {learnContent.status === 'ready' && uploadedPage && <SourceText text={language === 'Hindi' ? (source.textHindi || uploadedPage.text) : uploadedPage.text} />}
            {learnContent.status === 'ready' && !uploadedPage && source.text && <SourceText text={language === 'Hindi' ? (source.textHindi || source.text) : source.text} />}
            {learnContent.status === 'ready' && !uploadedPage && !source.text && (
              <div className="learn-empty"><span className="reader-state-icon"><BookOpen size={20} /></span><strong>Text for this page isn’t published yet</strong><span>Continue studying from the original textbook page.</span><button className="text-button" onClick={() => setTab('source')}>View original PDF page <ChevronRight size={15} /></button></div>
            )}
          </div>
          <div className="lesson-footer">
            <button className="secondary" disabled={pageIndex === 0} onClick={() => setPageIndex(v => v - 1)}>← Previous page</button>
            {pageIndex < chapter.pages.length - 1
              ? <button className="primary" onClick={() => setPageIndex(v => v + 1)}>Next page <ChevronRight size={16} /></button>
              : <button className="primary" onClick={markComplete}>
                {complete
                  ? <><Check size={16} /> Completed</>
                  : canSaveProgress ? 'Mark chapter complete' : 'Sign in to save progress'}
              </button>}
          </div>
        </>}
        {tab === 'overview' && <Overview chapter={chapter} openSection={openSection} language={language} />}
        {tab === 'source' && <div className="pdf-panel"><h1>Original PDF page {source.pdfPage}</h1><iframe src={`${chapter.pdf || '/resource/science.pdf'}#page=${source.pdfPage}`} title="Original textbook PDF" /></div>}
        {nextChapter.id !== chapter.id && tab === 'learn' && <button className="next-chapter" onClick={() => openChapter(nextChapter.id)}>Next chapter: {nextChapter.title} <ChevronRight size={16} /></button>}
      </article>
    </div>
  )
}

function AccountPage({ account, adminSession, setAccount, setAdminSession, navigate }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function signIn(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Sign-in failed.')
      setAccount(result.account)
      setPassword('')
      navigate('home')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch(account?.role === 'admin' ? '/api/admin/logout' : '/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Sign-out failed.')
      setAccount(null)
      if (account?.role === 'admin') setAdminSession(false)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="content account-page">
    <PageHeading eyebrow="STUDENT & TEACHER ACCESS" title="Your account" text="Sign in to access your learning account or teacher content tools." />
    {account
      ? <section className="panel account-card">
        <div><span className="eyebrow">SIGNED IN AS {account.role.toUpperCase()}</span><h2>{account.name}</h2><p>{account.email}</p></div>
        <div className="account-actions">
          {account.role === 'teacher' && <button className="primary" onClick={() => navigate('home')}>Open course tools</button>}
          <button className="secondary" onClick={signOut} disabled={busy}>{busy ? 'Signing out…' : 'Sign out'}</button>
        </div>
      </section>
      : adminSession
        ? <section className="panel account-card">
          <div><span className="eyebrow">ADMINISTRATOR</span><h2>Admin session active</h2><p>Manage accounts and course content from the secure admin panel.</p></div>
          <button className="primary" onClick={() => navigate('admin')}>Open admin panel</button>
        </section>
        : <form className="admin-login account-login panel" onSubmit={signIn}>
          <label>Email<input type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} required /></label>
          <PasswordField label="Password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} />
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <p className="admin-help">Accounts are created by an administrator. For access or a password reset, ask your administrator for a one-time setup link.</p>
        </form>}
    {error && account && <p className="admin-error" role="alert">{error}</p>}
  </div>
}

function PasswordField({ label, autoComplete, value, onChange }) {
  const [isVisible, setIsVisible] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const visible = isVisible || isHovered

  return <label>{label}
    <span className="password-field">
      <input type={visible ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={onChange} required />
      <button
        className="password-visibility-toggle"
        type="button"
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={() => setIsVisible(current => !current)}
      >
        {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
      </button>
    </span>
  </label>
}

function PasswordSetupPage({ navigate }) {
  const token = new URLSearchParams(window.location.search).get('token') || ''
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [complete, setComplete] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (password !== confirmPassword) {
      setError('The passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const response = await fetch('/api/auth/reset', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Password setup failed.')
      setComplete(true)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="content account-page">
    <PageHeading eyebrow="SECURE ACCOUNT SETUP" title={complete ? 'Password saved' : 'Choose a password'} text={complete ? 'Your account is ready. Sign in with your email and new password.' : 'Use a private password with at least 12 characters. This one-time link expires after 30 minutes.'} />
    {complete
      ? <button className="primary" onClick={() => navigate('account')}>Go to sign in</button>
      : !token
        ? <p className="admin-error">This link is missing its setup token. Ask your administrator for a new link.</p>
        : <form className="admin-login account-login panel" onSubmit={submit}>
          <label>New password<input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} required /></label>
          <label>Confirm password<input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} required /></label>
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button className="primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Set password'}</button>
        </form>}
  </div>
}

function CourseContentPanel({ currentSection, currentSubject, account, adminSession, guestMode = false }) {
  const [section, setSection] = useState(currentSection)
  const [subjectId, setSubjectId] = useState(currentSubject)
  const [items, setItems] = useState([])
  const [loadStatus, setLoadStatus] = useState('loading')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [mcqTitle, setMcqTitle] = useState('')
  const [pdfTitle, setPdfTitle] = useState('')
  const pdfInputRef = useRef(null)
  const [mcqJson, setMcqJson] = useState('{\n  "questions": [\n    {\n      "question": "Write a question",\n      "options": ["Option A", "Option B", "Option C", "Option D"],\n      "correctIndex": 0,\n      "explanation": "Explain why this answer is correct."\n    }\n  ]\n}')
  const [pdfFile, setPdfFile] = useState(null)
  const [editingId, setEditingId] = useState('')
  const [editingTitle, setEditingTitle] = useState('')
  const [editingPayload, setEditingPayload] = useState('')
  const [editingSection, setEditingSection] = useState('')
  const [editingSubjectId, setEditingSubjectId] = useState('')
  const canAuthor = account?.role === 'teacher' || account?.role === 'admin' || adminSession
  const canManage = adminSession

  async function loadItems() {
    if (guestMode) {
      setItems([])
      setLoadStatus('ready')
      setError('')
      return
    }
    setLoadStatus('loading')
    setError('')
    setItems([])
    try {
      const params = new URLSearchParams({ section, subjectId })
      if (canManage) params.set('all', '1')
      const response = await fetch(`/api/content/items?${params}`, { credentials: 'same-origin' })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not load course content.')
      setItems(result.items)
      setLoadStatus('ready')
    } catch (err) {
      setError(err.message)
      setLoadStatus('error')
    }
  }

  useEffect(() => {
    setSection(currentSection)
    setSubjectId(currentSubject)
  }, [currentSection, currentSubject])

  useEffect(() => {
    if (guestMode) {
      setItems([])
      setLoadStatus('ready')
      setError('')
      return
    }
    loadItems()
  }, [section, subjectId, canManage, guestMode])

  async function uploadMcq(event) {
    event.preventDefault()
    let payload
    try {
      payload = JSON.parse(mcqJson)
    } catch {
      setError('MCQ content must be valid JSON.')
      return
    }
    if (!window.confirm(`Publish "${mcqTitle}" now? Students will be notified.`)) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/content/items', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: mcqTitle, type: 'mcq', section, subjectId, payload }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not publish MCQ content.')
      setItems(current => [result.item, ...current])
      setMcqTitle('')
      setMessage('MCQ content published.')
      window.alert(`MCQ content published.\n\n${getNotificationDeliveryMessage(result.notificationDelivery)}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function uploadPdf(event) {
    event.preventDefault()
    if (!pdfFile) {
      setError('Choose a PDF file first.')
      return
    }
    if (pdfFile.size > 25 * 1024 * 1024) {
      setError('PDF files must be 25 MB or smaller.')
      return
    }
    if (!window.confirm(`Publish "${pdfTitle}" now? Students will be notified.`)) return
    setBusy(true)
    setError('')
    setMessage('Preparing PDF upload…')
    try {
      const startResponse = await fetch('/api/content/upload?action=start', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: pdfTitle, section, subjectId, fileName: pdfFile.name, fileSize: pdfFile.size }),
      })
      const upload = await readApiJson(startResponse)
      if (!startResponse.ok) throw new Error(upload.error || 'Could not start PDF upload.')
      const chunkCount = Math.ceil(pdfFile.size / upload.chunkSize)
      for (let index = 0; index < chunkCount; index += 1) {
        setMessage(`Uploading PDF · part ${index + 1} of ${chunkCount}`)
        const chunk = await pdfFile.slice(index * upload.chunkSize, (index + 1) * upload.chunkSize).arrayBuffer()
        const response = await fetch(`/api/content/upload?action=chunk&uploadId=${encodeURIComponent(upload.uploadId)}&index=${index}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: chunk,
        })
        const result = await readApiJson(response)
        if (!response.ok) throw new Error(result.error || `Could not upload PDF part ${index + 1}.`)
      }
      setMessage('Validating and publishing PDF…')
      const completeResponse = await fetch('/api/content/upload?action=complete', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadId: upload.uploadId }),
      })
      const result = await readApiJson(completeResponse)
      if (!completeResponse.ok) throw new Error(result.error || 'Could not publish PDF.')
      setItems(current => [result.item, ...current])
      setPdfFile(null)
      setPdfTitle('')
      if (pdfInputRef.current) pdfInputRef.current.value = ''
      setMessage('PDF published.')
      window.alert(`PDF published.\n\n${getNotificationDeliveryMessage(result.notificationDelivery)}`)
    } catch (err) {
      setMessage('')
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function startEditing(item) {
    setEditingId(item.id)
    setEditingTitle(item.title)
    setEditingPayload(item.type === 'mcq' ? JSON.stringify(item.payload, null, 2) : '')
    setEditingSection(item.section)
    setEditingSubjectId(item.subjectId)
    setError('')
  }

  async function saveContent(item) {
    setBusy(true)
    setError('')
    try {
      const body = {
        id: item.id,
        title: editingTitle,
        section: editingSection,
        subjectId: editingSubjectId,
      }
      if (item.type === 'mcq') {
        try {
          body.payload = JSON.parse(editingPayload)
        } catch {
          throw new Error('MCQ content must be valid JSON.')
        }
      }
      const response = await fetch('/api/content/items', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not update content.')
      setItems(current => current.map(existing => existing.id === item.id ? result.item : existing)
        .filter(existing => existing.section === section && existing.subjectId === subjectId))
      setEditingId('')
      setMessage('Content updated.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteContent(item) {
    if (!window.confirm(`Delete “${item.title}”? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/content/items', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not delete content.')
      setItems(current => current.filter(existing => existing.id !== item.id))
      setMessage('Content deleted.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <section className="content-course-panel">
    <div className="section-head content-course-heading">
      <div><span className="eyebrow">COURSE CONTENT</span><h2>Learning materials</h2></div>
      <button className="secondary" onClick={loadItems} disabled={loadStatus === 'loading'}>Refresh</button>
    </div>
    {guestMode && <div className="panel guest-preview-limit" role="note">
      <strong>Guest preview: Chapter 1 only</strong>
      <p>Sign in to access later chapters and the full application.</p>
    </div>}
    <div className="panel content-filter-row">
      <label>Section<select value={section} onChange={event => setSection(event.target.value)}>
        {contentSections.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
      <label>Subject<select value={subjectId} onChange={event => setSubjectId(event.target.value)}>
        {subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>
    </div>
    {canAuthor && <div className="content-author-tools">
      <h3>Upload course content</h3>
      <p className="admin-help">{canManage ? 'As admin, you can publish, edit, and delete course materials.' : 'Teacher uploads are published immediately and are available in the selected section and subject.'}</p>
      <form className="panel content-upload-form" onSubmit={uploadMcq}>
        <label>MCQ title<input value={mcqTitle} onChange={event => setMcqTitle(event.target.value)} maxLength={160} required placeholder="e.g. Gravitation practice" /></label>
        <label>MCQ JSON<textarea value={mcqJson} onChange={event => setMcqJson(event.target.value)} required /></label>
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Publishing…' : 'Publish MCQ JSON'}</button>
      </form>
      <form className="panel content-upload-form" onSubmit={uploadPdf}>
        <label>PDF title<input value={pdfTitle} onChange={event => setPdfTitle(event.target.value)} maxLength={160} required placeholder="e.g. Gravitation lesson notes" /></label>
        <label>PDF file<input ref={pdfInputRef} type="file" accept="application/pdf,.pdf" onChange={event => setPdfFile(event.target.files?.[0] || null)} required /></label>
        <p className="admin-help">PDFs upload in 1 MB parts. Maximum 25 MB and 100 pages. Scanned PDFs can be uploaded but are not OCR'd.</p>
        <button className="primary" type="submit" disabled={busy || !pdfFile}>{busy ? message || 'Uploading…' : 'Publish PDF'}</button>
      </form>
    </div>}
    {message && <p className="admin-message" role="status">{message}</p>}
    {error && <p className="admin-error" role="alert">{error}</p>}
    {loadStatus === 'loading' && <p className="admin-help">Loading course content…</p>}
    {loadStatus === 'error' && <p className="admin-error">Course content could not be loaded. Use Refresh to try again.</p>}
    {loadStatus === 'ready' && !items.length && <p className="admin-empty">No extra course materials have been published for this section and subject.</p>}
    {items.map(item => <article className="panel published-content-item" key={item.id}>
      {editingId === item.id
        ? <div className="content-edit-form">
          <label>Title<input value={editingTitle} onChange={event => setEditingTitle(event.target.value)} maxLength={160} /></label>
          <label>Section<select value={editingSection} onChange={event => setEditingSection(event.target.value)}>{contentSections.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
          <label>Subject<select value={editingSubjectId} onChange={event => setEditingSubjectId(event.target.value)}>{subjects.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
          {item.type === 'mcq' && <label>MCQ JSON<textarea value={editingPayload} onChange={event => setEditingPayload(event.target.value)} /></label>}
          <div className="content-item-actions">
            <button className="secondary" onClick={() => setEditingId('')} disabled={busy}>Cancel</button>
            <button className="primary" onClick={() => saveContent(item)} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
          </div>
        </div>
        : <>
          <div className="content-item-heading"><div><span className="eyebrow">{item.type === 'pdf' ? 'PDF RESOURCE' : 'MCQ PRACTICE'}</span><h3>{item.title}</h3><small>{item.authorName ? `Uploaded by ${item.authorName}` : ''}</small></div>
            {canManage && <div className="content-item-actions"><button className="secondary" onClick={() => startEditing(item)} disabled={busy}>Edit</button><button className="admin-danger" onClick={() => deleteContent(item)} disabled={busy}>Delete</button></div>}
          </div>
          {item.type === 'pdf' && <iframe className="course-pdf-frame" src={item.fileUrl} title={item.title} />}
          {item.type === 'mcq' && <PublishedMcq item={item} />}
        </>}
    </article>)}
  </section>
}

function PublishedMcq({ item }) {
  const [answers, setAnswers] = useState({})
  return <div className="published-mcq-list">
    {item.payload.questions.map((question, index) => {
      const selected = answers[index]
      return <section className="published-mcq-question" key={`${index}-${question.question}`}>
        <h4>{index + 1}. {question.question}</h4>
        <div className="published-mcq-options">
          {question.options.map((option, optionIndex) => (
            <button
              key={`${optionIndex}-${option}`}
              disabled={selected !== undefined}
              className={selected === undefined ? '' : optionIndex === question.correctIndex ? 'correct' : selected === optionIndex ? 'incorrect' : ''}
              onClick={() => setAnswers(current => ({ ...current, [index]: optionIndex }))}
            >{option}</button>
          ))}
        </div>
        {selected !== undefined && <p className={selected === question.correctIndex ? 'mcq-correct-answer' : 'mcq-incorrect-answer'}>
          {selected === question.correctIndex ? 'Correct.' : `Answer: ${question.options[question.correctIndex]}.`}
          {question.explanation ? ` ${question.explanation}` : ''}
        </p>}
      </section>
    })}
  </div>
}

function AdminAccountsPanel() {
  const [users, setUsers] = useState([])
  const [status, setStatus] = useState('loading')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('student')
  const [searchQuery, setSearchQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [setupLink, setSetupLink] = useState('')
  const [message, setMessage] = useState('')
  const matchingUsers = users.filter(user => {
    const query = searchQuery.trim().toLowerCase()
    return !query || user.name.toLowerCase().includes(query) || user.email.toLowerCase().includes(query)
  })

  async function loadUsers() {
    setStatus('loading')
    setError('')
    try {
      const response = await fetch('/api/admin/users', { credentials: 'same-origin' })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not load accounts.')
      setUsers(result.users)
      setStatus('ready')
    } catch (err) {
      setError(err.message)
      setStatus('error')
    }
  }

  useEffect(() => { loadUsers() }, [])

  async function createAccount(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    setSetupLink('')
    try {
      const response = await fetch('/api/admin/users', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, role }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not create account.')
      setUsers(current => [result.user, ...current])
      setSetupLink(`${window.location.origin}${result.setupPath}`)
      setMessage('Account created. Copy and share the one-time setup link now.')
      setName('')
      setEmail('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function resetAccount(user) {
    setBusy(true)
    setError('')
    setMessage('')
    setSetupLink('')
    try {
      const response = await fetch('/api/admin/users/reset', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not create a reset link.')
      setSetupLink(`${window.location.origin}${result.resetPath}`)
      setMessage(`One-time reset link created for ${user.name}. It expires in 30 minutes.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function changeAccountStatus(user, nextStatus) {
    if (nextStatus === 'suspended' &&
      !window.confirm(`Suspend ${user.name}'s account? They will be signed out and unable to sign in.`)) return

    setBusy(true)
    setError('')
    setMessage('')
    setSetupLink('')
    try {
      const response = await fetch('/api/admin/users', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, status: nextStatus }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not update account status.')
      setUsers(current => current.map(item => item.id === user.id ? result.user : item))
      setMessage(`${user.name}'s account is ${nextStatus}.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteAccount(user) {
    if (!window.confirm(`Permanently delete ${user.name} (${user.email})? This cannot be undone.`)) return

    setBusy(true)
    setError('')
    setMessage('')
    setSetupLink('')
    try {
      const response = await fetch('/api/admin/users', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not delete account.')
      setUsers(current => current.filter(item => item.id !== user.id))
      setMessage(`${user.name}'s account was deleted.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(setupLink)
      setMessage('Setup link copied.')
    } catch {
      setError('Clipboard access failed. Select and copy the link manually.')
    }
  }

  return <section className="admin-users-panel">
    <div className="admin-review-head"><div><span className="eyebrow">ACCOUNT MANAGEMENT</span><h2>All user accounts</h2><p>Search, create, suspend, reactivate, or delete student and teacher accounts.</p></div>
      <button className="secondary" onClick={loadUsers} disabled={status === 'loading'}>Refresh accounts</button></div>
    {status === 'ready' && users.length > 0 && <label className="admin-user-search">Search by name or email<input type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Enter a name or email" /></label>}
    <form className="panel content-upload-form" onSubmit={createAccount}>
      <label>Full name<input value={name} onChange={event => setName(event.target.value)} required maxLength={100} /></label>
      <label>Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} required maxLength={254} /></label>
      <label>Account role<select value={role} onChange={event => setRole(event.target.value)}><option value="student">Student</option><option value="teacher">Teacher</option></select></label>
      <button className="primary" type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
    </form>
    {message && <p className="admin-message" role="status">{message}</p>}
    {setupLink && <div className="panel reset-link-box"><label>One-time link<input readOnly value={setupLink} onFocus={event => event.target.select()} /></label><button className="secondary" onClick={copyLink}>Copy link</button></div>}
    {error && <p className="admin-error" role="alert">{error}</p>}
    {status === 'loading' && <p className="admin-help">Loading accounts…</p>}
    {status === 'error' && <p className="admin-error">Accounts could not be loaded. Use Refresh accounts to try again.</p>}
    {status === 'ready' && !users.length && <p className="admin-empty">No student or teacher accounts have been created.</p>}
    {status === 'ready' && users.length > 0 && !matchingUsers.length && <p className="admin-empty">No accounts match “{searchQuery}”.</p>}
    {matchingUsers.map(user => <article className="panel admin-user-row" key={user.id}>
      <div><strong>{user.name}</strong><span>{user.email}</span><small>{user.role} · {user.status}</small></div>
      <div className="admin-user-actions">
        <button className="secondary" onClick={() => resetAccount(user)} disabled={busy}>{user.status === 'pending' ? 'Create setup link' : 'Reset password'}</button>
        {user.status === 'active' && <button className="secondary" onClick={() => changeAccountStatus(user, 'suspended')} disabled={busy}>Suspend</button>}
        {user.status === 'suspended' && <button className="secondary" onClick={() => changeAccountStatus(user, 'active')} disabled={busy}>Reactivate</button>}
        <button className="secondary admin-delete-button" onClick={() => deleteAccount(user)} disabled={busy}>Delete</button>
      </div>
    </article>)}
  </section>
}

function AdminTestPage({ navigate }) {
  const [tests, setTests] = useState([])
  const [answers, setAnswers] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [questionCountPerBank, setQuestionCountPerBank] = useState(15)

  const generateTests = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/test', {
        credentials: 'same-origin',
        cache: 'no-store',
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not generate the test.')
      if (!Array.isArray(result.tests)) throw new Error('The server returned an invalid test.')
      setTests(result.tests)
      setQuestionCountPerBank(result.questionCountPerBank || 15)
      setAnswers({})
      setSubmitted(false)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { generateTests() }, [generateTests])

  const subjectScores = useMemo(() => {
    const scores = new Map()
    tests.forEach(test => {
      const score = scores.get(test.subject) || { subject: test.subject, correct: 0, total: 0 }
      test.questions.forEach(question => {
        score.total += 1
        if (answers[`${test.id}:${question.id}`] === question.correctIndex) score.correct += 1
      })
      scores.set(test.subject, score)
    })
    return [...scores.values()]
  }, [answers, tests])
  const totalScore = subjectScores.reduce((total, score) => total + score.correct, 0)
  const totalQuestions = subjectScores.reduce((total, score) => total + score.total, 0)
  const printResults = () => window.print()

  return <div className="content admin-content admin-test-content">
    <div className="admin-heading">
      <PageHeading
        eyebrow="SECURE ADMINISTRATION"
        title="Random subject test"
        text={`A fresh set of up to ${questionCountPerBank} questions is selected from every question-bank file.`}
      />
      <div className="admin-page-actions">
        <button className="secondary" onClick={() => navigate('admin')}>Admin dashboard</button>
      </div>
    </div>
    <div className="panel admin-test-controls">
      <span>Choose an answer for each question, then submit to see marks by subject.</span>
      <div>
        <button className="secondary" onClick={generateTests} disabled={loading}>
          {loading ? 'Generating…' : 'Generate new test'}
        </button>
        <button className="primary" onClick={() => setSubmitted(true)} disabled={loading || submitted || totalQuestions === 0}>
          Submit answers
        </button>
      </div>
    </div>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {loading && tests.length === 0 && <p className="admin-help">Loading question banks…</p>}
    {!loading && !error && tests.length === 0 && (
      <p className="admin-empty">No question-bank JSON files were found in the befor10th folder.</p>
    )}
    {submitted && <section className="panel admin-test-results" aria-live="polite">
      <div>
        <span className="eyebrow">TEST RESULTS</span>
        <h2>Total: {totalScore} / {totalQuestions} marks</h2>
      </div>
      <button className="secondary admin-test-print-button" onClick={printResults}>
        Print result / Save as PDF
      </button>
      <div className="admin-test-score-grid">
        {subjectScores.map(score => <article className="admin-test-score" key={score.subject}>
          <strong>{score.subject}</strong>
          <span>{score.correct} / {score.total} marks</span>
        </article>)}
      </div>
    </section>}
    {tests.map(test => <section className="panel admin-test-bank" key={test.id}>
      <header>
        <div><span className="eyebrow">{test.subject}</span><h2>{test.title}</h2></div>
        <span className="admin-test-bank-count">{test.questions.length} questions</span>
      </header>
      {test.questions.map((question, index) => {
        const answerKey = `${test.id}:${question.id}`
        const selectedAnswer = answers[answerKey]
        return <fieldset className="admin-test-question" key={question.id} disabled={submitted}>
          <legend><span>{index + 1}</span>{question.question}</legend>
          <div className="admin-test-options">
            {question.options.map((option, optionIndex) => {
              const isSelected = selectedAnswer === optionIndex
              const isCorrect = optionIndex === question.correctIndex
              const resultClass = submitted
                ? (isCorrect ? ' correct' : isSelected ? ' incorrect' : '')
                : ''
              return <label className={`admin-test-option${resultClass}`} key={`${question.id}-${optionIndex}`}>
                <input
                  type="radio"
                  name={answerKey}
                  checked={isSelected}
                  onChange={() => setAnswers(current => ({ ...current, [answerKey]: optionIndex }))}
                />
                <span>{option}</span>
              </label>
            })}
          </div>
          {submitted && question.explanation && <p className="admin-test-explanation">{question.explanation}</p>}
        </fieldset>
      })}
    </section>)}
    {submitted && createPortal(
      <article className="admin-test-print-report">
        <header className="admin-test-print-header">
          <h1>Test results and solutions</h1>
          <p>Total score: {totalScore} / {totalQuestions} marks</p>
        </header>
        <section className="admin-test-print-scores">
          <h2>Marks by subject</h2>
          {subjectScores.map(score => <p key={score.subject}>
            <strong>{score.subject}:</strong> {score.correct} / {score.total} marks
          </p>)}
        </section>
        {tests.map(test => <section className="admin-test-print-bank" key={test.id}>
          <h2>{test.subject} — {test.title}</h2>
          {test.questions.map((question, index) => {
            const selectedAnswer = answers[`${test.id}:${question.id}`]
            const correct = selectedAnswer === question.correctIndex
            const answered = Number.isInteger(selectedAnswer)
            return <article className="admin-test-print-question" key={question.id}>
              <h3>{index + 1}. {question.question}</h3>
              <p><strong>Your answer:</strong> {answered
                ? question.options[selectedAnswer]
                : 'Not answered'}</p>
              <p><strong>Correct answer:</strong> {question.options[question.correctIndex]}</p>
              <p><strong>Result:</strong> {correct
                ? 'Correct (1 mark)'
                : answered ? 'Incorrect (0 marks)' : 'Not answered (0 marks)'}</p>
              <p><strong>Solution:</strong> {question.explanation || 'No written explanation is available for this question.'}</p>
            </article>
          })}
        </section>)}
      </article>,
      document.body,
    )}
  </div>
}

function AdminPage({ onAdminSessionChange, adminSession, account, navigate }) {
  const [authStatus, setAuthStatus] = useState('checking')
  const [authError, setAuthError] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [chapterId, setChapterId] = useState(curriculum.chapters[0].id)
  const [drafts, setDrafts] = useState([])
  const [selectedDraftId, setSelectedDraftId] = useState('')
  const [draftPages, setDraftPages] = useState([])
  const [publishedPages, setPublishedPages] = useState([])
  const [publishedStatus, setPublishedStatus] = useState('idle')
  const [editingPageIndex, setEditingPageIndex] = useState(null)
  const [publishedText, setPublishedText] = useState('')
  const [file, setFile] = useState(null)
  const fileInputRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const selectedChapter = curriculum.chapters.find(chapter => chapter.id === chapterId)
  const selectedDraft = drafts.find(draft => draft.id === selectedDraftId)

  useEffect(() => {
    let active = true
    fetch('/api/admin/session', { credentials: 'same-origin' })
      .then(async response => {
        const result = await readApiJson(response)
        if (!response.ok) throw new Error(result.error || 'Could not check admin sign-in.')
        return result
      })
      .then(result => {
        if (!active) return
        setAuthStatus(result.authenticated ? 'signed-in' : 'signed-out')
        onAdminSessionChange(Boolean(result.authenticated))
      })
      .catch(err => {
        if (active) {
          setAuthStatus('error')
          setAuthError(err.message)
        }
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!selectedDraft) {
      setDraftPages([])
      return
    }
    setDraftPages(selectedDraft.pages.map(page => ({
      ...page,
      pageIndex: page.pageIndex ?? -1,
    })))
  }, [selectedDraft?.id])

  useEffect(() => {
    if (authStatus !== 'signed-in') return
    let active = true
    setDrafts([])
    setSelectedDraftId('')
    fetch(`/api/admin/drafts?chapterId=${encodeURIComponent(chapterId)}`, { credentials: 'same-origin' })
      .then(async response => {
        const result = await readApiJson(response)
        if (!response.ok) throw new Error(result.error || 'Could not load saved drafts.')
        return result.drafts
      })
      .then(items => {
        if (!active) return
        setDrafts(items)
        setSelectedDraftId(current => items.some(item => item.id === current) ? current : (items[0]?.id || ''))
      })
      .catch(err => { if (active) setError(err.message) })
    return () => { active = false }
  }, [authStatus, chapterId])

  useEffect(() => {
    if (authStatus !== 'signed-in') {
      setPublishedPages([])
      setPublishedStatus('idle')
      return
    }

    let active = true
    setPublishedStatus('loading')
    setEditingPageIndex(null)
    setError('')
    fetch(`/api/admin/content?chapterId=${encodeURIComponent(chapterId)}`, { credentials: 'same-origin' })
      .then(async response => {
        const result = await readApiJson(response)
        if (!response.ok) throw new Error(result.error || 'Could not load published pages.')
        return result.pages
      })
      .then(pages => {
        if (!active) return
        setPublishedPages(pages)
        setPublishedStatus('ready')
      })
      .catch(err => {
        if (!active) return
        setPublishedStatus('error')
        setError(err.message)
      })
    return () => { active = false }
  }, [authStatus, chapterId])

  async function requestJson(url, options = {}) {
    const response = await fetch(url, { credentials: 'same-origin', ...options })
    const result = await readApiJson(response)
    if (!response.ok) throw new Error(result.error || `Request failed (${response.status}).`)
    return result
  }

  async function signIn(event) {
    event.preventDefault()
    setBusy(true)
    setAuthError('')
    try {
      await requestJson('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      setPassword('')
      setAuthStatus('signed-in')
      onAdminSessionChange(true)
    } catch (err) {
      setAuthError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    setBusy(true)
    setError('')
    try {
      await requestJson('/api/admin/logout', { method: 'POST' })
      setAuthStatus('signed-out')
      onAdminSessionChange(false)
      setDrafts([])
      setSelectedDraftId('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function uploadPdf() {
    if (!file) {
      setError('Choose a PDF file first.')
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('PDF files must be 25 MB or smaller.')
      return
    }

    setBusy(true)
    setError('')
    setMessage('Preparing secure upload…')
    try {
      const upload = await requestJson('/api/admin/upload?action=start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapterId, fileName: file.name, fileSize: file.size }),
      })
      const chunks = Math.ceil(file.size / upload.chunkSize)
      for (let index = 0; index < chunks; index += 1) {
        setMessage(`Uploading PDF · part ${index + 1} of ${chunks}`)
        const chunk = await file.slice(index * upload.chunkSize, (index + 1) * upload.chunkSize).arrayBuffer()
        await requestJson(
          `/api/admin/upload?action=chunk&uploadId=${encodeURIComponent(upload.uploadId)}&index=${index}`,
          { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: chunk },
        )
      }
      setMessage('Extracting page text for review…')
      const result = await requestJson('/api/admin/upload?action=complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadId: upload.uploadId }),
      })
      setDrafts(items => [result.draft, ...items.filter(item => item.id !== result.draft.id)])
      setSelectedDraftId(result.draft.id)
      setFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      setMessage('PDF uploaded. Review the extracted text and page mapping before publishing.')
    } catch (err) {
      setMessage('')
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function publishDraft() {
    const mappedPages = draftPages.filter(page => Number(page.pageIndex) >= 0)
    const pageIndexes = mappedPages.map(page => Number(page.pageIndex))
    if (!mappedPages.length) {
      setError('Map at least one PDF page to a chapter page before publishing.')
      return
    }
    if (new Set(pageIndexes).size !== pageIndexes.length) {
      setError('A chapter page can only be mapped once in this draft.')
      return
    }
    if (!window.confirm(`Publish ${mappedPages.length} lesson page${mappedPages.length === 1 ? '' : 's'} now? Students will be notified.`)) return

    setBusy(true)
    setError('')
    try {
      const result = await requestJson('/api/admin/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draftId: selectedDraftId,
          pages: mappedPages.map(page => ({
            pdfPage: page.pdfPage,
            pageIndex: Number(page.pageIndex),
            text: page.text,
          })),
        }),
      })
      const remaining = drafts.filter(item => item.id !== selectedDraftId)
      setDrafts(remaining)
      setSelectedDraftId(remaining[0]?.id || '')
      await refreshPublishedPages()
      setMessage(`${result.published} page${result.published === 1 ? '' : 's'} published to Learn.`)
      window.alert(`${result.published} lesson page${result.published === 1 ? '' : 's'} published.\n\n${getNotificationDeliveryMessage(result.notificationDelivery)}`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function discardDraft() {
    setBusy(true)
    setError('')
    try {
      await requestJson(`/api/admin/drafts?draftId=${encodeURIComponent(selectedDraftId)}`, { method: 'DELETE' })
      const remaining = drafts.filter(item => item.id !== selectedDraftId)
      setDrafts(remaining)
      setSelectedDraftId(remaining[0]?.id || '')
      setMessage('Draft deleted.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function refreshPublishedPages() {
    setPublishedStatus('loading')
    setError('')
    try {
      const result = await requestJson(`/api/admin/content?chapterId=${encodeURIComponent(chapterId)}`)
      setPublishedPages(result.pages)
      setPublishedStatus('ready')
    } catch (err) {
      setPublishedStatus('error')
      setError(err.message)
    }
  }

  async function savePublishedPage(pageIndex) {
    if (!publishedText.trim()) {
      setError('Published page text cannot be empty.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await requestJson('/api/admin/content', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chapterId, pageIndex, text: publishedText }),
      })
      setPublishedPages(items => items.map(page => page.pageIndex === pageIndex
        ? { ...page, ...result.page }
        : page))
      setEditingPageIndex(null)
      setMessage(`Chapter page ${result.page.bookPage} updated.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function unpublishPage(page) {
    if (!window.confirm(`Remove published text for chapter page ${page.bookPage}? This cannot be undone.`)) return
    setBusy(true)
    setError('')
    try {
      await requestJson(
        `/api/admin/content?chapterId=${encodeURIComponent(chapterId)}&pageIndex=${page.pageIndex}`,
        { method: 'DELETE' },
      )
      setPublishedPages(items => items.filter(item => item.pageIndex !== page.pageIndex))
      setEditingPageIndex(null)
      setMessage(`Chapter page ${page.bookPage} unpublished.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (authStatus === 'checking') {
    return <div className="content"><PageHeading eyebrow="ADMINISTRATION" title="Admin panel" text="Checking secure sign-in…" /></div>
  }

  if (authStatus === 'error') {
    return <div className="content"><PageHeading eyebrow="ADMINISTRATION" title="Admin panel" text={authError} /><button className="secondary" onClick={() => window.location.reload()}>Retry connection</button></div>
  }

  if (authStatus === 'signed-out') {
    return <div className="content admin-content">
      <PageHeading eyebrow="SECURE ADMINISTRATION" title="Sign in to manage lessons" text="Admin credentials are stored on the server and never in the browser." />
      <form className="admin-login panel" onSubmit={signIn}>
        <label>Username<input autoComplete="username" value={username} onChange={event => setUsername(event.target.value)} required /></label>
        <PasswordField label="Password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} />
        {authError && <p className="admin-error" role="alert">{authError}</p>}
        <button className="primary" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  }

  return <div className="content admin-content">
    <div className="admin-heading">
      <PageHeading eyebrow="SECURE ADMINISTRATION" title="Manage Learn page text" text="Upload a text-based PDF export, review each extracted page, map it to a chapter page, and publish." />
      <div className="admin-page-actions">
        <button className="secondary" onClick={() => navigate('admin-test')}>Open random test</button>
        <button className="secondary" onClick={signOut} disabled={busy}>Sign out</button>
      </div>
    </div>
    <AdminAccountsPanel />
    <CourseContentPanel
      currentSection="home"
      currentSubject="science1"
      account={account || { name: 'Administrator', role: 'admin' }}
      adminSession={adminSession}
    />
    <div className="panel admin-upload">
      <label>Chapter
        <select value={chapterId} disabled={busy} onChange={event => { setChapterId(event.target.value); setMessage(''); setError('') }}>
          {curriculum.chapters.map(chapter => <option key={chapter.id} value={chapter.id}>{chapter.number}. {chapter.title}</option>)}
        </select>
      </label>
      <label>PDF export
        <input ref={fileInputRef} type="file" accept="application/pdf,.pdf" disabled={busy} onChange={event => { setFile(event.target.files?.[0] || null); setMessage(''); setError('') }} />
      </label>
      <p className="admin-help">PDFs upload in 1 MB parts to support Vercel’s request-size limit. Maximum 25 MB. Image-only scans need OCR before upload.</p>
      <button className="primary" onClick={uploadPdf} disabled={busy || !file}>{busy && message.startsWith('Uploading') ? message : 'Upload PDF for review'}</button>
    </div>

    {message && <p className="admin-message" role="status">{message}</p>}
    {error && <p className="admin-error" role="alert">{error}</p>}

    <section className="admin-published">
      <div className="admin-review-head">
        <div><span className="eyebrow">LIVE LEARN CONTENT</span><h2>Published pages</h2><p>Edit the text learners see or unpublish a page.</p></div>
        <button className="secondary" onClick={refreshPublishedPages} disabled={busy || publishedStatus === 'loading'}>Refresh pages</button>
      </div>
      {publishedStatus === 'loading' && <p className="admin-help">Loading published pages…</p>}
      {publishedStatus === 'error' && <p className="admin-error">Published pages could not be loaded. Use Refresh pages to try again.</p>}
      {publishedStatus === 'ready' && publishedPages.length === 0 && (
        <p className="admin-empty">No pages are published for this chapter yet. Upload a PDF above to create a draft.</p>
      )}
      {publishedPages.map(page => (
        <article className="panel admin-published-page" key={page.pageIndex}>
          <div className="admin-page-head">
            <div><strong>Chapter page {page.bookPage}</strong><small>PDF page {page.pdfPage}</small></div>
            <div className="admin-published-actions">
              {editingPageIndex === page.pageIndex ? <>
                <button className="secondary" onClick={() => { setEditingPageIndex(null); setPublishedText('') }} disabled={busy}>Cancel</button>
                <button className="primary" onClick={() => savePublishedPage(page.pageIndex)} disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
              </> : <>
                <button className="secondary" onClick={() => { setEditingPageIndex(page.pageIndex); setPublishedText(page.text) }} disabled={busy}>Edit text</button>
                <button className="admin-danger" onClick={() => unpublishPage(page)} disabled={busy}>Unpublish</button>
              </>}
            </div>
          </div>
          {editingPageIndex === page.pageIndex
            ? <textarea aria-label={`Edit published text for chapter page ${page.bookPage}`} value={publishedText} onChange={event => setPublishedText(event.target.value)} disabled={busy} />
            : <p className="admin-published-preview">{page.text}</p>}
        </article>
      ))}
    </section>

    {drafts.length > 0 && <div className="admin-draft-picker">
      <label>Saved draft
        <select value={selectedDraftId} disabled={busy} onChange={event => setSelectedDraftId(event.target.value)}>
          {drafts.map(draft => <option key={draft.id} value={draft.id}>{draft.fileName} · {draft.pages.length} pages</option>)}
        </select>
      </label>
    </div>}

    {selectedDraft && <section className="admin-review">
      <div className="admin-review-head">
        <div><span className="eyebrow">REVIEW BEFORE PUBLISHING</span><h2>{selectedDraft.fileName}</h2><p>{draftPages.length} extracted PDF pages · changes here are saved when published</p></div>
        <button className="secondary" onClick={discardDraft} disabled={busy}>Delete draft</button>
      </div>
      {draftPages.map((page, index) => (
        <article className="panel admin-page-review" key={page.pdfPage}>
          <div className="admin-page-head">
            <strong>PDF page {page.pdfPage}</strong>
            <label>Publish as
              <select value={page.pageIndex} disabled={busy} onChange={event => {
                const pageIndex = Number(event.target.value)
                setDraftPages(items => items.map((item, itemIndex) => itemIndex === index ? { ...item, pageIndex } : item))
              }}>
                <option value={-1}>Do not publish</option>
                {selectedChapter.pages.map((chapterPage, pageIndex) => (
                  <option key={chapterPage.pdfPage} value={pageIndex}>Chapter page {chapterPage.bookPage}</option>
                ))}
              </select>
            </label>
          </div>
          <textarea aria-label={`Extracted text from PDF page ${page.pdfPage}`} value={page.text} disabled={busy} onChange={event => {
            const text = event.target.value
            setDraftPages(items => items.map((item, itemIndex) => itemIndex === index ? { ...item, text } : item))
          }} placeholder="No selectable text was found on this PDF page." />
        </article>
      ))}
      <div className="admin-publish-actions">
        <span>Only mapped, non-empty pages are published. Existing text for selected chapter pages will be replaced.</span>
        <button className="primary" onClick={publishDraft} disabled={busy}>Publish reviewed pages</button>
      </div>
    </section>}
  </div>
}

function PeriodicVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-periodic')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'Everything around us is matter', kind: 'matter', body: 'Your desk, water, air and even you are made of matter. Matter has mass and takes up space.', why: 'Scientists study matter to understand what objects and substances are made from.', example: 'Air is matter even though we cannot see it: it takes up space inside a balloon.', rule: 'Matter = has mass + occupies space', question: 'Which one is matter?', choices: ['Air inside a balloon', 'A shadow', 'A beam of light'], correct: 0 },
    { title: 'Solids, liquids and gases', kind: 'states', body: 'Matter can be a solid, liquid or gas. The tiny particles are packed and move differently in each state.', why: 'This helps explain why ice keeps its shape but water flows and air spreads out.', example: 'Pour water from a glass into a bowl. Its shape changes, but the amount of water stays the same.', rule: 'Solid: fixed shape · Liquid: fixed volume · Gas: fills its space', question: 'Which state spreads to fill its container?', choices: ['Solid', 'Liquid', 'Gas'], correct: 2 },
    { title: 'What is an element?', kind: 'element', body: 'An element is a pure substance made from only one type of atom. Gold, iron and oxygen are elements.', why: 'Elements are the basic ingredients from which all substances are built.', example: 'A piece of copper contains copper atoms; its symbol is Cu.', rule: 'One type of atom = one element', question: 'Which is an element?', choices: ['Iron (Fe)', 'Salt water', 'Air mixture'], correct: 0 },
    { title: 'Atoms: tiny building blocks', kind: 'atom', body: 'Atoms are incredibly tiny building blocks. The centre is the nucleus, with electrons arranged in shells around it.', why: 'The number of protons identifies the element; electron arrangement helps explain its behaviour.', example: 'A carbon atom has 6 protons. Its atomic number is 6.', rule: 'Atomic number = number of protons', question: 'What tells us which element an atom is?', choices: ['Number of protons', 'Colour of atom', 'Number of cups nearby'], correct: 0 },
    { title: 'Molecules: atoms joined together', kind: 'molecule', body: 'A molecule forms when two or more atoms join chemically. The small number tells how many atoms are present.', why: 'Many familiar substances, such as oxygen and water, exist as molecules.', example: 'O₂ has two oxygen atoms joined together.', rule: 'O₂ = 2 oxygen atoms · H₂O = 2 hydrogen + 1 oxygen', question: 'How many oxygen atoms are in O₂?', choices: ['One', 'Two', 'Three'], correct: 1 },
    { title: 'Element molecule or compound?', kind: 'compare', body: 'A molecule of an element contains the same kind of atom. A molecule of a compound contains different kinds of atoms.', why: 'The atom types tell us whether the substance is an element or a compound.', example: 'O₂ is an element molecule; H₂O is a compound molecule.', rule: 'Same atom types → element · Different atom types → compound', question: 'H₂O is a…', choices: ['Molecule of an element', 'Molecule of a compound', 'Single atom'], correct: 1 },
    { title: 'Why arrange the elements?', kind: 'classify', body: 'As scientists discovered more elements, they needed a sensible way to sort them and find patterns.', why: 'A good arrangement helps us compare elements and predict how they may behave.', example: 'Like sorting a classroom by teams, scientists grouped elements with similar properties.', rule: 'Classification means sorting by shared patterns', question: 'Why classify elements?', choices: ['To find patterns and compare them', 'To change one element into another', 'To make elements disappear'], correct: 0 },
    { title: 'Döbereiner’s triads: groups of three', kind: 'triad', body: 'Döbereiner grouped some similar elements in threes. The middle atomic mass was close to the average of the other two.', why: 'It was an early clue that element properties followed patterns.', example: 'Lithium 7, sodium 23, potassium 39: (7 + 39) ÷ 2 = 23.', rule: 'Middle mass ≈ (first mass + third mass) ÷ 2', question: 'What does “triad” mean?', choices: ['A group of three', 'A group of eight', 'A group of eighteen'], correct: 0 },
    { title: 'Newlands’ Law of Octaves', kind: 'octave', body: 'Newlands arranged elements by increasing atomic mass and noticed that every eighth element often had similar properties.', why: 'His pattern was another important step toward arranging elements.', example: 'He compared repeating element properties to musical notes that repeat in an octave.', rule: 'Every 8th element ≈ similar properties (in the pattern he observed)', question: 'How many steps make an octave pattern?', choices: ['Three', 'Seven', 'Eight'], correct: 2 },
    { title: 'Mendeleev leaves spaces', kind: 'mendeleev', body: 'Mendeleev arranged elements mainly by increasing atomic mass and kept elements with similar properties together.', why: 'He left gaps when the pattern suggested an element had not yet been discovered.', example: 'Some later discoveries fitted the spaces and matched his predictions.', rule: 'Mendeleev: atomic mass + repeating properties + gaps', question: 'Why did Mendeleev leave gaps?', choices: ['He predicted undiscovered elements', 'He forgot the elements', 'He wanted fewer groups'], correct: 0 },
    { title: 'The modern periodic table', kind: 'modern', body: 'The modern table arranges elements by increasing atomic number. Its rows are periods and its columns are groups.', why: 'Atomic number gives a reliable order and explains why element patterns repeat.', example: 'The table has 7 periods and 18 groups.', rule: 'Rows = periods · Columns = groups · Order = atomic number', question: 'What orders the modern table?', choices: ['Atomic number', 'Colour', 'Discovery date'], correct: 0 },
    { title: 'Electron shells show the pattern', kind: 'shells', body: 'Electrons sit in shells around the nucleus. For the first 20 elements, school diagrams commonly fill shells as 2, then 8, then 8, then 2.', why: 'The outside-shell electrons help explain why elements in a group behave similarly.', example: 'Magnesium has 12 electrons: 2,8,2. It is in group 2 and period 3.', rule: 'For the first 20: shell pattern 2, 8, 8, 2', question: 'How many electrons are in the outer shell of magnesium (2,8,2)?', choices: ['2', '8', '12'], correct: 0 },
    { title: 'Groups and periods tell a story', kind: 'groups', body: 'For the main-group elements studied here, elements in the same group have similar outer-electron patterns. Elements in the same period have the same number of occupied shells.', why: 'The table position helps predict electron arrangement and properties.', example: 'Sodium 2,8,1 and potassium 2,8,8,1 are in group 1; each has one outer electron.', rule: 'Period ≈ occupied shells · Main-group column relates to outer electrons', question: 'Elements in one period have the same number of…', choices: ['Occupied electron shells', 'Protons', 'Neutrons'], correct: 0 },
    { title: 'Atomic size changes in a pattern', kind: 'radius', body: 'Across a period, atomic radius generally gets smaller. Down a group, it generally gets larger.', why: 'The pattern helps compare atoms and understand why elements react differently.', example: 'Down group 1, each next element has an extra occupied shell, so its atom is larger.', rule: 'Across → generally smaller · Down a group → generally larger', question: 'What usually happens to atomic size down a group?', choices: ['It increases', 'It decreases', 'It never changes'], correct: 0 },
    { title: 'Metals and non-metals on the table', kind: 'metal', body: 'Metals are mostly on the left, non-metals mostly on the right, and metalloids lie near the zigzag boundary.', why: 'Position gives clues about conductivity and whether atoms tend to lose or gain electrons.', example: 'Sodium is a metal, chlorine is a non-metal, and silicon is a metalloid.', rule: 'Left: mostly metals · Right: mostly non-metals · Boundary: metalloids', question: 'Where are most non-metals?', choices: ['Right side', 'Left side', 'Only in the middle'], correct: 0 },
    { title: 'Metallic character changes too', kind: 'character', body: 'Metallic character generally decreases from left to right across a period and increases down a group.', why: 'This trend helps predict whether atoms tend to lose electrons and behave like metals.', example: 'Sodium on the left is more metallic than chlorine on the right in period 3.', rule: 'Across → metallic character decreases · Down → generally increases', question: 'Across a period from left to right, metallic character generally…', choices: ['Decreases', 'Increases', 'Stays exactly the same'], correct: 0 },
  ]
  const current = pages[page]
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${current.title}. ${current.body} Why? ${current.why} Example: ${current.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.82
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = (choiceIndex) => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === current.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-periodic', JSON.stringify(next))
    }
  }
  const movePage = (next) => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book periodic-book">
      <div className="visual-top"><span>CHAPTER 02 · PAGE {page + 1} · {current.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{current.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><PeriodicDiagram kind={current.kind} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Let us discover!</span>
          <p>{current.body}</p>
          <div className="picture-why"><b>Why should I care?</b><p>{current.why}</p></div>
          <div className="picture-example"><b>Everyday / worked example</b><p>{current.example}</p></div>
          <div className="picture-formula"><b>Remember</b><code>{current.rule}</code></div>
        </aside>
      </div>
      <PeriodicConceptSimulation kind={current.kind} />
      <section className="periodic-quiz">
        <div className="mini-mascot">🧪</div>
        <div className="mini-question">
          <span>QUICK CHECK · CONCEPT {page + 1}</span><b>{current.question}</b>
          <div className="mini-options">{current.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === current.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === current.correct ? 'mini-right' : 'mini-wrong'}>{answer === current.correct ? 'Correct! You earned a star.' : `Not quite. The answer is: ${current.choices[current.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous concept</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open concept ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next concept →</button>
      </div>
    </div>
  )
}

function PeriodicDiagram({ kind }) {
  const atomDots = [
    [300,93],[320,93],[285,110],[335,110],[300,127],[320,127],
    [264,74],[336,74],[264,146],[336,146],
  ]
  return (
    <svg viewBox="0 0 620 360" role="img" aria-label={`Hand-drawn ${kind} science diagram`}>
      {kind === 'matter' && <>
        <rect x="76" y="95" width="180" height="135" rx="22" fill="#eaf3ff" stroke="#7193ba" strokeWidth="4"/>
        <circle cx="145" cy="145" r="20" fill="#7ea5cb"/><circle cx="193" cy="184" r="20" fill="#7ea5cb"/>
        <text x="166" y="270" textAnchor="middle" className="svg-formula">air in balloon</text>
        <path d="M330 165h80" stroke="#695ac8" strokeWidth="5" markerEnd="url(#periodic-arrow)"/>
        <rect x="420" y="91" width="128" height="140" rx="18" fill="#f3edff" stroke="#8b78c0" strokeWidth="4"/>
        <text x="484" y="150" textAnchor="middle" className="svg-formula">Matter</text><text x="484" y="183" textAnchor="middle" className="svg-small">mass + space</text>
      </>}
      {kind === 'states' && <>
        {['SOLID','LIQUID','GAS'].map((name,k)=><g key={name}><rect x={38+k*190} y="72" width="160" height="190" rx="15" fill={['#eef5ff','#eef9f1','#fff5e8'][k]} stroke={['#7397bd','#70a580','#d6a25f'][k]} strokeWidth="3"/><text x={118+k*190} y="95" textAnchor="middle" className="svg-small">{name}</text>{Array.from({length:9},(_,i)=><circle key={i} cx={66+k*190+(i%3)*49+(k===2?(i%2)*8:0)} cy={126+Math.floor(i/3)*38+(k===1?(i%2)*6:0)} r="9" fill={['#7397bd','#70a580','#d6a25f'][k]}/>)}</g>)}
      </>}
      {kind === 'element' && <>
        <circle cx="310" cy="170" r="102" fill="#fbfcff" stroke="#8e99b0" strokeWidth="4"/>
        {atomDots.map(([cx,cy],i)=><circle key={i} cx={cx} cy={cy} r="12" fill={i<6?'#ebbd5a':'#7798c3'}/>)}
        <text x="310" y="308" textAnchor="middle" className="svg-formula">One kind of atom = element</text>
        <text x="225" y="74" className="svg-small">nucleus</text>
      </>}
      {kind === 'atom' && <>
        <circle cx="310" cy="175" r="100" fill="none" stroke="#b6bfd0" strokeWidth="3" strokeDasharray="7 6"/><circle cx="310" cy="175" r="57" fill="none" stroke="#b6bfd0" strokeWidth="3" strokeDasharray="7 6"/>
        <circle cx="310" cy="175" r="30" fill="#f0c767" stroke="#a9883f" strokeWidth="3"/>
        <circle cx="300" cy="168" r="7" fill="#df6760"/><circle cx="318" cy="182" r="7" fill="#6278bd"/>
        <circle cx="310" cy="75" r="10" fill="#6c7bc5"/><circle cx="366" cy="175" r="10" fill="#6c7bc5"/>
        <text x="310" y="315" textAnchor="middle" className="svg-formula">Nucleus in centre · electrons in shells</text>
      </>}
      {kind === 'molecule' && <>
        <path d="M160 180H460" stroke="#56647a" strokeWidth="11"/>
        {[160,235,310,385,460].map((cx,i)=><circle key={cx} cx={cx} cy="180" r="36" fill={i%2?'#df7b70':'#78a5d0'} stroke="#64758c" strokeWidth="3"/>)}
        <text x="310" y="265" textAnchor="middle" className="svg-formula">Atoms connected by chemical bonds</text>
      </>}
      {kind === 'compare' && <>
        <rect x="42" y="80" width="240" height="180" rx="18" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/><rect x="338" y="80" width="240" height="180" rx="18" fill="#fff2ed" stroke="#d89a88" strokeWidth="3"/>
        <circle cx="115" cy="155" r="30" fill="#78a5d0"/><circle cx="205" cy="155" r="30" fill="#78a5d0"/><path d="M145 155h30" stroke="#52617b" strokeWidth="7"/>
        <circle cx="395" cy="155" r="30" fill="#df7b70"/><circle cx="458" cy="155" r="30" fill="#78a5d0"/><circle cx="521" cy="155" r="30" fill="#78a5d0"/>
        <text x="162" y="225" textAnchor="middle" className="svg-small">O₂: one element</text><text x="458" y="225" textAnchor="middle" className="svg-small">H₂O: compound</text>
      </>}
      {kind === 'classify' && <>
        <text x="310" y="65" textAnchor="middle" className="svg-note">Too many separate cards?</text>
        {['Metals','Metalloids','Non-metals'].map((x,i)=><g key={x}><rect x={50+i*180} y="118" width="150" height="105" rx="15" fill={['#f5e8bf','#e1f1ea','#e7edfb'][i]} stroke={['#b89449','#72a68c','#8197bf'][i]} strokeWidth="3"/><text x={125+i*180} y="174" textAnchor="middle" className="svg-formula">{x}</text></g>)}
        <path d="M125 95v20M305 95v20M485 95v20" stroke="#6758c9" strokeWidth="4" markerEnd="url(#periodic-arrow)"/>
        <text x="310" y="280" textAnchor="middle" className="svg-small">Sort to find patterns and compare properties</text>
      </>}
      {kind === 'triad' && <>
        {['Li','Na','K'].map((x,i)=><g key={x}><rect x={70+i*175} y="88" width="125" height="85" rx="15" fill={i===1?'#fff0bd':'#eaf4ff'} stroke="#7b8ba3" strokeWidth="3"/><text x={132+i*175} y="126" textAnchor="middle" className="svg-formula">{x}</text><text x={132+i*175} y="154" textAnchor="middle" className="svg-small">{[7,23,39][i]}</text></g>)}
        <text x="310" y="230" textAnchor="middle" className="svg-formula">(7 + 39) ÷ 2 = 23</text><path d="M160 195h300" stroke="#6758c9" strokeWidth="3" strokeDasharray="8 5"/>
      </>}
      {kind === 'octave' && <>
        {Array.from({length:8},(_,i)=><g key={i}><circle cx={72+i*68} cy={145-(i%2)*38} r="24" fill={i===0||i===7?'#efcb67':'#c3d1e6'} stroke="#7b87a0" strokeWidth="2"/><text x={72+i*68} y={150-(i%2)*38} textAnchor="middle" className="svg-small">{i+1}</text></g>)}
        <path d="M72 200 Q300 270 548 200" fill="none" stroke="#695ac8" strokeWidth="4"/><text x="310" y="295" textAnchor="middle" className="svg-formula">Music: 7 notes → 8th starts next octave</text>
      </>}
      {kind === 'mendeleev' && <>
        <text x="310" y="52" textAnchor="middle" className="svg-note">Mendeleev’s element cards</text>
        {Array.from({length:12},(_,i)=><g key={i}><rect x={90+(i%4)*112} y={78+Math.floor(i/4)*56} width="82" height="42" rx="7" fill={i===6?'#fff0bd':'#f1f4fa'} stroke="#8b98ad" strokeWidth="2"/><text x={131+(i%4)*112} y={104+Math.floor(i/4)*56} textAnchor="middle" className="svg-small">{i===6?'? gap':`mass ${i+1}`}</text></g>)}
        <path d="M427 190q35 35 75 6" fill="none" stroke="#695ac8" strokeWidth="4" markerEnd="url(#periodic-arrow)"/><text x="310" y="282" textAnchor="middle" className="svg-formula">Leave a space when the pattern needs one</text>
      </>}
      {kind === 'modern' && <>
        {Array.from({length:28},(_,i)=><rect key={i} x={88+(i%7)*64} y={63+Math.floor(i/7)*48} width="52" height="37" rx="5" fill="#e8eef8" stroke="#8794aa" strokeWidth="2"/>)}
        <text x="310" y="280" textAnchor="middle" className="svg-formula">Atomic number increases →</text><text x="310" y="310" textAnchor="middle" className="svg-small">rows = periods · columns = groups</text>
      </>}
      {kind === 'shells' && <>
        {[1,2,3,4].map(r=><circle key={r} cx="310" cy="160" r={28+r*32} fill="none" stroke="#b8c2d4" strokeDasharray="6 5" strokeWidth="2"/>)}
        <circle cx="310" cy="160" r="24" fill="#f1c96b"/>
        {[0,1,2,3,4,5,6,7,8,9,10,11].map((i)=><circle key={i} cx={310+(28+((i%3)+1)*32)*Math.cos(i*2.2)} cy={160+(28+((i%3)+1)*32)*Math.sin(i*2.2)} r="7" fill="#6879c2"/>)}
        <text x="310" y="330" textAnchor="middle" className="svg-formula">2 · 8 · 8 · 2 (first 20 elements)</text>
      </>}
      {kind === 'groups' && <>
        <rect x="150" y="55" width="320" height="225" rx="12" fill="#f6f8fc" stroke="#8d99af" strokeWidth="3"/>
        <path d="M150 130h320M150 205h320M256 55v225M362 55v225" stroke="#b9c3d3" strokeWidth="2"/>
        <text x="200" y="100" textAnchor="middle" className="svg-formula">Na</text><text x="200" y="177" textAnchor="middle" className="svg-formula">K</text><text x="200" y="252" textAnchor="middle" className="svg-formula">Rb</text>
        <path d="M200 110v42M200 187v42" stroke="#695ac8" strokeWidth="4" markerEnd="url(#periodic-arrow)"/>
        <text x="310" y="320" textAnchor="middle" className="svg-small">Same column: similar outer-electron pattern</text>
      </>}
      {kind === 'radius' && <>
        {['Li','Be','B','C','N','O','F','Ne'].map((x,i)=><g key={x}><circle cx={68+i*69} cy="145" r={37-i*3} fill="#89b8df" stroke="#526c8c" strokeWidth="2"/><text x={68+i*69} y="151" textAnchor="middle" className="svg-small">{x}</text></g>)}
        <path d="M75 220H545" stroke="#695ac8" strokeWidth="4" markerEnd="url(#periodic-arrow)"/><text x="310" y="270" textAnchor="middle" className="svg-formula">Atomic radius generally decreases across</text>
      </>}
      {(kind === 'metal' || kind === 'character') && <>
        <rect x="80" y="68" width="460" height="190" rx="12" fill="#fbfcff" stroke="#aab4c6" strokeWidth="3"/>
        {Array.from({length:21},(_,i)=><rect key={i} x={100+(i%7)*62} y={88+Math.floor(i/7)*48} width="48" height="35" rx="4" fill={i%7<3?'#e7c56e':i%7===3?'#91bda5':'#92a9d0'} stroke="#8793a7"/>)}
        <path d="M125 275H510" stroke="#695ac8" strokeWidth="4" markerEnd="url(#periodic-arrow)"/>
        <text x="310" y="316" textAnchor="middle" className="svg-formula">{kind==='metal'?'metals → metalloids → non-metals':'metallic character decreases →'}</text>
      </>}
      <defs><marker id="periodic-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#695ac8"/></marker></defs>
    </svg>
  )
}

function elementShells(atomicNumber) {
  let remaining = atomicNumber
  const shellCapacity = [2, 8, 8, 2]
  return shellCapacity.map(capacity => {
    const electrons = Math.min(remaining, capacity)
    remaining -= electrons
    return electrons
  }).filter((count, index, shells) => count > 0 || index === shells.findLastIndex(value => value > 0))
}

function PeriodicConceptSimulation({ kind }) {
  const [values, setValues] = useState({
    state: 1, category: 0, atomicNumber: 12, atoms: 2, molecule: 0,
    count: 30, firstMass: 7, lastMass: 39, middleMass: 23, octave: 8,
    massOrder: 8, across: 4, down: 3,
  })
  const set = (key, value) => setValues(old => ({ ...old, [key]: Number(value) }))
  const reset = () => setValues({
    state: 1, category: 0, atomicNumber: 12, atoms: 2, molecule: 0,
    count: 30, firstMass: 7, lastMass: 39, middleMass: 23, octave: 8,
    massOrder: 8, across: 4, down: 3,
  })
  const shells = elementShells(values.atomicNumber)
  const valence = shells[shells.length - 1] || 0
  const period = shells.length
  const group = values.atomicNumber === 2 ? 18 : valence <= 2 ? valence : valence + 10
  const triadAverage = (values.firstMass + values.lastMass) / 2
  const atomicRadius = Math.round((100 - (values.across - 1) * 7) + (values.down - 1) * 12)
  const settings = {
    matter: ['Matter sorting lab', 'Try checking whether it has mass and takes up space.'],
    states: ['Particle-state lab', 'Watch how particle spacing and movement change with state.'],
    element: ['Element family lab', 'Compare common properties of metals, non-metals and metalloids.'],
    atom: ['Build an atom', 'Change the proton number. That number identifies the element.'],
    molecule: ['Join atoms lab', 'Change how many atoms are joined in the molecule.'],
    compare: ['Element or compound?', 'Same kind of atom means element molecule; different kinds mean compound.'],
    classify: ['Why classify elements?', 'More discovered elements made organization and pattern-finding useful.'],
    triad: ['Döbereiner triad calculator', 'Check whether the middle mass is near the average of the two outer masses.'],
    octave: ['Newlands octave pattern', 'Move along the sequence and notice the eighth-position repetition idea.'],
    mendeleev: ['Mendeleev table builder', 'Arrange by mass and leave a gap where the pattern predicts an element.'],
    modern: ['Modern periodic table explorer', 'Atomic number determines the order; shells help locate period and group.'],
    shells: ['Electron-shell builder', 'For the first 20 elements, fill shells 2, 8, 8, then 2.'],
    groups: ['Groups and periods explorer', 'Compare shell patterns: shared outer electrons relate to groups; shell count relates to periods.'],
    radius: ['Atomic-radius trend lab', 'Across a period atoms generally get smaller; down a group they get larger.'],
    metal: ['Metal, non-metal or metalloid?', 'The periodic table has a broad left-to-right pattern with metalloids near the boundary.'],
    character: ['Metallic-character trend lab', 'Metallic character generally decreases across a period and increases down a group.'],
  }
  const [title, hint] = settings[kind] || settings.modern

  return (
    <section className="concept-simulation periodic-simulation">
      <div className="simulation-head"><div><span>TRY THIS CONCEPT</span><h3>{title}</h3></div><span className="simulation-badge">CHAPTER 2</span></div>
      <div className="simulation-stage periodic-sim-stage">
        <PeriodicSimulationDiagram kind={kind} values={values} shells={shells} average={triadAverage} radius={atomicRadius} group={group} period={period} />
      </div>
      <div className="simulation-controls">
        {kind === 'states' && <PeriodicRange label="Matter state" value={values.state} min={0} max={2} onChange={v => set('state', v)} display={['Solid', 'Liquid', 'Gas'][values.state]} />}
        {kind === 'element' && <PeriodicRange label="Element family" value={values.category} min={0} max={2} onChange={v => set('category', v)} display={['Metal', 'Metalloid', 'Non-metal'][values.category]} />}
        {['atom', 'modern', 'shells', 'groups'].includes(kind) && <PeriodicRange label="Atomic number" value={values.atomicNumber} min={1} max={20} onChange={v => set('atomicNumber', v)} display={`${values.atomicNumber} · shells ${shells.join(',')}`} />}
        {kind === 'molecule' && <PeriodicRange label="Number of joined atoms" value={values.atoms} min={2} max={6} onChange={v => set('atoms', v)} display={`${values.atoms} atoms`} />}
        {kind === 'compare' && <PeriodicRange label="Molecule type" value={values.molecule} min={0} max={1} onChange={v => set('molecule', v)} display={values.molecule === 0 ? 'Element molecule: O₂' : 'Compound molecule: H₂O'} />}
        {kind === 'classify' && <PeriodicRange label="Known elements to organize" value={values.count} min={10} max={118} step={1} onChange={v => set('count', v)} display={`${values.count} elements`} />}
        {kind === 'triad' && <>
          <PeriodicRange label="First mass (Li)" value={values.firstMass} min={5} max={50} onChange={v => set('firstMass', v)} display={`${values.firstMass}`} />
          <PeriodicRange label="Third mass (K)" value={values.lastMass} min={10} max={100} onChange={v => set('lastMass', v)} display={`${values.lastMass}`} />
          <PeriodicRange label="Middle mass (Na)" value={values.middleMass} min={5} max={100} onChange={v => set('middleMass', v)} display={`${values.middleMass}`} />
          <p>Outer-mass average: {triadAverage.toFixed(1)}. {Math.abs(triadAverage - values.middleMass) < 2 ? 'This fits the triad pattern closely.' : 'This does not fit the triad pattern closely.'}</p>
        </>}
        {kind === 'octave' && <PeriodicRange label="Position in sequence" value={values.octave} min={1} max={16} onChange={v => set('octave', v)} display={`Position ${values.octave}`} />}
        {kind === 'mendeleev' && <PeriodicRange label="Element mass order" value={values.massOrder} min={1} max={12} onChange={v => set('massOrder', v)} display={`Card ${values.massOrder}`} />}
        {kind === 'radius' && <>
          <PeriodicRange label="Position across a period" value={values.across} min={1} max={8} onChange={v => set('across', v)} display={`Column ${values.across}`} />
          <PeriodicRange label="Period number" value={values.down} min={1} max={7} onChange={v => set('down', v)} display={`Period ${values.down}`} />
          <p>Relative radius indicator: {atomicRadius} (illustrative trend, not measured atomic units).</p>
        </>}
        {kind === 'metal' && <PeriodicRange label="Position across a period" value={values.across} min={1} max={8} onChange={v => set('across', v)} display={values.across <= 3 ? 'Mostly metal side' : values.across <= 5 ? 'Metalloid boundary' : 'Mostly non-metal side'} />}
        {kind === 'character' && <>
          <PeriodicRange label="Position across a period" value={values.across} min={1} max={7} onChange={v => set('across', v)} display={`Column ${values.across}`} />
          <PeriodicRange label="Position down a group" value={values.down} min={1} max={3} onChange={v => set('down', v)} display={`Period row ${values.down}`} />
        </>}
        {kind === 'modern' && <p>Approximate first-20-element placement: Group {group}, Period {period}.</p>}
        {kind === 'shells' && <p>Electron arrangement: {shells.join(', ')}. Valence electrons: {valence}.</p>}
        {kind === 'groups' && <p>Approximate placement: Group {group}, Period {period}. Shells: {shells.join(', ')}.</p>}
        <p>{hint}</p>
        <button className="simulation-reset" onClick={reset}>Reset simulation</button>
      </div>
    </section>
  )
}

function PeriodicRange({ label, value, min, max, step = 1, onChange, display }) {
  return <label><span><b>{label}</b><em>{display}</em></span><input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} /></label>
}

function PeriodicSimulationDiagram({ kind, values, shells, average, radius, group, period }) {
  const shellDots = shells.flatMap((count, shell) => Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count
    return { cx: 310 + (34 + shell * 30) * Math.cos(angle), cy: 110 + (34 + shell * 30) * Math.sin(angle), shell }
  }))
  return (
    <svg viewBox="0 0 620 220" role="img" aria-label="Interactive periodic classification concept">
      {kind === 'states' && <>
        <rect x="120" y="42" width="380" height="138" rx="18" fill="#fff" stroke="#9ba5ba" strokeWidth="3" />
        {Array.from({ length: 12 }, (_, i) => {
          const positions = values.state === 0
            ? [220 + (i % 4) * 38, 78 + Math.floor(i / 4) * 30]
            : values.state === 1
              ? [190 + (i % 5) * 43, 125 + Math.floor(i / 5) * 18]
              : [165 + ((i * 73) % 290), 65 + ((i * 41) % 100)]
          return <circle key={i} cx={positions[0]} cy={positions[1]} r="9" fill={values.state === 0 ? '#6d91b4' : values.state === 1 ? '#67a47c' : '#d49a55'} />
        })}
        <text x="310" y="207" textAnchor="middle" className="svg-formula">{['Solid: packed and orderly', 'Liquid: close, can slide', 'Gas: spread out'][values.state]}</text>
      </>}
      {kind === 'element' && <>
        <circle cx="310" cy="105" r="66" fill={['#e3bd65','#81b6a2','#8aa0cc'][values.category]} stroke="#5d6980" strokeWidth="4" />
        <text x="310" y="101" textAnchor="middle" className="svg-formula">{['METAL','METALLOID','NON-METAL'][values.category]}</text>
        <text x="310" y="127" textAnchor="middle" className="svg-small">{['usually conducts','some mixed properties','often poor conductor'][values.category]}</text>
      </>}
      {['atom','shells'].includes(kind) && <>
        {[1,2,3,4].map(r => <circle key={r} cx="310" cy="110" r={34 + (r-1)*30} fill="none" stroke="#b3bdd0" strokeDasharray="5 5" />)}
        <circle cx="310" cy="110" r="25" fill="#f3c765" stroke="#a88637" strokeWidth="3" />
        <text x="310" y="115" textAnchor="middle" className="svg-small">{values.atomicNumber} p⁺</text>
        {shellDots.map((dot, i) => <circle key={i} cx={dot.cx} cy={dot.cy} r="7" fill="#6b76c7" stroke="#fff" strokeWidth="2" />)}
        <text x="310" y="210" textAnchor="middle" className="svg-small">Z = {values.atomicNumber} · shells {shells.join(', ')} · group {group} · period {period}</text>
      </>}
      {kind === 'modern' && <>
        <text x="310" y="25" textAnchor="middle" className="svg-small">ATOMIC NUMBER ORDERS THE ELEMENTS</text>
        {Array.from({length:28},(_,i)=>{
          const x=88+(i%7)*64
          const y=38+Math.floor(i/7)*38
          const selected=i===values.atomicNumber-1
          return <g key={i}><rect x={x} y={y} width="52" height="31" rx="4" fill={selected?'#f4cf70':'#e8eef8'} stroke={selected?'#a88532':'#8794aa'} strokeWidth={selected?3:1.5}/><text x={x+26} y={y+21} textAnchor="middle" className="svg-small">{i+1}</text></g>
        })}
        <text x="310" y="205" textAnchor="middle" className="svg-small">Selected Z={values.atomicNumber} · approximate Group {group}, Period {period}</text>
      </>}
      {kind === 'groups' && <>
        <text x="310" y="25" textAnchor="middle" className="svg-small">GROUP {group} · SAME NUMBER OF OUTER ELECTRONS</text>
        {[['Na','2,8,1'],['K','2,8,8,1'],['Rb','2,8,18,8,1']].map(([symbol,config],i)=><g key={symbol}><rect x="75" y={38+i*49} width="470" height="40" rx="8" fill={i===1?'#fff2c9':'#eff4fb'} stroke="#a1adbf" strokeWidth="2"/><text x="130" y={64+i*49} className="svg-formula">{symbol}</text><text x="235" y={63+i*49} className="svg-small">shells {config}</text><text x="430" y={63+i*49} className="svg-small">1 outer electron</text></g>)}
        <text x="310" y="205" textAnchor="middle" className="svg-small">Selected Z={values.atomicNumber} · {period} occupied shell{period === 1 ? '' : 's'}</text>
      </>}
      {kind === 'molecule' && <>
        {Array.from({ length: values.atoms }, (_, i) => <g key={i}><circle cx={310 - ((values.atoms - 1) * 32) + i * 64} cy="105" r="25" fill={i % 2 ? '#df7c70' : '#78a6d0'} stroke="#53677e" strokeWidth="3" />{i > 0 && <line x1={310 - ((values.atoms - 1) * 32) + (i-1)*64 + 25} y1="105" x2={310 - ((values.atoms - 1) * 32) + i*64 - 25} y2="105" stroke="#52617b" strokeWidth="7" />}</g>)}
        <text x="310" y="190" textAnchor="middle" className="svg-formula">{values.atoms} joined atoms = molecule</text>
      </>}
      {kind === 'compare' && <>
        <rect x="55" y="45" width="235" height="130" rx="16" fill="#eff6ff" stroke="#7ea1c4" strokeWidth="3" />
        <rect x="330" y="45" width="235" height="130" rx="16" fill="#fff2ec" stroke="#d99a86" strokeWidth="3" />
        <circle cx="135" cy="105" r="27" fill="#78a6d0"/><circle cx="205" cy="105" r="27" fill="#78a6d0"/>
        <circle cx="390" cy="105" r="27" fill="#df7c70"/><circle cx="450" cy="105" r="27" fill="#78a6d0"/><circle cx="510" cy="105" r="27" fill="#78a6d0"/>
        <text x="172" y="161" textAnchor="middle" className="svg-small">O₂: same type → element</text><text x="448" y="161" textAnchor="middle" className="svg-small">H₂O: different → compound</text>
      </>}
      {kind === 'classify' && <>
        {Array.from({ length: 24 }, (_, i) => <g key={i}><rect x={95+(i%8)*55} y={38+Math.floor(i/8)*44} width="42" height="32" rx="5" fill={['#e8c773','#9eb3d1','#91c1a5'][Math.floor(i/8)]} stroke="#7c8797"/><text x={116+(i%8)*55} y={59+Math.floor(i/8)*44} textAnchor="middle" className="svg-small">{i+1}</text></g>)}
        <text x="310" y="192" textAnchor="middle" className="svg-formula">{values.count} elements need a useful arrangement</text>
      </>}
      {kind === 'triad' && <>
        {['Li','Na','K'].map((sym,i)=><g key={sym}><rect x={75+i*175} y="52" width="130" height="85" rx="14" fill={i===1?'#fff0bd':'#eaf4ff'} stroke="#7a89a0" strokeWidth="3"/><text x={140+i*175} y="88" textAnchor="middle" className="svg-formula">{sym}</text><text x={140+i*175} y="117" textAnchor="middle" className="svg-small">{[values.firstMass,values.middleMass,values.lastMass][i]}</text></g>)}
        <text x="310" y="185" textAnchor="middle" className="svg-formula">({values.firstMass} + {values.lastMass}) ÷ 2 = {average.toFixed(1)}</text>
      </>}
      {kind === 'octave' && <>
        {Array.from({length:8},(_,i)=>{const selected=(values.octave-1)%8===i;return <g key={i}><circle cx={95+i*62} cy={115-(i%2)*18} r={selected?24:20} fill={selected?'#f1cb63':i===7?'#e7d99f':'#b9c9e2'} stroke="#71819c" strokeWidth={selected?4:2}/><text x={95+i*62} y={120-(i%2)*18} textAnchor="middle" className="svg-small">{i+1}</text></g>})}
        <path d="M95 158H529" stroke="#6758c9" strokeWidth="3"/><text x="310" y="198" textAnchor="middle" className="svg-formula">Position {values.octave}: each 8th position starts the pattern again</text>
      </>}
      {kind === 'mendeleev' && <>
        {Array.from({length:12},(_,i)=>{const gap=i===values.massOrder-1;return <g key={i}><rect x={105+(i%4)*105} y={35+Math.floor(i/4)*48} width="78" height="35" rx="6" fill={gap?'#fff1c8':'#eff3fb'} stroke="#95a0b3" strokeWidth="2"/><text x={144+(i%4)*105} y={58+Math.floor(i/4)*48} textAnchor="middle" className="svg-small">{gap?'? gap':`mass ${i+1}`}</text></g>})}
        <text x="310" y="198" textAnchor="middle" className="svg-formula">Predicted-element gap at position {values.massOrder}</text>
      </>}
      {kind === 'radius' && <>
        {[1,2,3,4,5,6,7,8].map((n,i)=><circle key={i} cx={95+i*62} cy="100" r={Math.max(11, 33-(values.across-1)*2.5+(values.down-1)*2)} fill="#8eb8de" stroke="#526c8c" strokeWidth="2"/>)}
        <text x="310" y="165" textAnchor="middle" className="svg-formula">Relative radius: {radius} · down to period {values.down}</text>
      </>}
      {kind === 'metal' && <>
        {Array.from({length:8},(_,i)=><rect key={i} x={78+i*60} y="70" width="48" height="72" rx="6" fill={i<3?'#e7c56e':i<5?'#90bba6':'#91a7cf'} stroke="#64738b" strokeWidth="2"/>)}
        <path d="M270 65L300 150L330 65L360 150" fill="none" stroke="#626e84" strokeWidth="4" strokeDasharray="6 4"/>
        <text x="180" y="175" textAnchor="middle" className="svg-small">metals</text><text x="310" y="195" textAnchor="middle" className="svg-small">metalloids</text><text x="470" y="175" textAnchor="middle" className="svg-small">non-metals</text>
      </>}
      {kind === 'character' && <>
        <rect x="112" y="36" width="396" height="135" rx="14" fill="#fafbff" stroke="#b3bdd0" strokeWidth="3"/>
        {Array.from({length:21},(_,i)=>{const column=i%7,row=Math.floor(i/7),selected=column===values.across-1&&row===values.down-1;return <rect key={i} x={135+column*45} y={48+row*28} width="34" height="22" rx="4" fill={`rgba(213, 163, 62, ${0.88-column*0.09})`} stroke={selected?'#4c3b10':'#9e8548'} strokeWidth={selected?3:1}/>})}
        <path d="M145 145H480" stroke="#695ac8" strokeWidth="4" markerEnd="url(#periodic-arrow)"/>
        <text x="310" y="185" textAnchor="middle" className="svg-small">More metallic ← · → less metallic; generally more ↓</text>
        <defs><marker id="periodic-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#695ac8"/></marker></defs>
      </>}
    </svg>
  )
}

function ChemicalReactionVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-reactions')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'Physical change or chemical change?', kind: 'change', body: 'A physical change changes a material’s shape or state. A chemical change makes one or more new substances with different properties.', why: 'It helps us tell melting ice from cooking food or forming rust.', example: 'Ice melting is physical: it is still water. Cooking an egg is chemical: new substances form and it cannot be changed back to a raw egg.', rule: 'Physical: same substance · Chemical: new substance', question: 'Which change makes new substances?', choices: ['Ice melting', 'Cooking an egg', 'Breaking a glass'], correct: 1 },
    { title: 'Reactants become products', kind: 'reactants', body: 'The starting substances in a reaction are reactants. They rearrange their atoms and form new substances called products.', why: 'Knowing the starting and ending substances helps us describe what changed.', example: 'Carbon + oxygen → carbon dioxide. Carbon and oxygen are reactants; carbon dioxide is the product.', rule: 'Reactants → products', question: 'In a reaction, what are the starting substances called?', choices: ['Products', 'Reactants', 'Catalysts'], correct: 1 },
    { title: 'Read a chemical equation', kind: 'equation', body: 'A chemical equation is a short way to show a reaction. Formulas name the substances, a plus sign separates substances, and the arrow points from reactants to products.', why: 'A short equation lets scientists share the same clear description of a reaction.', example: 'Word form: zinc + copper sulfate → zinc sulfate + copper. Formula form: Zn + CuSO₄ → ZnSO₄ + Cu.', rule: 'Left = reactants · → = forms · Right = products', question: 'Which side of an equation shows the products?', choices: ['The left side', 'The right side', 'Above the arrow'], correct: 1 },
    { title: 'Balance the atoms', kind: 'balance', body: 'In a balanced equation, each kind of atom appears the same number of times before and after the arrow. Atoms are rearranged, not created or destroyed.', why: 'Balancing follows the conservation of mass: the total matter stays the same.', example: '2H₂ + O₂ → 2H₂O has 4 hydrogen atoms and 2 oxygen atoms on each side.', rule: 'Change coefficients in front; never change the small numbers in a formula.', question: 'When balancing, what may we change?', choices: ['The formula subscripts', 'The coefficients in front', 'The element symbols'], correct: 1 },
    { title: 'Combination: join to make one', kind: 'combination', body: 'In a combination reaction, two or more reactants join to make one product.', why: 'This pattern helps identify reactions that build a larger substance from simpler ones.', example: 'Magnesium + oxygen → magnesium oxide: 2Mg + O₂ → 2MgO.', rule: 'A + B → AB', question: 'How many products are made in a simple combination reaction?', choices: ['One', 'Two', 'At least four'], correct: 0 },
    { title: 'Decomposition: one breaks apart', kind: 'decomposition', body: 'In a decomposition reaction, one reactant breaks into two or more products. Heat, light or electricity can provide the energy.', why: 'Decomposition explains how a substance can split into simpler substances.', example: 'Electricity can split water into hydrogen and oxygen: 2H₂O → 2H₂ + O₂.', rule: 'AB → A + B', question: 'What happens in a decomposition reaction?', choices: ['Several reactants make one product', 'One reactant forms simpler products', 'Nothing changes'], correct: 1 },
    { title: 'Displacement: one takes another’s place', kind: 'displacement', body: 'A more reactive element can take the place of a less reactive element in a compound.', why: 'The reactivity pattern helps us predict whether a replacement reaction can happen.', example: 'Zinc is more reactive than copper, so Zn + CuSO₄ → ZnSO₄ + Cu.', rule: 'More reactive element + compound → new compound + displaced element', question: 'Why can zinc replace copper in copper sulfate?', choices: ['Zinc is more reactive', 'Copper is a gas', 'The solution disappears'], correct: 0 },
    { title: 'Double displacement: ions swap partners', kind: 'double', body: 'In a double displacement reaction, two compounds exchange ions. Sometimes an insoluble solid called a precipitate forms.', why: 'A new solid, gas or water can show that a reaction has taken place in solutions.', example: 'Barium chloride + sodium sulfate → barium sulfate precipitate + sodium chloride.', rule: 'AB + CD → AD + CB', question: 'What happens to the ions in double displacement?', choices: ['They exchange partners', 'They all disappear', 'They turn into atoms of one element'], correct: 0 },
    { title: 'Some reactions warm; others cool', kind: 'energy', body: 'An exothermic reaction releases heat to its surroundings. An endothermic reaction absorbs heat from its surroundings or needs heat supplied.', why: 'The energy change explains why the surroundings may feel warmer or cooler.', example: 'Calcium oxide + water releases heat. Heating calcium carbonate needs energy to break it down.', rule: 'Exothermic: heat out · Endothermic: heat in', question: 'A reaction that gives heat to its surroundings is…', choices: ['Endothermic', 'Exothermic', 'A physical change'], correct: 1 },
    { title: 'How quickly does a reaction happen?', kind: 'rate', body: 'Reaction rate tells us how quickly reactants turn into products. Some reactions are fast; others take a long time.', why: 'Knowing the rate helps us cook, preserve food and make products efficiently.', example: 'Powdered limestone reacts with acid faster than equal-sized chunks because more surface is exposed.', rule: 'More frequent effective particle collisions → faster reaction', question: 'Why can powdered limestone react faster than chunks?', choices: ['It has more exposed surface', 'It has less surface', 'It is a different element'], correct: 0 },
    { title: 'A catalyst speeds a reaction', kind: 'catalyst', body: 'A catalyst makes a reaction faster without being used up or permanently changed by the reaction.', why: 'Catalysts help reactions happen faster without needing the catalyst itself as a reactant.', example: 'Manganese dioxide speeds up the breakdown of hydrogen peroxide and remains present.', rule: 'Catalyst: speeds up · remains unchanged overall', question: 'What happens to a catalyst in the reaction?', choices: ['It is used up completely', 'It speeds the reaction and remains unchanged overall', 'It becomes the only product'], correct: 1 },
    { title: 'Oxidation: oxygen added or electrons lost', kind: 'oxidation', body: 'In this chapter, oxidation includes gaining oxygen, losing hydrogen, or losing electrons. These are different clues for recognizing oxidation.', why: 'Oxidation helps explain burning, metal changes and reactions inside living things.', example: 'Magnesium combines with oxygen to make magnesium oxide: 2Mg + O₂ → 2MgO.', rule: 'Oxidation: gain oxygen / lose hydrogen / lose electrons', question: 'When magnesium combines with oxygen, magnesium is…', choices: ['Oxidized', 'Reduced', 'Unchanged'], correct: 0 },
    { title: 'Reduction and redox go together', kind: 'redox', body: 'Reduction can mean losing oxygen, gaining hydrogen, or gaining electrons. Oxidation and reduction happen together in a redox reaction.', why: 'Following oxygen or electrons helps us see which substances change in opposite ways.', example: 'CuO + H₂ → Cu + H₂O: copper oxide loses oxygen (reduction) while hydrogen gains oxygen (oxidation).', rule: 'Redox = reduction + oxidation, happening together', question: 'In CuO + H₂ → Cu + H₂O, which substance is reduced?', choices: ['Copper oxide (CuO)', 'Hydrogen (H₂)', 'Water (H₂O)'], correct: 0 },
    { title: 'Corrosion: metal slowly gets damaged', kind: 'corrosion', body: 'Corrosion is the gradual damage of a metal through reactions with its surroundings. Iron rusts when both oxygen and water are available; salt can make rusting faster.', why: 'Corrosion weakens tools, bridges, vehicles and other metal objects.', example: 'A damp iron nail can form reddish-brown rust. A dry nail or one kept away from air rusts much less.', rule: 'Iron rusting needs oxygen + water; salt speeds it up', question: 'What two things are needed for iron to rust?', choices: ['Air and water', 'Sunlight and oil', 'Only salt'], correct: 0 },
    { title: 'Rancidity: oils react with oxygen', kind: 'rancidity', body: 'Oils and fats can react with oxygen in air and develop an unpleasant smell and taste. This spoilage is called rancidity.', why: 'Understanding rancidity helps us keep food fresh and reduce waste.', example: 'Keep oily snacks in an airtight container, away from heat and light, to slow oxidation.', rule: 'Less oxygen, heat and light → slower rancidity', question: 'Which can help slow rancidity?', choices: ['Leaving food open in sunlight', 'Storing it in an airtight container', 'Keeping it warm'], correct: 1 },
  ]
  const how = {
    change: 'Compare the material before and after. If it is still the same substance, it is physical; if new substances form, it is chemical.',
    reactants: 'Atoms in the reactants break old bonds and form new bonds, then appear in the products in a new arrangement.',
    equation: 'Write reactant names or formulas on the left, an arrow in the middle, and product names or formulas on the right.',
    balance: 'Count each element on both sides. Adjust the whole-number coefficients until every atom count matches.',
    combination: 'Two or more starting substances join as atoms rearrange and make one product substance.',
    decomposition: 'Supply energy such as heat, light or electricity so one reactant can form two or more products.',
    displacement: 'Compare reactivity: a more reactive element replaces a less reactive element in its compound.',
    double: 'The positive and negative ions from two compounds exchange partners; an insoluble pair may settle as a precipitate.',
    energy: 'Observe the direction of heat transfer: heat leaving the reaction is exothermic; heat entering is endothermic.',
    rate: 'Change conditions that affect collisions: exposed surface, concentration and temperature; reactant nature also matters.',
    catalyst: 'Add a catalyst to provide a faster reaction pathway; it helps but is not consumed overall.',
    oxidation: 'Look for oxygen being added, hydrogen being removed, or electrons being lost by a substance.',
    redox: 'Track both substances: one is oxidized while the other is reduced in the same overall reaction.',
    corrosion: 'Keep iron away from either oxygen or water to slow rust; salt makes the corrosion faster.',
    rancidity: 'Limit oxygen, light and warmth around oily food to slow the oxidation that causes rancid smell and taste.',
  }
  const current = { ...pages[page], how: how[pages[page].kind] }
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${current.title}. ${current.body} Why? ${current.why} How? ${current.how} Example: ${current.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.82
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = (choiceIndex) => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === current.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-reactions', JSON.stringify(next))
    }
  }
  const movePage = (next) => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book reaction-book">
      <div className="visual-top"><span>CHAPTER 03 · CONCEPT {page + 1} · {current.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{current.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><ChemicalReactionDiagram kind={current.kind} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Let us explore!</span>
          <p>{current.body}</p>
          <div className="picture-why"><b>How does it work?</b><p>{current.how}</p></div>
          <div className="picture-why"><b>Why should I care?</b><p>{current.why}</p></div>
          <div className="picture-example"><b>Example</b><p>{current.example}</p></div>
          <div className="picture-formula"><b>Remember</b><code>{current.rule}</code></div>
        </aside>
      </div>
      <ReactionSimulation key={current.kind} kind={current.kind} />
      <section className="mini-check">
        <div className="mini-mascot">🧪</div>
        <div className="mini-question">
          <span>QUICK CHECK · CONCEPT {page + 1}</span><b>{current.question}</b>
          <div className="mini-options">{current.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === current.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === current.correct ? 'mini-right' : 'mini-wrong'}>{answer === current.correct ? 'Correct! You earned a star.' : `Not quite. The answer is: ${current.choices[current.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous concept</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open concept ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next concept →</button>
      </div>
    </div>
  )
}

function ChemicalReactionDiagram({ kind }) {
  return (
    <svg viewBox="0 0 620 360" role="img" aria-label={`Hand-drawn ${kind} chemical reaction diagram`}>
      {kind === 'change' && <>
        <text x="310" y="58" textAnchor="middle" className="svg-note">Same material, or a new substance?</text>
        <rect x="64" y="105" width="220" height="135" rx="18" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <rect x="336" y="105" width="220" height="135" rx="18" fill="#fff3eb" stroke="#d99a86" strokeWidth="3"/>
        <path d="M92 183h150" stroke="#7193ba" strokeWidth="7"/><path d="M363 183h150" stroke="#cf7968" strokeWidth="7"/>
        <text x="174" y="155" textAnchor="middle" className="svg-formula">ice ⇄ water</text><text x="174" y="216" textAnchor="middle" className="svg-small">physical · still H₂O</text>
        <text x="446" y="155" textAnchor="middle" className="svg-formula">egg → cooked egg</text><text x="446" y="216" textAnchor="middle" className="svg-small">chemical · new substances</text>
        <text x="310" y="294" textAnchor="middle" className="svg-note">A change of state is different from a chemical reaction</text>
      </>}
      {kind === 'reactants' && <>
        <text x="310" y="62" textAnchor="middle" className="svg-note">Atoms rearrange; new substances form</text>
        <circle cx="145" cy="155" r="37" fill="#d68168" stroke="#905847" strokeWidth="3"/><text x="145" y="162" textAnchor="middle" className="svg-formula">C</text>
        <text x="199" y="162" className="svg-formula">+</text>
        {[238,278].map((x,i)=><circle key={x} cx={x} cy="155" r="25" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/>)}
        <path d="M320 155h65" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <circle cx="450" cy="155" r="37" fill="#d68168" stroke="#905847" strokeWidth="3"/><circle cx="490" cy="132" r="25" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/><circle cx="490" cy="178" r="25" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/>
        <text x="200" y="232" textAnchor="middle" className="svg-small">reactants: C + O₂</text><text x="469" y="232" textAnchor="middle" className="svg-small">product: CO₂</text>
        <text x="310" y="292" textAnchor="middle" className="svg-formula">Same atoms · different arrangement</text>
      </>}
      {kind === 'equation' && <>
        <rect x="50" y="105" width="205" height="112" rx="14" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <rect x="365" y="105" width="205" height="112" rx="14" fill="#eff8f1" stroke="#79a889" strokeWidth="3"/>
        <text x="152" y="148" textAnchor="middle" className="svg-small">REACTANTS · LEFT</text><text x="152" y="184" textAnchor="middle" className="svg-formula">Zn + CuSO₄</text>
        <text x="467" y="148" textAnchor="middle" className="svg-small">PRODUCTS · RIGHT</text><text x="467" y="184" textAnchor="middle" className="svg-formula">ZnSO₄ + Cu</text>
        <path d="M270 160h78" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <text x="310" y="270" textAnchor="middle" className="svg-note">+ means “and” · → means “forms”</text>
        <text x="310" y="306" textAnchor="middle" className="svg-small">(s) solid · (l) liquid · (g) gas · (aq) dissolved in water</text>
      </>}
      {kind === 'balance' && <>
        <text x="310" y="58" textAnchor="middle" className="svg-note">Count each atom on both sides</text>
        <rect x="68" y="92" width="210" height="126" rx="14" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <rect x="342" y="92" width="210" height="126" rx="14" fill="#eff8f1" stroke="#79a889" strokeWidth="3"/>
        <text x="173" y="130" textAnchor="middle" className="svg-small">REACTANTS</text><text x="173" y="170" textAnchor="middle" className="svg-formula">{'H₂ + O₂'}</text>
        <text x="447" y="130" textAnchor="middle" className="svg-small">PRODUCTS</text><text x="447" y="170" textAnchor="middle" className="svg-formula">H₂O</text>
        <text x="310" y="260" textAnchor="middle" className="svg-formula">Atoms must match on each side!</text>
        <text x="310" y="300" textAnchor="middle" className="svg-small">Use big numbers in front; keep each formula unchanged</text>
      </>}
      {kind === 'combination' && <>
        <text x="310" y="60" textAnchor="middle" className="svg-note">Simple pieces join to make one product</text>
        {[0,1,2].map((i)=><g key={i}><circle cx={135+i*42} cy="155" r="21" fill="#d68168" stroke="#905847" strokeWidth="2"/><text x={135+i*42} y="160" textAnchor="middle" className="svg-small">A</text></g>)}
        <text x="220" y="162" className="svg-formula">+</text>
        {[0,1,2].map((i)=><g key={i}><circle cx={278+i*42} cy="155" r="21" fill="#83a6d2" stroke="#57769c" strokeWidth="2"/><text x={278+i*42} y="160" textAnchor="middle" className="svg-small">B</text></g>)}
        <path d="M420 155h50" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <g><circle cx="510" cy="145" r="23" fill="#d68168" stroke="#905847" strokeWidth="2"/><circle cx="535" cy="165" r="23" fill="#83a6d2" stroke="#57769c" strokeWidth="2"/></g>
        <text x="310" y="252" textAnchor="middle" className="svg-formula">A + B → AB</text><text x="310" y="287" textAnchor="middle" className="svg-small">Many reactants combine · one product type</text>
      </>}
      {kind === 'decomposition' && <>
        <text x="310" y="62" textAnchor="middle" className="svg-note">Energy helps one substance split apart</text>
        <rect x="82" y="100" width="170" height="105" rx="16" fill="#fff2d6" stroke="#c49a46" strokeWidth="3"/>
        <text x="167" y="146" textAnchor="middle" className="svg-formula">CaCO₃</text><text x="167" y="179" textAnchor="middle" className="svg-small">one reactant</text>
        <path d="M270 152h70" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <rect x="365" y="95" width="165" height="48" rx="12" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="2"/><text x="447" y="126" textAnchor="middle" className="svg-formula">CaO</text>
        <rect x="365" y="160" width="165" height="48" rx="12" fill="#eff8f1" stroke="#79a889" strokeWidth="2"/><text x="447" y="191" textAnchor="middle" className="svg-formula">CO₂</text>
        <path d="M167 232v35" stroke="#e59b4b" strokeWidth="6" markerEnd="url(#reaction-arrow)"/><text x="167" y="300" textAnchor="middle" className="svg-small">heat / light / electricity</text>
        <text x="440" y="260" textAnchor="middle" className="svg-small">two products</text>
      </>}
      {kind === 'displacement' && <>
        <text x="310" y="58" textAnchor="middle" className="svg-note">A stronger element can take another’s place</text>
        <rect x="72" y="105" width="210" height="120" rx="16" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <text x="177" y="150" textAnchor="middle" className="svg-formula">Zn + CuSO₄</text><text x="177" y="187" textAnchor="middle" className="svg-small">zinc is more reactive</text>
        <path d="M292 160h55" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <rect x="360" y="105" width="190" height="120" rx="16" fill="#eff8f1" stroke="#79a889" strokeWidth="3"/>
        <text x="455" y="150" textAnchor="middle" className="svg-formula">ZnSO₄ + Cu</text><text x="455" y="187" textAnchor="middle" className="svg-small">copper is displaced</text>
        <text x="310" y="292" textAnchor="middle" className="svg-formula">Zn + CuSO₄ → ZnSO₄ + Cu</text>
      </>}
      {kind === 'double' && <>
        <text x="310" y="56" textAnchor="middle" className="svg-note">Two compounds swap their ions</text>
        <rect x="42" y="103" width="205" height="120" rx="14" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <rect x="373" y="103" width="205" height="120" rx="14" fill="#eff8f1" stroke="#79a889" strokeWidth="3"/>
        <text x="144" y="148" textAnchor="middle" className="svg-formula">BaCl₂ + Na₂SO₄</text><text x="144" y="185" textAnchor="middle" className="svg-small">two compounds</text>
        <text x="475" y="148" textAnchor="middle" className="svg-formula">BaSO₄↓ + 2NaCl</text><text x="475" y="185" textAnchor="middle" className="svg-small">new partners · solid forms</text>
        <path d="M260 162h96" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <circle cx="310" cy="257" r="18" fill="#e9e9ef" stroke="#9ba0ae" strokeWidth="2"/><circle cx="284" cy="279" r="9" fill="#e9e9ef"/><circle cx="336" cy="279" r="9" fill="#e9e9ef"/>
        <text x="310" y="320" textAnchor="middle" className="svg-small">↓ marks a precipitate settling out</text>
      </>}
      {kind === 'energy' && <>
        <text x="310" y="60" textAnchor="middle" className="svg-note">Follow the heat between reaction and surroundings</text>
        <circle cx="310" cy="170" r="70" fill="#fff1df" stroke="#d99a63" strokeWidth="4"/><text x="310" y="166" textAnchor="middle" className="svg-formula">reaction</text><text x="310" y="192" textAnchor="middle" className="svg-small">system</text>
        <path d="M245 110Q190 72 135 105" fill="none" stroke="#e18c45" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <path d="M375 110Q430 72 485 105" fill="none" stroke="#628fc1" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <text x="145" y="145" textAnchor="middle" className="svg-small">heat out</text><text x="475" y="145" textAnchor="middle" className="svg-small">heat in</text>
        <text x="145" y="240" textAnchor="middle" className="svg-formula">exothermic</text><text x="475" y="240" textAnchor="middle" className="svg-formula">endothermic</text>
        <text x="310" y="300" textAnchor="middle" className="svg-small">Direction of heat transfer tells the type</text>
      </>}
      {kind === 'rate' && <>
        <text x="310" y="60" textAnchor="middle" className="svg-note">More effective collisions can mean faster reaction</text>
        <rect x="72" y="98" width="476" height="138" rx="18" fill="#f3f7fc" stroke="#94a1b6" strokeWidth="3"/>
        {Array.from({length:18},(_,i)=><circle key={i} cx={105+(i*53)%410} cy={123+(i*37)%86} r={i%3===0?9:6} fill={i%2?'#7ea2c8':'#d48c68'}/>)}
        <path d="M130 170L245 145M285 124L370 185M420 135L485 175" stroke="#695ac8" strokeWidth="3" strokeDasharray="5 6"/>
        <text x="310" y="278" textAnchor="middle" className="svg-formula">surface area · concentration · temperature</text>
        <text x="310" y="311" textAnchor="middle" className="svg-small">Reactant nature and collision chances also matter</text>
      </>}
      {kind === 'catalyst' && <>
        <text x="310" y="60" textAnchor="middle" className="svg-note">Faster reaction; catalyst remains</text>
        <rect x="85" y="105" width="185" height="110" rx="16" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <text x="177" y="149" textAnchor="middle" className="svg-formula">H₂O₂</text><text x="177" y="182" textAnchor="middle" className="svg-small">hydrogen peroxide</text>
        <path d="M280 160h55" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <circle cx="395" cy="142" r="28" fill="#eaf4e9" stroke="#79a889" strokeWidth="3"/><circle cx="450" cy="142" r="28" fill="#eaf4e9" stroke="#79a889" strokeWidth="3"/><circle cx="422" cy="190" r="28" fill="#eaf4e9" stroke="#79a889" strokeWidth="3"/>
        <text x="422" y="150" textAnchor="middle" className="svg-small">H₂O</text><text x="422" y="278" textAnchor="middle" className="svg-formula">MnO₂ helps · remains present</text>
        <text x="310" y="315" textAnchor="middle" className="svg-small">Hydrogen peroxide → water + oxygen</text>
      </>}
      {kind === 'oxidation' && <>
        <text x="310" y="58" textAnchor="middle" className="svg-note">Oxygen joins magnesium to make a new substance</text>
        <circle cx="170" cy="160" r="48" fill="#d9dce4" stroke="#8993a6" strokeWidth="3"/><text x="170" y="168" textAnchor="middle" className="svg-formula">Mg</text>
        <text x="245" y="168" className="svg-formula">+</text>
        <circle cx="300" cy="160" r="28" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/><circle cx="352" cy="160" r="28" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/>
        <path d="M390 160h65" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <circle cx="510" cy="140" r="42" fill="#d9dce4" stroke="#8993a6" strokeWidth="3"/><circle cx="535" cy="175" r="26" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/>
        <text x="310" y="252" textAnchor="middle" className="svg-formula">2Mg + O₂ → 2MgO</text><text x="310" y="287" textAnchor="middle" className="svg-small">Adding oxygen is one clue for oxidation</text>
      </>}
      {kind === 'redox' && <>
        <text x="310" y="58" textAnchor="middle" className="svg-note">One substance loses oxygen as another gains it</text>
        <rect x="55" y="112" width="195" height="100" rx="16" fill="#fff0e8" stroke="#d58a70" strokeWidth="3"/>
        <rect x="370" y="112" width="195" height="100" rx="16" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <text x="152" y="153" textAnchor="middle" className="svg-formula">CuO + H₂</text><text x="152" y="185" textAnchor="middle" className="svg-small">before reaction</text>
        <text x="467" y="153" textAnchor="middle" className="svg-formula">Cu + H₂O</text><text x="467" y="185" textAnchor="middle" className="svg-small">after reaction</text>
        <path d="M270 152h78" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <text x="153" y="262" textAnchor="middle" className="svg-small">CuO loses oxygen → reduced</text><text x="466" y="262" textAnchor="middle" className="svg-small">H₂ gains oxygen → oxidized</text>
        <text x="310" y="314" textAnchor="middle" className="svg-formula">Both changes together = redox</text>
      </>}
      {kind === 'corrosion' && <>
        <text x="310" y="58" textAnchor="middle" className="svg-note">Iron + air + water can slowly make rust</text>
        {[0,1,2,3].map((i)=><g key={i}><rect x={56+i*132} y="100" width="110" height="130" rx="13" fill="#f8fafc" stroke="#aab4c6" strokeWidth="2"/><line x1={111+i*132} y1="130" x2={111+i*132} y2="200" stroke={i===3?'#bd684f':'#9da8b7'} strokeWidth="12" strokeLinecap="round"/><text x={111+i*132} y="256" textAnchor="middle" className="svg-small">{['dry','air only','water only','air + water'][i]}</text></g>)}
        <text x="310" y="310" textAnchor="middle" className="svg-formula">Salt speeds rusting · air and water are both needed</text>
      </>}
      {kind === 'rancidity' && <>
        <text x="310" y="58" textAnchor="middle" className="svg-note">Oxygen can slowly spoil oils and fats</text>
        <path d="M132 108h114v95q0 26-57 26t-57-26z" fill="#f5d875" stroke="#bb9d44" strokeWidth="4"/>
        <path d="M120 108h138" stroke="#7c8799" strokeWidth="9" strokeLinecap="round"/>
        <text x="189" y="169" textAnchor="middle" className="svg-formula">oil</text>
        <circle cx="340" cy="114" r="12" fill="#83a6d2"/><circle cx="380" cy="144" r="12" fill="#83a6d2"/><circle cx="420" cy="105" r="12" fill="#83a6d2"/>
        <path d="M310 168h130" stroke="#695ac8" strokeWidth="4" strokeDasharray="8 7" markerEnd="url(#reaction-arrow)"/>
        <text x="390" y="220" textAnchor="middle" className="svg-small">oxygen from air</text>
        <text x="310" y="286" textAnchor="middle" className="svg-formula">Airtight storage slows oxidation</text>
        <text x="310" y="318" textAnchor="middle" className="svg-small">Cool, dark storage helps too</text>
      </>}
      <defs><marker id="reaction-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#695ac8"/></marker></defs>
    </svg>
  )
}

function ReactionSimulation({ kind }) {
  const [values, setValues] = useState({
    change: 2, reaction: 0, format: 1, hydrogen: 2, oxygen: 1, water: 2,
    batches: 3, energy: 60, metal: 2, mixing: 50, heatType: 0,
    surface: 5, concentration: 5, temperature: 5, catalyst: 2,
    oxygenSupply: 70, redoxProgress: 60, air: 80, waterSupply: 80, salt: 1,
    foodAir: 70, light: 50, warmth: 40,
  })
  const set = (name, value) => setValues(old => ({ ...old, [name]: Number(value) }))
  const reset = () => setValues({
    change: 2, reaction: 0, format: 1, hydrogen: 2, oxygen: 1, water: 2,
    batches: 3, energy: 60, metal: 2, mixing: 50, heatType: 0,
    surface: 5, concentration: 5, temperature: 5, catalyst: 2,
    oxygenSupply: 70, redoxProgress: 60, air: 80, waterSupply: 80, salt: 1,
    foodAir: 70, light: 50, warmth: 40,
  })
  const reactions = [
    { word: 'carbon + oxygen → carbon dioxide', formula: 'C + O₂ → CO₂' },
    { word: 'hydrogen + oxygen → water', formula: '2H₂ + O₂ → 2H₂O' },
    { word: 'zinc + copper sulfate → zinc sulfate + copper', formula: 'Zn + CuSO₄ → ZnSO₄ + Cu' },
  ]
  const changed = [
    ['Ice melts to water', 'Physical change: substance remains H₂O'],
    ['A glass breaks into pieces', 'Physical change: the glass is still glass'],
    ['An egg is cooked', 'Chemical change: new substances form'],
    ['Iron nail rusts', 'Chemical change: rust forms'],
  ]
  const hydrogenLeft = 2 * values.hydrogen
  const oxygenLeft = 2 * values.oxygen
  const hydrogenRight = 2 * values.water
  const oxygenRight = values.water
  const balanced = hydrogenLeft === hydrogenRight && oxygenLeft === oxygenRight
  const metalChoice = [
    { name: 'Copper', reactive: false, equation: 'Cu + CuSO₄ → no displacement' },
    { name: 'Iron', reactive: true, equation: 'Fe + CuSO₄ → FeSO₄ + Cu' },
    { name: 'Zinc', reactive: true, equation: 'Zn + CuSO₄ → ZnSO₄ + Cu' },
  ][values.metal]
  const relativeRate = (values.surface * values.concentration * values.temperature) / 25
  const rustRisk = Math.min(100, Math.round(values.air * values.waterSupply * (values.salt ? 1.25 : 1) / 100))
  const rancidityRisk = Math.round(values.foodAir * (values.light + values.warmth) / 200)
  const headings = {
    change: 'Physical or chemical change?',
    reactants: 'Follow the atoms through a reaction',
    equation: 'Word equation to symbol equation',
    balance: 'Balance a water-making equation',
    combination: 'Join reactants to form a product',
    decomposition: 'Give energy to split a substance',
    displacement: 'Test which metal can replace copper',
    double: 'Mix solutions and form a precipitate',
    energy: 'Watch heat move in or out',
    rate: 'Change the reaction conditions',
    catalyst: 'Add a catalyst without using it up',
    oxidation: 'See oxygen take part in oxidation',
    redox: 'Track oxidation and reduction together',
    corrosion: 'Explore the conditions for rust',
    rancidity: 'Explore what speeds up food spoilage',
  }

  return (
    <section className="concept-simulation reaction-simulation">
      <div className="simulation-head"><div><span>SAFE DIGITAL MODEL · NOT A LAB EXPERIMENT</span><h3>{headings[kind]}</h3></div><span className="simulation-badge">CHAPTER 3</span></div>
      <div className="simulation-stage"><ReactionSimulationDiagram kind={kind} values={values} changed={changed} reactions={reactions} hydrogenLeft={hydrogenLeft} oxygenLeft={oxygenLeft} hydrogenRight={hydrogenRight} oxygenRight={oxygenRight} balanced={balanced} metalChoice={metalChoice} relativeRate={relativeRate} rustRisk={rustRisk} rancidityRisk={rancidityRisk} /></div>
      <div className="simulation-controls">
        {kind === 'change' && <ReactionRange label="Choose a change" value={values.change} min={0} max={3} onChange={v => set('change', v)} display={changed[values.change][0]} />}
        {kind === 'reactants' && <ReactionRange label="Reaction example" value={values.reaction} min={0} max={2} onChange={v => set('reaction', v)} display={['Carbon burns','Hydrogen forms water','Zinc replaces copper'][values.reaction]} />}
        {kind === 'equation' && <ReactionRange label="Equation form" value={values.format} min={0} max={2} onChange={v => set('format', v)} display={['Words', 'Chemical formulas', 'Formulas + state symbols'][values.format]} />}
        {kind === 'balance' && <>
          <ReactionRange label="H₂ coefficient" value={values.hydrogen} min={1} max={4} onChange={v => set('hydrogen', v)} display={`${values.hydrogen} H₂`} />
          <ReactionRange label="O₂ coefficient" value={values.oxygen} min={1} max={4} onChange={v => set('oxygen', v)} display={`${values.oxygen} O₂`} />
          <ReactionRange label="H₂O coefficient" value={values.water} min={1} max={4} onChange={v => set('water', v)} display={`${values.water} H₂O`} />
          <p>Hydrogen: {hydrogenLeft} left / {hydrogenRight} right · Oxygen: {oxygenLeft} left / {oxygenRight} right · {balanced ? 'Balanced!' : 'Keep adjusting the coefficients.'}</p>
        </>}
        {kind === 'combination' && <ReactionRange label="Pairs joining" value={values.batches} min={1} max={5} onChange={v => set('batches', v)} display={`${values.batches} product groups`} />}
        {kind === 'decomposition' && <ReactionRange label="Energy supplied" value={values.energy} min={0} max={100} onChange={v => set('energy', v)} display={`${values.energy}% illustrative input`} />}
        {kind === 'displacement' && <ReactionRange label="Metal placed in copper sulfate" value={values.metal} min={0} max={2} onChange={v => set('metal', v)} display={metalChoice.name} />}
        {kind === 'double' && <ReactionRange label="Mixing progress" value={values.mixing} min={0} max={100} onChange={v => set('mixing', v)} display={`${values.mixing}%`} />}
        {kind === 'energy' && <ReactionRange label="Reaction example" value={values.heatType} min={0} max={1} onChange={v => set('heatType', v)} display={values.heatType ? 'Endothermic: heat in' : 'Exothermic: heat out'} />}
        {kind === 'rate' && <>
          <ReactionRange label="Exposed surface (chunks → powder)" value={values.surface} min={1} max={10} onChange={v => set('surface', v)} display={`Level ${values.surface}`} />
          <ReactionRange label="Reactant concentration" value={values.concentration} min={1} max={10} onChange={v => set('concentration', v)} display={`Level ${values.concentration}`} />
          <ReactionRange label="Temperature" value={values.temperature} min={1} max={10} onChange={v => set('temperature', v)} display={`Level ${values.temperature}`} />
          <p>Illustrative relative rate: {relativeRate.toFixed(1)} units. Higher levels mean more frequent effective collisions in this model.</p>
        </>}
        {kind === 'catalyst' && <ReactionRange label="Catalyst present" value={values.catalyst} min={0} max={5} onChange={v => set('catalyst', v)} display={values.catalyst ? `Level ${values.catalyst} · catalyst remains` : 'No catalyst'} />}
        {kind === 'oxidation' && <ReactionRange label="Oxygen available" value={values.oxygenSupply} min={0} max={100} onChange={v => set('oxygenSupply', v)} display={`${values.oxygenSupply}%`} />}
        {kind === 'redox' && <ReactionRange label="Reaction progress" value={values.redoxProgress} min={0} max={100} onChange={v => set('redoxProgress', v)} display={`${values.redoxProgress}%`} />}
        {kind === 'corrosion' && <>
          <ReactionRange label="Oxygen access" value={values.air} min={0} max={100} onChange={v => set('air', v)} display={`${values.air}%`} />
          <ReactionRange label="Water present" value={values.waterSupply} min={0} max={100} onChange={v => set('waterSupply', v)} display={`${values.waterSupply}%`} />
          <ReactionRange label="Salt present" value={values.salt} min={0} max={1} onChange={v => set('salt', v)} display={values.salt ? 'Yes · speeds rusting' : 'No'} />
          <p>Illustrative rust-risk indicator: {rustRisk}/100. Iron needs both air and water; salt speeds corrosion.</p>
        </>}
        {kind === 'rancidity' && <>
          <ReactionRange label="Oxygen exposure" value={values.foodAir} min={0} max={100} onChange={v => set('foodAir', v)} display={`${values.foodAir}%`} />
          <ReactionRange label="Light exposure" value={values.light} min={0} max={100} onChange={v => set('light', v)} display={`${values.light}%`} />
          <ReactionRange label="Warmth" value={values.warmth} min={0} max={100} onChange={v => set('warmth', v)} display={`${values.warmth}%`} />
          <p>Illustrative spoilage-risk indicator: {rancidityRisk}/100. Airtight, cool, dark storage slows oxidation.</p>
        </>}
        {(kind === 'change') && <p>{changed[values.change][1]}</p>}
        {kind === 'reactants' && <p>{reactions[values.reaction].word}</p>}
        {kind === 'equation' && <p>{values.format ? 'State symbols tell whether a substance is solid, liquid, gas or dissolved in water.' : 'Write the substance names first; then show the same reaction with formulas.'}</p>}
        {kind === 'combination' && <p>Pattern: A + B → AB. Atoms join to make one product type.</p>}
        {kind === 'decomposition' && <p>{values.energy < 30 ? 'Add more energy to drive this simplified model.' : 'Energy is supplied; one reactant can form simpler products.'}</p>}
        {kind === 'displacement' && <p>{metalChoice.reactive ? `${metalChoice.equation} · a more reactive metal displaces copper.` : `${metalChoice.equation} · copper cannot displace itself.`}</p>}
        {kind === 'double' && <p>{values.mixing === 0 ? 'The solutions are not mixed yet.' : 'Ions exchange partners; insoluble barium sulfate appears as a precipitate.'}</p>}
        {kind === 'energy' && <p>{values.heatType ? 'The reaction absorbs heat from its surroundings.' : 'The reaction releases heat to its surroundings.'}</p>}
        {kind === 'catalyst' && <p>{values.catalyst ? 'The model reaction speeds up; manganese dioxide remains present.' : 'Without a catalyst, this reaction happens more slowly.'}</p>}
        {kind === 'oxidation' && <p>{values.oxygenSupply ? 'With oxygen available, magnesium can form magnesium oxide.' : 'With no oxygen available in this model, oxygen-addition oxidation cannot proceed.'}</p>}
        {kind === 'redox' && <p>{values.redoxProgress ? 'CuO loses oxygen (reduction) while H₂ gains oxygen (oxidation).' : 'The reactants have not started changing yet.'}</p>}
        <button className="simulation-reset" onClick={reset}>Reset simulation</button>
      </div>
    </section>
  )
}

function ReactionRange({ label, value, min, max, step = 1, onChange, display }) {
  return <label><span><b>{label}</b><em>{display}</em></span><input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} /></label>
}

function ReactionSimulationDiagram({ kind, values, changed, reactions, hydrogenLeft, oxygenLeft, hydrogenRight, oxygenRight, balanced, metalChoice, relativeRate, rustRisk, rancidityRisk }) {
  return (
    <svg viewBox="0 0 620 220" role="img" aria-label={`Interactive ${kind} chemical reaction simulation`}>
      {kind === 'change' && <>
        <rect x="115" y="50" width="390" height="105" rx="16" fill={values.change < 2 ? '#eef6ff' : '#fff1e9'} stroke={values.change < 2 ? '#7ea2c8' : '#d58a70'} strokeWidth="4"/>
        <text x="310" y="92" textAnchor="middle" className="svg-formula">{changed[values.change][0]}</text>
        <text x="310" y="128" textAnchor="middle" className="svg-small">{changed[values.change][1]}</text>
        <text x="310" y="195" textAnchor="middle" className="svg-note">{values.change < 2 ? 'No new substance' : 'New substance(s) form'}</text>
      </>}
      {kind === 'reactants' && <>
        <rect x="45" y="48" width="225" height="120" rx="14" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/><rect x="350" y="48" width="225" height="120" rx="14" fill="#eff8f1" stroke="#79a889" strokeWidth="3"/>
        <text x="157" y="86" textAnchor="middle" className="svg-small">REACTANTS</text><text x="157" y="122" textAnchor="middle" className="svg-formula">{reactions[values.reaction].formula.split(' → ')[0]}</text>
        <text x="462" y="86" textAnchor="middle" className="svg-small">PRODUCTS</text><text x="462" y="122" textAnchor="middle" className="svg-formula">{reactions[values.reaction].formula.split(' → ')[1]}</text>
        <path d="M280 108h60" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <text x="310" y="201" textAnchor="middle" className="svg-small">Atoms are conserved and rearranged</text>
      </>}
      {kind === 'equation' && <>
        <text x="310" y="48" textAnchor="middle" className="svg-small">{values.format ? 'CHEMICAL EQUATION' : 'WORD EQUATION'}</text>
        <rect x="40" y="65" width="540" height="90" rx="16" fill={values.format ? '#eff8f1' : '#eef6ff'} stroke={values.format ? '#79a889' : '#7ea2c8'} strokeWidth="3"/>
        <text x="310" y="120" textAnchor="middle" className="svg-formula" fontSize={values.format === 2 ? 15 : 20}>{values.format === 0 ? reactions[2].word : values.format === 2 ? 'Zn(s) + CuSO₄(aq) → ZnSO₄(aq) + Cu(s)' : reactions[2].formula}</text>
        <text x="310" y="195" textAnchor="middle" className="svg-small">Reactants → products · state symbols add more information</text>
      </>}
      {kind === 'balance' && <>
        <text x="310" y="38" textAnchor="middle" className="svg-formula">{values.hydrogen}H₂ + {values.oxygen}O₂ → {values.water}H₂O</text>
        <rect x="78" y="60" width="210" height="90" rx="12" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/><rect x="332" y="60" width="210" height="90" rx="12" fill="#eff8f1" stroke="#79a889" strokeWidth="3"/>
        <text x="183" y="91" textAnchor="middle" className="svg-small">LEFT · REACTANTS</text><text x="183" y="126" textAnchor="middle" className="svg-formula">H {hydrogenLeft} · O {oxygenLeft}</text>
        <text x="437" y="91" textAnchor="middle" className="svg-small">RIGHT · PRODUCTS</text><text x="437" y="126" textAnchor="middle" className="svg-formula">H {hydrogenRight} · O {oxygenRight}</text>
        <text x="310" y="190" textAnchor="middle" className="svg-note">{balanced ? '✓ Balanced: every atom matches' : 'Not balanced yet: adjust coefficients'}</text>
      </>}
      {kind === 'combination' && <>
        {Array.from({length:values.batches},(_,i)=><g key={i}><circle cx={100+i*26} cy="102" r="12" fill="#d68168"/><circle cx={100+i*26} cy="132" r="12" fill="#83a6d2"/><path d={`M${100+i*26} 148v24`} stroke="#695ac8" strokeWidth="3"/></g>)}
        <text x="310" y="74" textAnchor="middle" className="svg-small">A + B</text>
        <rect x="365" y="88" width="175" height="75" rx="14" fill="#f4f3fc" stroke="#8c7ed0" strokeWidth="3"/>
        <text x="452" y="132" textAnchor="middle" className="svg-formula">{values.batches} × AB</text>
        <path d="M270 120h80" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <text x="310" y="198" textAnchor="middle" className="svg-small">{values.batches} product groups made from joined reactants</text>
      </>}
      {kind === 'decomposition' && <>
        <rect x="65" y="65" width="155" height="90" rx="14" fill="#fff2d6" stroke="#c49a46" strokeWidth="3"/>
        <text x="142" y="105" textAnchor="middle" className="svg-formula">CaCO₃</text><text x="142" y="135" textAnchor="middle" className="svg-small">remaining: {100-values.energy}%</text>
        <path d="M230 110h70" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <rect x="315" y="64" width="230" height="93" rx="14" fill="#eff8f1" stroke="#79a889" strokeWidth="3"/>
        <text x="430" y="103" textAnchor="middle" className="svg-formula">{values.energy}% → CaO + CO₂</text><text x="430" y="135" textAnchor="middle" className="svg-small">illustrative conversion</text>
        <text x="310" y="196" textAnchor="middle" className="svg-small">Heat-driven model · energy amount is illustrative, not measured</text>
      </>}
      {kind === 'displacement' && <>
        <rect x="65" y="54" width="490" height="105" rx="16" fill={metalChoice.reactive ? '#eff8f1' : '#fff3eb'} stroke={metalChoice.reactive ? '#79a889' : '#d99a86'} strokeWidth="3"/>
        <text x="310" y="95" textAnchor="middle" className="svg-formula">{metalChoice.equation}</text>
        <text x="310" y="132" textAnchor="middle" className="svg-small">{metalChoice.reactive ? `${metalChoice.name} replaces copper` : 'No replacement: copper cannot displace itself'}</text>
        <text x="310" y="194" textAnchor="middle" className="svg-note">Reactivity decides whether displacement can happen</text>
      </>}
      {kind === 'double' && <>
        <rect x="75" y="50" width="470" height="105" rx="16" fill="#f4f7fc" stroke="#96a3b8" strokeWidth="3"/>
        <text x="310" y="87" textAnchor="middle" className="svg-small">BaCl₂ + Na₂SO₄ → BaSO₄↓ + 2NaCl</text>
        {Array.from({length:Math.round(values.mixing/10)},(_,i)=><circle key={i} cx={260+(i%5)*24} cy={111+Math.floor(i/5)*17} r="7" fill="#9ba0ae"/>)}
        <text x="310" y="195" textAnchor="middle" className="svg-note">{values.mixing}% mixed · grey dots represent precipitate forming</text>
      </>}
      {kind === 'energy' && <>
        <circle cx="310" cy="108" r="42" fill={values.heatType ? '#d9eaff' : '#ffe3c3'} stroke={values.heatType ? '#729ac2' : '#d28a48'} strokeWidth="4"/>
        <text x="310" y="113" textAnchor="middle" className="svg-small">reaction</text>
        <path d={values.heatType ? 'M245 108H170' : 'M375 108H450'} stroke={values.heatType ? '#628fc1' : '#e18c45'} strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <text x="140" y="155" textAnchor="middle" className="svg-small">{values.heatType ? 'heat absorbed' : 'surroundings warm'}</text>
        <text x="480" y="155" textAnchor="middle" className="svg-small">{values.heatType ? 'surroundings cool' : 'heat released'}</text>
        <text x="310" y="195" textAnchor="middle" className="svg-formula">{values.heatType ? 'Endothermic' : 'Exothermic'}</text>
      </>}
      {kind === 'rate' && <>
        <rect x="75" y="53" width="470" height="105" rx="16" fill="#f3f7fc" stroke="#94a1b6" strokeWidth="3"/>
        {Array.from({length:Math.min(18,Math.round(relativeRate))},(_,i)=><circle key={i} cx={105+(i*61)%410} cy={78+(i*43)%65} r={i%2?7:10} fill={i%2?'#7ea2c8':'#d48c68'}/>)}
        <text x="310" y="193" textAnchor="middle" className="svg-formula">Relative reaction rate: {relativeRate.toFixed(1)} units</text>
      </>}
      {kind === 'catalyst' && <>
        <rect x="80" y="55" width="205" height="100" rx="14" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <rect x="335" y="55" width="205" height="100" rx="14" fill="#eff8f1" stroke="#79a889" strokeWidth="3"/>
        <text x="182" y="98" textAnchor="middle" className="svg-formula">H₂O₂</text><text x="182" y="130" textAnchor="middle" className="svg-small">{values.catalyst ? 'reacts faster' : 'reacts slowly'}</text>
        <text x="437" y="98" textAnchor="middle" className="svg-formula">H₂O + O₂</text><text x="437" y="130" textAnchor="middle" className="svg-small">{values.catalyst ? 'MnO₂ still present' : 'no MnO₂ added'}</text>
        <path d="M295 105h31" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <text x="310" y="195" textAnchor="middle" className="svg-note">Catalyst helps; it is not used up</text>
      </>}
      {kind === 'oxidation' && <>
        <circle cx="190" cy="103" r="36" fill="#d9dce4" stroke="#8993a6" strokeWidth="3"/><text x="190" y="110" textAnchor="middle" className="svg-formula">Mg</text>
        {values.oxygenSupply > 0 && <><circle cx="295" cy="103" r="24" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/><circle cx="345" cy="103" r="24" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/></>}
        <path d="M390 105h64" stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <circle cx="495" cy="91" r="32" fill="#d9dce4" stroke="#8993a6" strokeWidth="3"/><circle cx="520" cy="121" r="22" fill="#83a6d2" stroke="#57769c" strokeWidth="3"/>
        <text x="310" y="177" textAnchor="middle" className="svg-formula">2Mg + O₂ → 2MgO</text>
        <text x="310" y="204" textAnchor="middle" className="svg-small">{values.oxygenSupply ? 'Oxygen available: magnesium is oxidized' : 'No oxygen in this model: product cannot form'}</text>
      </>}
      {kind === 'redox' && <>
        <rect x="60" y="53" width="220" height="108" rx="14" fill="#fff0e8" stroke="#d58a70" strokeWidth="3"/><rect x="340" y="53" width="220" height="108" rx="14" fill="#eef6ff" stroke="#7ea2c8" strokeWidth="3"/>
        <text x="170" y="94" textAnchor="middle" className="svg-formula">CuO + H₂</text><text x="170" y="130" textAnchor="middle" className="svg-small">reactants</text>
        <text x="450" y="94" textAnchor="middle" className="svg-formula">Cu + H₂O</text><text x="450" y="130" textAnchor="middle" className="svg-small">products</text>
        <path d={`M${280 + values.redoxProgress*0.6} 105h28`} stroke="#695ac8" strokeWidth="5" markerEnd="url(#reaction-arrow)"/>
        <text x="310" y="193" textAnchor="middle" className="svg-note">{values.redoxProgress}% progress · reduction and oxidation together</text>
      </>}
      {kind === 'corrosion' && <>
        <rect x="80" y="56" width="460" height="99" rx="16" fill="#f6f8fc" stroke="#aab4c6" strokeWidth="3"/>
        <line x1="310" y1="75" x2="310" y2="135" stroke={rustRisk>20?'#b9654b':'#9da8b7'} strokeWidth={8+Math.round(rustRisk/15)} strokeLinecap="round"/>
        <text x="310" y="188" textAnchor="middle" className="svg-formula">Rust-risk indicator: {rustRisk}/100</text>
        <text x="310" y="210" textAnchor="middle" className="svg-small">Illustrative model; both air and water are needed</text>
      </>}
      {kind === 'rancidity' && <>
        <rect x="100" y="53" width="420" height="105" rx="18" fill={rancidityRisk>50?'#fff0e8':'#eff8f1'} stroke={rancidityRisk>50?'#d58a70':'#79a889'} strokeWidth="3"/>
        <text x="310" y="96" textAnchor="middle" className="svg-formula">{rancidityRisk>50?'Faster oxidation':'Slower oxidation'}</text>
        <text x="310" y="130" textAnchor="middle" className="svg-small">Oxygen {values.foodAir}% · light {values.light}% · warmth {values.warmth}%</text>
        <text x="310" y="195" textAnchor="middle" className="svg-note">Lower exposure helps keep oily food fresh longer</text>
      </>}
      <defs><marker id="reaction-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#695ac8"/></marker></defs>
    </svg>
  )
}

const heatDefaults = {
  hotMass: 1, hotTemp: 80, coldMass: 1, coldTemp: 20,
  curveMass: 0.25, curvePower: 800, curveTime: 600,
  latentMass: 0.5, latentPhase: 0,
  specificMaterial: 0, specificMass: 2, specificEnergy: 100000, initialTemp: 20,
  hotCopperMass: 100, hotCopperTemp: 100, waterMass: 195, waterTemp: 20, cupMass: 50,
  transferMode: 0, transferMaterial: 0, transferArea: 0.05, transferLength: 0.02,
  transferDeltaT: 50, convectionH: 10, emissivity: 0.9, radiantHot: 100, radiantAmbient: 20,
  pressureMPa: 2, waterTemperature: 4,
  hopeInitial: 10, hopeRate: 0.8, hopeTime: 8,
  airTemperature: 20, relativeHumidity: 60, surfaceTemperature: 12,
}

function getHeatMetrics(values) {
  const heatHotCapacity = values.hotMass * 4.18
  const heatColdCapacity = values.coldMass * 4.18
  const equilibriumTemperature = (heatHotCapacity * values.hotTemp + heatColdCapacity * values.coldTemp) / (heatHotCapacity + heatColdCapacity)
  const heatLostKJ = heatHotCapacity * (values.hotTemp - equilibriumTemperature)
  const heatGainedKJ = heatColdCapacity * (equilibriumTemperature - values.coldTemp)

  const fusionJ = values.curveMass * 334000
  const warmingWaterJ = values.curveMass * 4186 * 100
  const vaporizationJ = values.curveMass * 2256000
  const suppliedJ = values.curvePower * values.curveTime
  const vaporTotalJ = fusionJ + warmingWaterJ + vaporizationJ
  let curveStage
  let curveTemperature
  let curveProgressX
  let curveProgressY
  const xStart = 80
  const xFusionEnd = 80 + 460 * fusionJ / vaporTotalJ
  const xWarmingEnd = xFusionEnd + 460 * warmingWaterJ / vaporTotalJ
  if (suppliedJ < fusionJ) {
    curveStage = 'melting at 0°C'
    curveTemperature = 0
    curveProgressX = xStart + (xFusionEnd - xStart) * suppliedJ / fusionJ
    curveProgressY = 175
  } else if (suppliedJ < fusionJ + warmingWaterJ) {
    curveStage = 'liquid water warming'
    curveTemperature = (suppliedJ - fusionJ) / (values.curveMass * 4186)
    curveProgressX = xFusionEnd + (xWarmingEnd - xFusionEnd) * (suppliedJ - fusionJ) / warmingWaterJ
    curveProgressY = 175 - 120 * curveTemperature / 100
  } else if (suppliedJ < vaporTotalJ) {
    curveStage = 'boiling at 100°C'
    curveTemperature = 100
    curveProgressX = xWarmingEnd + (540 - xWarmingEnd) * (suppliedJ - fusionJ - warmingWaterJ) / vaporizationJ
    curveProgressY = 55
  } else {
    curveStage = 'all water has vaporized'
    curveTemperature = 100
    curveProgressX = 540
    curveProgressY = 55
  }
  const phaseEnergyJ = values.latentMass * (values.latentPhase ? 2256000 : 334000)
  const specificHeats = [4186, 385, 450, 900, 128]
  const materialNames = ['Water', 'Copper', 'Iron', 'Aluminium', 'Lead']
  const specificHeat = specificHeats[values.specificMaterial]
  const specificTemperatureChange = values.specificEnergy / (values.specificMass * specificHeat)
  const specificFinalTemperature = values.initialTemp + specificTemperatureChange
  const hotCopperCapacity = values.hotCopperMass * 0.1
  const waterCapacity = values.waterMass
  const cupCapacity = values.cupMass * 0.1
  const finalMixTemperature = (
    hotCopperCapacity * values.hotCopperTemp +
    (waterCapacity + cupCapacity) * values.waterTemp
  ) / (hotCopperCapacity + waterCapacity + cupCapacity)
  const calorimeterHeatLost = hotCopperCapacity * (values.hotCopperTemp - finalMixTemperature)
  const calorimeterHeatGained = (waterCapacity + cupCapacity) * (finalMixTemperature - values.waterTemp)

  const conductivity = [0.12, 1, 400][values.transferMaterial]
  const conductionRate = conductivity * values.transferArea * values.transferDeltaT / values.transferLength
  const convectionRate = values.convectionH * values.transferArea * values.transferDeltaT
  const stefanBoltzmann = 5.67e-8
  const radiationRate = values.emissivity * stefanBoltzmann * values.transferArea * (
    (values.radiantHot + 273.15) ** 4 - (values.radiantAmbient + 273.15) ** 4
  )
  const transferRate = [conductionRate, convectionRate, radiationRate][values.transferMode]
  const meltingPointShift = -0.074 * values.pressureMPa
  const liquidDensity = 1000 - 0.008 * (values.waterTemperature - 4) ** 2
  const oneKgWaterVolume = 1000 / liquidDensity
  const timeToFour = Math.max(0, (values.hopeInitial - 4) / values.hopeRate)
  const lowerHopeTemperature = Math.max(4, values.hopeInitial - values.hopeRate * values.hopeTime)
  const upperHopeTemperature = values.hopeTime < timeToFour
    ? Math.max(4, values.hopeInitial - values.hopeRate * values.hopeTime * 0.35)
    : Math.max(0, 4 - values.hopeRate * (values.hopeTime - timeToFour) * 0.65)

  const saturationExponent = 17.62 * values.airTemperature / (243.12 + values.airTemperature)
  const gamma = Math.log(values.relativeHumidity / 100) + saturationExponent
  const dewPoint = 243.12 * gamma / (17.62 - gamma)
  const condensation = values.surfaceTemperature <= dewPoint

  return {
    equilibriumTemperature, heatLostKJ, heatGainedKJ,
    fusionJ, warmingWaterJ, vaporizationJ, suppliedJ, vaporTotalJ,
    curveStage, curveTemperature, curveProgressX, curveProgressY,
    phaseEnergyJ, specificHeats, materialNames, specificHeat,
    specificTemperatureChange, specificFinalTemperature,
    finalMixTemperature, calorimeterHeatLost, calorimeterHeatGained,
    transferRate, conductivity, meltingPointShift, liquidDensity, oneKgWaterVolume,
    upperHopeTemperature, lowerHopeTemperature, dewPoint, condensation,
  }
}

function HeatVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-heat')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'Heat and temperature are not the same', kind: 'heat-flow', body: 'Temperature tells how hot or cold something is. Heat is energy transferred from a warmer object to a cooler one because of a temperature difference.', how: 'In an insulated pair of objects, energy flows from hot to cold until both reach the same final temperature.', why: 'A tiny hot object can have a higher temperature than a huge warm object, but contain less total thermal energy.', example: 'A cup of hot tea can warm a cool spoon. Heat moves into the spoon; the tea’s temperature falls slightly.', formula: 'Heat lost = heat gained (ideal insulated system)', question: 'Heat moves naturally from…', choices: ['Hotter to colder', 'Colder to hotter', 'Lower mass to higher mass'], correct: 0 },
    { title: 'Read the heating curve of water', kind: 'curve', body: 'When ice is heated, its temperature stays near 0°C while it melts. Water then warms to 100°C; while it boils, the temperature stays near 100°C.', how: 'Track energy added against temperature. Flat sections show energy changing the state; sloping sections show temperature changing within a state.', why: 'A temperature plateau does not mean heating stopped: energy is being used for the phase change.', example: 'At normal atmospheric pressure, melting and boiling water can absorb energy without a temperature rise during each change.', formula: 'Energy supplied = power × time', question: 'What does a flat part of a heating curve show?', choices: ['A phase change at nearly constant temperature', 'The heater has no energy', 'The water disappeared instantly'], correct: 0 },
    { title: 'Latent heat changes the state', kind: 'latent', body: 'Latent heat is energy absorbed or released during a change of state without a temperature change at that moment.', how: 'Multiply the mass by the substance’s specific latent heat. Melting/freezing uses latent heat of fusion; boiling/condensing uses latent heat of vaporization.', why: 'It explains why melting a little ice or boiling water takes substantial energy.', example: 'Melting 0.5 kg of ice needs about 0.5 × 334 = 167 kJ, without warming it above its melting point.', formula: 'Q = mL', question: 'During melting at its melting point, the material’s temperature…', choices: ['Stays nearly constant', 'Always doubles', 'Falls to absolute zero'], correct: 0 },
    { title: 'Specific heat: materials warm differently', kind: 'specific', body: 'Specific heat capacity is the energy needed to raise the temperature of 1 kg of a substance by 1°C.', how: 'Use Q = mcΔT. For the same mass and energy, a larger specific heat means a smaller temperature rise.', why: 'It explains why water warms slowly and why equal hot metal spheres transfer different amounts of heat.', example: 'Adding 100 kJ to 2 kg of water gives ΔT ≈ 100,000 ÷ (2 × 4186) ≈ 12°C.', formula: 'Q = mcΔT · 1 cal = 4.18 J', question: 'If equal energy is given to equal masses, which warms less?', choices: ['The material with greater specific heat', 'The material with lower specific heat', 'They must warm equally'], correct: 0 },
    { title: 'Calorimetry: where did the heat go?', kind: 'calorimetry', body: 'A calorimeter helps measure heat exchange. In an insulated setup, heat lost by the hot object equals heat gained by the cooler water and the container.', how: 'Set heat lost equal to heat gained, include the calorimeter itself, then solve for the shared final temperature.', why: 'This lets scientists find an unknown temperature or specific heat from measurements.', example: 'A 100 g copper sphere at 100°C placed in 195 g of water at 20°C with a 50 g copper cup settles near 23.8°C in the textbook model.', formula: 'mₕcₕ(Tₕ−T𝒇) = m𝓌c𝓌(T𝒇−T𝓌) + m𝒸c𝒸(T𝒇−T𝓌)', question: 'In an ideal insulated calorimeter, heat lost by the hot object equals…', choices: ['Heat gained by cooler parts', 'Zero heat', 'The room’s temperature'], correct: 0 },
    { title: 'Three ways heat can travel', kind: 'transfer', body: 'Heat transfers by conduction, convection or radiation. Conduction moves energy through collisions in matter; convection moves warmer fluids; radiation travels as electromagnetic waves.', how: 'Compare the mechanisms: conduction needs material contact, convection needs moving fluid, and radiation can travel through a vacuum.', why: 'These ideas explain cooking, breezes, insulation and how the Sun warms Earth.', example: 'A metal spoon warms by conduction; warm air rises by convection; sunlight reaches Earth by radiation.', formula: 'Conduction: P≈kAΔT/L · Convection: P≈hAΔT · Radiation: P=εσA(T⁴−Tₐ⁴)', question: 'Which heat-transfer method can travel through empty space?', choices: ['Radiation', 'Conduction', 'Convection'], correct: 0 },
    { title: 'Regelation: pressure melts, release refreezes', kind: 'regelation', body: 'Regelation is the melting of ice under pressure and refreezing when that pressure is removed.', how: 'Pressure lowers ice’s melting point slightly. Water can form beneath pressure, then refreeze when the pressure is released.', why: 'It helps explain how a thin wire can pass through an ice block without splitting it in the classic demonstration.', example: 'Pressing two ice pieces together can let a thin surface layer melt and then refreeze, joining them.', formula: 'Near 0°C, pressure slightly lowers ice’s melting point', question: 'What happens when pressure on the ice is removed?', choices: ['The water can refreeze', 'The ice becomes metal', 'The pressure becomes heat'], correct: 0 },
    { title: 'Water is densest near 4°C', kind: 'anomalous', body: 'Most liquids contract when cooled. Water behaves unusually from 0°C to 4°C: it contracts as it warms and reaches maximum density near 4°C.', how: 'Below 4°C, cooling makes liquid water expand and become less dense, so it rises above denser water. Ice is less dense still and floats.', why: 'A lake can freeze at the top while deeper water stays near 4°C, helping aquatic life survive.', example: 'In winter, ice forms on the surface; the liquid water below is insulated by the floating ice layer.', formula: 'Maximum water density ≈ 4°C', question: 'At what temperature is liquid water densest?', choices: ['About 4°C', 'About 0°C', 'About 100°C'], correct: 0 },
    { title: 'Hope’s apparatus shows water layers move', kind: 'hope', body: 'Hope’s apparatus cools water around its middle. Water cooled toward 4°C becomes denser and sinks; water cooled below 4°C becomes less dense and rises.', how: 'Track temperatures above and below the cooling ring. The lower thermometer reaches about 4°C first; colder water then rises and cools the upper region toward 0°C.', why: 'This demonstrates how water’s unusual density pattern causes convection and protects deeper lake water in winter.', example: 'The top of a pond can reach 0°C and freeze while deeper water remains closer to 4°C.', formula: 'Cooling to 4°C → denser, sinks · Below 4°C → less dense, rises', question: 'Why does water cooled below 4°C rise?', choices: ['It becomes less dense', 'It becomes heavier than all water', 'It stops being water'], correct: 0 },
    { title: 'Humidity and the dew point', kind: 'humidity', body: 'Humidity describes water vapour in air. Relative humidity compares the vapour present with the maximum the air could hold at that temperature.', how: 'Cool moist air: relative humidity rises. At the dew point, it reaches 100%, and extra vapour can condense into droplets.', why: 'It explains dew on grass, droplets on a cold bottle and why weather can feel humid.', example: 'If a cold bottle’s surface is below the dew point of the surrounding air, water droplets form outside it.', formula: 'RH = actual vapour ÷ saturation vapour × 100%', question: 'What is the relative humidity at the dew point?', choices: ['100%', '50%', '0%'], correct: 0 },
  ]
  const currentPage = pages[page]
  const metrics = getHeatMetrics(heatDefaults)
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${currentPage.title}. ${currentPage.body} How? ${currentPage.how} Example: ${currentPage.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.84
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = (choiceIndex) => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === currentPage.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-heat', JSON.stringify(next))
    }
  }
  const movePage = (next) => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book heat-book">
      <div className="visual-top"><span>CHAPTER 05 · ADVANCED MODEL {page + 1} · {currentPage.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{currentPage.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><HeatDiagram kind={currentPage.kind} values={heatDefaults} metrics={metrics} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Let us investigate!</span>
          <p>{currentPage.body}</p>
          <div className="picture-why"><b>How it works</b><p>{currentPage.how}</p></div>
          <div className="picture-example"><b>Worked example</b><p>{currentPage.example}</p></div>
          <div className="picture-formula"><b>Key relationship</b><code>{currentPage.formula}</code></div>
          <div className="picture-why"><b>Why it matters</b><p>{currentPage.why}</p></div>
        </aside>
      </div>
      <AdvancedHeatSimulation key={currentPage.kind} kind={currentPage.kind} />
      <section className="mini-check">
        <div className="mini-mascot">🌡️</div>
        <div className="mini-question">
          <span>QUICK CHECK · MODEL {page + 1}</span><b>{currentPage.question}</b>
          <div className="mini-options">{currentPage.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === currentPage.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === currentPage.correct ? 'mini-right' : 'mini-wrong'}>{answer === currentPage.correct ? 'Correct! You earned a star.' : `Review the model: ${currentPage.choices[currentPage.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous model</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open model ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next model →</button>
      </div>
    </div>
  )
}

function AdvancedHeatSimulation({ kind }) {
  const [values, setValues] = useState(heatDefaults)
  const set = (key, value) => setValues(old => ({ ...old, [key]: Number(value) }))
  const reset = () => setValues(heatDefaults)
  const metrics = getHeatMetrics(values)
  const titles = {
    'heat-flow': 'Two-body thermal equilibrium',
    curve: 'Power-controlled heating curve',
    latent: 'Phase-change energy calculator',
    specific: 'Specific heat and temperature rise',
    calorimetry: 'Insulated calorimeter solver',
    transfer: 'Compare heat-transfer rates',
    regelation: 'Pressure shift at the ice boundary',
    anomalous: 'Water density around 4°C',
    hope: 'Hope’s-apparatus layer model',
    humidity: 'Relative humidity and dew point',
  }
  const range = (label, key, min, max, step = 1, display = value => String(value)) => (
    <HeatRange key={key} label={label} value={values[key]} min={min} max={max} step={step} onChange={value => set(key, value)} display={display(values[key])} />
  )

  return (
    <section className="concept-simulation heat-simulation">
      <div className="simulation-head"><div><span>ADVANCED INTERACTIVE MODEL</span><h3>{titles[kind]}</h3></div><span className="simulation-badge">CHAPTER 5</span></div>
      <div className="simulation-stage"><HeatDiagram kind={kind} values={values} metrics={metrics} /></div>
      <div className="simulation-controls">
        {kind === 'heat-flow' && <>
          {range('Hot water mass', 'hotMass', 0.1, 3, 0.1, v => `${v.toFixed(1)} kg`)}
          {range('Hot water temperature', 'hotTemp', 30, 100, 1, v => `${v}°C`)}
          {range('Cool water mass', 'coldMass', 0.1, 3, 0.1, v => `${v.toFixed(1)} kg`)}
          {range('Cool water temperature', 'coldTemp', 0, 29, 1, v => `${v}°C`)}
          <p>Final equilibrium ≈ {metrics.equilibriumTemperature.toFixed(1)}°C · heat lost {metrics.heatLostKJ.toFixed(1)} kJ / gained {metrics.heatGainedKJ.toFixed(1)} kJ.</p>
        </>}
        {kind === 'curve' && <>
          {range('Ice sample mass', 'curveMass', 0.1, 1, 0.05, v => `${v.toFixed(2)} kg`)}
          {range('Heater power', 'curvePower', 200, 3000, 100, v => `${v} W`)}
          {range('Heating time', 'curveTime', 0, 3600, 30, v => `${v} s`)}
          <p>Energy supplied: {(metrics.suppliedJ / 1000).toFixed(1)} kJ · current stage: {metrics.curveStage} · model temperature: {metrics.curveTemperature.toFixed(1)}°C.</p>
        </>}
        {kind === 'latent' && <>
          {range('Phase change', 'latentPhase', 0, 1, 1, v => v ? 'Boiling / condensation' : 'Melting / freezing')}
          {range('Water mass', 'latentMass', 0.1, 5, 0.1, v => `${v.toFixed(1)} kg`)}
          <p>Energy for this phase change: {(metrics.phaseEnergyJ / 1000).toFixed(1)} kJ. Melting uses 334 kJ/kg; vaporization uses 2256 kJ/kg.</p>
        </>}
        {kind === 'specific' && <>
          {range('Material', 'specificMaterial', 0, 4, 1, v => `${metrics.materialNames[v]} · ${metrics.specificHeats[v]} J/(kg·°C)`)}
          {range('Mass', 'specificMass', 0.1, 10, 0.1, v => `${v.toFixed(1)} kg`)}
          {range('Energy supplied', 'specificEnergy', 1000, 200000, 1000, v => `${(v / 1000).toFixed(0)} kJ`)}
          {range('Starting temperature', 'initialTemp', 0, 80, 1, v => `${v}°C`)}
          <p>ΔT = Q/(mc) = {metrics.specificTemperatureChange.toFixed(2)}°C · ideal final temperature ≈ {metrics.specificFinalTemperature.toFixed(1)}°C · Q = {((values.specificEnergy / 4.18) / 1000).toFixed(2)} kcal. Assumes no phase change or heat loss.</p>
        </>}
        {kind === 'calorimetry' && <>
          {range('Hot copper mass', 'hotCopperMass', 20, 200, 5, v => `${v} g`)}
          {range('Hot copper starting temperature', 'hotCopperTemp', 40, 100, 1, v => `${v}°C`)}
          {range('Water mass', 'waterMass', 50, 400, 5, v => `${v} g`)}
          {range('Water / cup starting temperature', 'waterTemp', 0, 40, 1, v => `${v}°C`)}
          {range('Copper cup mass', 'cupMass', 10, 100, 5, v => `${v} g`)}
          <p>Common final temperature: {metrics.finalMixTemperature.toFixed(2)}°C · heat lost {metrics.calorimeterHeatLost.toFixed(1)} cal / gained {metrics.calorimeterHeatGained.toFixed(1)} cal (ideal insulation).</p>
        </>}
        {kind === 'transfer' && <>
          {range('Transfer mechanism', 'transferMode', 0, 2, 1, v => ['Conduction through a solid', 'Convection to moving fluid', 'Thermal radiation'][v])}
          {range('Surface area', 'transferArea', 0.01, 0.1, 0.01, v => `${v.toFixed(2)} m²`)}
          {values.transferMode === 0 && <>
            {range('Solid material', 'transferMaterial', 0, 2, 1, v => ['Wood · k=0.12', 'Glass · k=1', 'Copper · k=400'][v] + ' W/(m·K)')}
            {range('Material thickness', 'transferLength', 0.01, 0.1, 0.01, v => `${v.toFixed(2)} m`)}
            {range('Temperature difference', 'transferDeltaT', 5, 100, 5, v => `${v} K`)}
          </>}
          {values.transferMode === 1 && <>
            {range('Convection coefficient h', 'convectionH', 5, 100, 5, v => `${v} W/(m²·K)`)}
            {range('Temperature difference', 'transferDeltaT', 5, 100, 5, v => `${v} K`)}
          </>}
          {values.transferMode === 2 && <>
            {range('Surface emissivity ε', 'emissivity', 0.1, 1, 0.1, v => v.toFixed(1))}
            {range('Hot surface temperature', 'radiantHot', 20, 200, 5, v => `${v}°C`)}
            {range('Surroundings temperature', 'radiantAmbient', 0, 100, 5, v => `${v}°C`)}
          </>}
          <p>Estimated transfer rate: {metrics.transferRate.toFixed(2)} W. Idealized model; actual rates depend on shape, surface and flow conditions.</p>
        </>}
        {kind === 'regelation' && <>
          {range('Pressure on ice', 'pressureMPa', 0, 5, 0.1, v => `${v.toFixed(1)} MPa`)}
          <p>Approximate melting-point shift near 0°C: {metrics.meltingPointShift.toFixed(2)}°C. Release the pressure and the thin water layer can refreeze.</p>
        </>}
        {kind === 'anomalous' && <>
          {range('Liquid water temperature', 'waterTemperature', 0, 10, 0.5, v => `${v.toFixed(1)}°C`)}
          <p>Approximate density: {metrics.liquidDensity.toFixed(3)} kg/m³ · volume of 1 kg: {metrics.oneKgWaterVolume.toFixed(5)} L · maximum density is near 4°C.</p>
        </>}
        {kind === 'hope' && <>
          {range('Starting water temperature', 'hopeInitial', 4, 10, 0.5, v => `${v.toFixed(1)}°C`)}
          {range('Cooling rate in model', 'hopeRate', 0.2, 1.5, 0.1, v => `${v.toFixed(1)}°C/min`)}
          {range('Elapsed time', 'hopeTime', 0, 15, 0.5, v => `${v.toFixed(1)} min`)}
          <p>Upper thermometer ≈ {metrics.upperHopeTemperature.toFixed(1)}°C · lower ≈ {metrics.lowerHopeTemperature.toFixed(1)}°C. This is a simplified illustration of the 4°C density-driven circulation.</p>
        </>}
        {kind === 'humidity' && <>
          {range('Air temperature', 'airTemperature', 0, 40, 1, v => `${v}°C`)}
          {range('Relative humidity', 'relativeHumidity', 10, 100, 1, v => `${v}%`)}
          {range('Cold surface temperature', 'surfaceTemperature', -10, 40, 1, v => `${v}°C`)}
          <p>Estimated dew point: {metrics.dewPoint.toFixed(1)}°C · {metrics.condensation ? 'surface is at/below dew point: condensation can form.' : 'surface is above dew point: no condensation in this model.'}</p>
        </>}
        <button className="simulation-reset" onClick={reset}>Reset model</button>
      </div>
    </section>
  )
}

function HeatRange({ label, value, min, max, step, onChange, display }) {
  return <label><span><b>{label}</b><em>{display}</em></span><input type="range" min={min} max={max} step={step} value={value} onChange={event => onChange(Number(event.target.value))} /></label>
}

function HeatDiagram({ kind, values = heatDefaults, metrics = getHeatMetrics(heatDefaults) }) {
  const curvePath = `M80 175H${80 + 460 * metrics.fusionJ / metrics.vaporTotalJ}L${80 + 460 * (metrics.fusionJ + metrics.warmingWaterJ) / metrics.vaporTotalJ} 55H540`
  const selectedMode = ['Conduction', 'Convection', 'Radiation'][values.transferMode]
  const waterDensityPoints = Array.from({ length: 11 }, (_, temperature) =>
    `${100 + temperature * 43},${55 + ((temperature - 4) ** 2) * 1.8}`
  ).join(' ')
  const selectedDensityY = 55 + ((values.waterTemperature - 4) ** 2) * 1.8

  return (
    <svg viewBox="0 0 620 220" role="img" aria-label={`Advanced ${kind} heat simulation diagram`}>
      {kind === 'heat-flow' && <>
        <rect x="64" y="52" width="492" height="118" rx="18" fill="#fbfcff" stroke="#9ba6b7" strokeWidth="3"/>
        <rect x="103" y="82" width="112" height="62" rx="10" fill="#f3a277" stroke="#c66d50" strokeWidth="3"/>
        <rect x="405" y="82" width="112" height="62" rx="10" fill="#8ac4dc" stroke="#4f92ad" strokeWidth="3"/>
        <text x="159" y="108" textAnchor="middle" className="svg-formula">{values.hotTemp}°C</text><text x="159" y="133" textAnchor="middle" className="svg-small">{values.hotMass.toFixed(1)} kg · hot</text>
        <text x="461" y="108" textAnchor="middle" className="svg-formula">{values.coldTemp}°C</text><text x="461" y="133" textAnchor="middle" className="svg-small">{values.coldMass.toFixed(1)} kg · cool</text>
        <path d="M230 111H385" stroke="#6958bd" strokeWidth="5" markerEnd="url(#heat-arrow)"/><text x="310" y="95" textAnchor="middle" className="svg-small">heat energy</text>
        <text x="310" y="202" textAnchor="middle" className="svg-formula">Equilibrium ≈ {metrics.equilibriumTemperature.toFixed(1)}°C</text>
      </>}
      {kind === 'curve' && <>
        <path d="M80 175V48M80 175H555" fill="none" stroke="#8995a8" strokeWidth="3"/>
        <path d={curvePath} fill="none" stroke="#d66e4f" strokeWidth="5"/>
        <circle cx={metrics.curveProgressX} cy={metrics.curveProgressY} r="9" fill="#6958bd" stroke="#fff" strokeWidth="3"/>
        <text x="310" y="26" textAnchor="middle" className="svg-note">Temperature (°C)</text><text x="535" y="200" className="svg-small">energy added →</text>
        <text x="90" y="169" className="svg-small">0°</text><text x="91" y="55" className="svg-small">100°</text>
        <text x="310" y="215" textAnchor="middle" className="svg-small">{metrics.curveStage} · {metrics.curveTemperature.toFixed(1)}°C</text>
      </>}
      {kind === 'latent' && <>
        <text x="310" y="45" textAnchor="middle" className="svg-note">{values.latentPhase?'Vaporization / condensation':'Fusion / freezing'}</text>
        <rect x="88" y="79" width="444" height="70" rx="16" fill="#f2f5fb" stroke="#aab4c6" strokeWidth="3"/>
        <rect x="90" y="81" width={442*values.latentMass/5} height="66" rx="14" fill={values.latentPhase?'#ffc181':'#9ed0e6'} opacity=".9"/>
        <text x="310" y="120" textAnchor="middle" className="svg-formula">Q = mL = {(metrics.phaseEnergyJ/1000).toFixed(1)} kJ</text>
        <text x="310" y="190" textAnchor="middle" className="svg-small">{values.latentMass.toFixed(1)} kg · {values.latentPhase?'2256 kJ/kg':'334 kJ/kg'} · temperature stays near phase-change point</text>
      </>}
      {kind === 'specific' && <>
        <rect x="95" y="53" width="430" height="115" rx="16" fill="#fbfcff" stroke="#aab4c6" strokeWidth="3"/>
        <path d="M180 144V79M169 144h22M174 127h12M174 108h12M174 89h12" stroke="#d66e4f" strokeWidth="4"/>
        <circle cx="180" cy="151" r="13" fill="#e07c5f"/><rect x="280" y="91" width="180" height="44" rx="10" fill="#eef5fc" stroke="#8ba8c7" strokeWidth="2"/>
        <text x="370" y="119" textAnchor="middle" className="svg-formula">{metrics.materialNames[values.specificMaterial]} · c={metrics.specificHeat}</text>
        <text x="310" y="198" textAnchor="middle" className="svg-small">Q={values.specificEnergy.toLocaleString()} J · ΔT={metrics.specificTemperatureChange.toFixed(1)}°C</text>
      </>}
      {kind === 'calorimetry' && <>
        <rect x="90" y="48" width="440" height="122" rx="16" fill="#f4f8fc" stroke="#9ba6b7" strokeWidth="3"/>
        <path d="M145 83h135v61q0 12-10 12H155q-10 0-10-12z" fill="#8ac4dc" stroke="#4f92ad" strokeWidth="3"/>
        <circle cx="211" cy="79" r="20" fill="#c47a52" stroke="#8c543b" strokeWidth="3"/>
        <path d="M120 45v138M500 45v138M120 45H500M120 183H500" fill="none" stroke="#aab4c6" strokeWidth="3"/>
        <text x="211" y="84" textAnchor="middle" className="svg-small">Cu</text><text x="211" y="128" textAnchor="middle" className="svg-small">water</text>
        <text x="390" y="100" textAnchor="middle" className="svg-formula">T final</text><text x="390" y="133" textAnchor="middle" className="svg-formula">{metrics.finalMixTemperature.toFixed(2)}°C</text>
        <text x="310" y="210" textAnchor="middle" className="svg-small">Heat lost {metrics.calorimeterHeatLost.toFixed(1)} cal = gained {metrics.calorimeterHeatGained.toFixed(1)} cal</text>
      </>}
      {kind === 'transfer' && <>
        <text x="310" y="33" textAnchor="middle" className="svg-note">{selectedMode} · estimated rate {metrics.transferRate.toFixed(1)} W</text>
        <rect x="220" y="72" width="180" height="88" rx="15" fill="#ffe4ca" stroke="#d88a55" strokeWidth="3"/>
        <text x="310" y="122" textAnchor="middle" className="svg-formula">warm → cool</text>
        {values.transferMode===0 && <><path d="M90 95H214M90 120H214M90 145H214" stroke="#d87558" strokeWidth="5" markerEnd="url(#heat-arrow)"/><text x="145" y="72" textAnchor="middle" className="svg-small">solid contact</text></>}
        {values.transferMode===1 && <><path d="M125 154Q80 108 125 73M175 154Q130 108 175 73" fill="none" stroke="#5b9ab2" strokeWidth="5" markerEnd="url(#heat-arrow)"/><text x="130" y="190" textAnchor="middle" className="svg-small">moving fluid</text></>}
        {values.transferMode===2 && <><path d="M420 90Q480 70 535 90M420 115Q480 95 535 115M420 140Q480 120 535 140" fill="none" stroke="#e09748" strokeWidth="4" strokeDasharray="7 5" markerEnd="url(#heat-arrow)"/><text x="485" y="170" textAnchor="middle" className="svg-small">electromagnetic waves</text></>}
        <text x="310" y="211" textAnchor="middle" className="svg-small">Different mechanism · same direction: hotter toward cooler</text>
      </>}
      {kind === 'regelation' && <>
        <rect x="95" y="80" width="430" height="90" rx="14" fill="#d9f0fb" stroke="#78a9c1" strokeWidth="3"/>
        <path d="M120 117H500" stroke="#555f70" strokeWidth="8"/><path d="M300 111q12 12 0 24" fill="none" stroke="#3b94bd" strokeWidth="5"/>
        <path d="M300 111v-30" stroke="#d46f50" strokeWidth="4" markerEnd="url(#heat-arrow)"/>
        <text x="310" y="55" textAnchor="middle" className="svg-small">pressure {values.pressureMPa.toFixed(1)} MPa lowers local melting point</text>
        <text x="310" y="202" textAnchor="middle" className="svg-formula">Tm shift ≈ {metrics.meltingPointShift.toFixed(2)}°C · release → refreeze</text>
      </>}
      {kind === 'anomalous' && <>
        <path d="M85 170V55M85 170H545" fill="none" stroke="#8995a8" strokeWidth="3"/>
        <polyline points={waterDensityPoints} fill="none" stroke="#4e9bb8" strokeWidth="5"/>
        <circle cx={100+values.waterTemperature*43} cy={selectedDensityY} r="9" fill="#d86c54" stroke="#fff" strokeWidth="2"/>
        <path d="M100 165v10M272 165v10M530 165v10" stroke="#8995a8" strokeWidth="2"/>
        <text x="100" y="190" textAnchor="middle" className="svg-small">0°C</text>
        <text x="270" y="190" textAnchor="middle" className="svg-small">4°C · densest</text><text x="310" y="32" textAnchor="middle" className="svg-note">Liquid-water density (illustrative)</text>
        <text x="530" y="190" textAnchor="middle" className="svg-small">10°C</text>
        <text x="310" y="215" textAnchor="middle" className="svg-small">Temperature →</text>
      </>}
      {kind === 'hope' && <>
        <rect x="208" y="50" width="204" height="135" rx="26" fill="#edf8fd" stroke="#7ea9bc" strokeWidth="3"/>
        <rect x="192" y="100" width="236" height="40" rx="14" fill="#d3e2f5" stroke="#7d94b2" strokeWidth="2"/>
        {Array.from({length:6},(_,i)=><path key={i} d={`M${257+i*21} 91v-28`} stroke="#5b99b6" strokeWidth="3" markerEnd="url(#heat-arrow)"/>)}
        <circle cx="248" cy={55+(10-metrics.upperHopeTemperature)*10} r="9" fill="#d46f50"/><circle cx="372" cy={55+(10-metrics.lowerHopeTemperature)*10} r="9" fill="#4a8fad"/>
        <text x="250" y="202" textAnchor="middle" className="svg-small">upper {metrics.upperHopeTemperature.toFixed(1)}°C</text><text x="372" y="202" textAnchor="middle" className="svg-small">lower {metrics.lowerHopeTemperature.toFixed(1)}°C</text>
        <text x="310" y="32" textAnchor="middle" className="svg-note">Chilling ring · cooled water moves by density</text>
      </>}
      {kind === 'humidity' && <>
        <rect x="95" y="55" width="430" height="112" rx="16" fill={metrics.condensation?'#eaf6fb':'#f6f8fc'} stroke={metrics.condensation?'#6da4b9':'#aab4c6'} strokeWidth="3"/>
        <rect x="270" y="75" width="80" height="75" rx="12" fill="#d6e5f4" stroke="#7798bd" strokeWidth="3"/>
        {metrics.condensation && [0,1,2,3,4].map(i=><circle key={i} cx={280+i*15} cy={88+(i%2)*44} r="4" fill="#59a6c4"/>)}
        <text x="200" y="105" textAnchor="middle" className="svg-formula">{values.airTemperature}°C air</text>
        <text x="200" y="133" textAnchor="middle" className="svg-small">RH {values.relativeHumidity}%</text>
        <text x="405" y="105" textAnchor="middle" className="svg-formula">dew {metrics.dewPoint.toFixed(1)}°C</text>
        <text x="405" y="133" textAnchor="middle" className="svg-small">surface {values.surfaceTemperature}°C</text>
        <text x="310" y="202" textAnchor="middle" className="svg-note">{metrics.condensation?'Droplets can form':'No droplets in this model'}</text>
      </>}
      <defs>
        <marker id="heat-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6958bd"/></marker>
      </defs>
    </svg>
  )
}

const refractionDefaults = {
  incidentAngle: 45, incidentN: 1, refractedN: 1.5,
  snellAngle: 45, snellIndex: 1.5, measuredAngle: 28,
  indexMedium: 2, indexReference: 0, slabAngle: 45, slabIndex: 1.5, slabThickness: 10,
  starAltitude: 10, turbulence: 50, surfaceHeat: 70,
  prismAngle: 40, denseMedium: 1, tirAngle: 45, rainbowAngle: 41,
}

const opticalMedia = [
  { name: 'Air', n: 1.0003 },
  { name: 'Water', n: 1.333 },
  { name: 'Crown glass', n: 1.52 },
  { name: 'Diamond', n: 2.42 },
]

function getRefractionMetrics(values) {
  const radians = degrees => degrees * Math.PI / 180
  const degrees = value => value * 180 / Math.PI
  const clamp = value => Math.max(-1, Math.min(1, value))
  const boundarySine = values.incidentN / values.refractedN * Math.sin(radians(values.incidentAngle))
  const boundaryTir = Math.abs(boundarySine) > 1
  const refractedAngle = boundaryTir ? null : degrees(Math.asin(clamp(boundarySine)))
  const snellPrediction = degrees(Math.asin(clamp(Math.sin(radians(values.snellAngle)) / values.snellIndex)))
  const measuredRefractiveIndex = Math.sin(radians(values.snellAngle)) / Math.sin(radians(values.measuredAngle))
  const selectedMedium = opticalMedia[values.indexMedium]
  const referenceMedium = opticalMedia[values.indexReference]
  const speedInMedium = 299792458 / selectedMedium.n
  const relativeIndex = selectedMedium.n / referenceMedium.n
  const slabRefractedAngle = degrees(Math.asin(clamp(Math.sin(radians(values.slabAngle)) / values.slabIndex)))
  const lateralShift = values.slabThickness * Math.sin(radians(values.slabAngle - slabRefractedAngle)) / Math.cos(radians(slabRefractedAngle))
  const altitude = values.starAltitude
  const atmosphericRefraction = 1.02 / Math.tan(radians(altitude + 10.3 / (altitude + 5.11))) / 60
  const shimmer = atmosphericRefraction * values.turbulence / 400
  const nHotAir = 1.000293 - 0.00000093 * (values.surfaceHeat - 15)
  const redIndex = 1.504 + 0.0048 / (0.7 ** 2)
  const violetIndex = 1.504 + 0.0048 / (0.4 ** 2)
  const redDeviation = (redIndex - 1) * values.prismAngle
  const violetDeviation = (violetIndex - 1) * values.prismAngle
  const denseIndex = [1.333, 1.52, 2.42][values.denseMedium]
  const criticalAngle = degrees(Math.asin(1 / denseIndex))
  const totalInternalReflection = values.tirAngle > criticalAngle
  const tirRefractionSine = denseIndex * Math.sin(radians(values.tirAngle))
  const tirRefractionAngle = totalInternalReflection ? null : degrees(Math.asin(clamp(tirRefractionSine)))
  const rainbowWavelength = values.rainbowAngle >= 40 && values.rainbowAngle <= 42
    ? 400 + ((values.rainbowAngle - 40) / 2) * 300
    : null

  return {
    radians, degrees, boundaryTir, refractedAngle, snellPrediction,
    measuredRefractiveIndex, selectedMedium, referenceMedium, speedInMedium, relativeIndex, slabRefractedAngle,
    lateralShift, atmosphericRefraction, shimmer, nHotAir, redIndex, violetIndex,
    redDeviation, violetDeviation, denseIndex, criticalAngle, totalInternalReflection,
    tirRefractionAngle, rainbowWavelength,
  }
}

function RefractionVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-refraction')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'Light bends when it enters a new material', kind: 'boundary', body: 'Refraction is the change in direction of light when it travels from one transparent material into another. Light changes speed at the boundary, so its path bends.', how: 'Entering a higher-index material bends the ray toward the normal; entering a lower-index material bends it away. A ray along the normal keeps its direction.', why: 'Refraction explains why a pencil looks bent in water and why a coin can appear to rise when water is poured into a bowl.', example: 'A ray entering glass from air slows down and bends toward the normal.', formula: 'n₁ sin i = n₂ sin r', question: 'When light enters a higher-index material, it usually bends…', choices: ['Toward the normal', 'Away from the normal', 'Back along its path'], correct: 0 },
    { title: 'Snell’s law predicts the bending', kind: 'snell', body: 'The incident ray, refracted ray and the normal all lie in one plane. For a fixed pair of materials, the ratio of the sines of the angles stays constant.', how: 'Measure both angles from the normal—not from the surface. Compare sin(i) with sin(r) to estimate the refractive index ratio.', why: 'Snell’s law lets us predict a ray path and check measurements in a real refraction experiment.', example: 'For air to glass, i = 45° and n = 1.5 give r ≈ sin⁻¹(sin 45° ÷ 1.5) ≈ 28°.', formula: 'n₁ sin i = n₂ sin r', question: 'From which line are the incident and refracted angles measured?', choices: ['The normal', 'The surface', 'The ray itself'], correct: 0 },
    { title: 'Refractive index tells how much light slows', kind: 'index', body: 'A material’s refractive index compares the speed of light in vacuum with its speed in that material. A larger index means light travels more slowly there.', how: 'Divide the speed in vacuum by the speed in the material. The index has no unit because it is a ratio of two speeds.', why: 'Knowing the index helps compare materials and calculate how strongly a ray bends.', example: 'For glass with n = 1.5, light travels at about 3.0 × 10⁸ ÷ 1.5 = 2.0 × 10⁸ m/s.', formula: 'n = c/v · n₂₁ = v₁/v₂', question: 'If refractive index increases, light speed in that material…', choices: ['Decreases', 'Increases', 'Becomes zero'], correct: 0 },
    { title: 'A glass slab shifts a ray sideways', kind: 'slab', body: 'A parallel-sided glass slab bends a ray at entry and bends it back at exit. The emergent ray is parallel to the incoming ray, but shifted sideways.', how: 'The two refractions happen at parallel faces. Change the entry angle, slab thickness or refractive index to change the lateral displacement.', why: 'This explains why a glass window can shift the apparent position of an object without changing the ray’s final direction much.', example: 'At 45° through a 10 mm slab with n = 1.5, the sideways shift is about 3.3 mm.', formula: 'd = t sin(i − r) / cos r', question: 'After passing through a parallel-sided slab, the emergent ray is…', choices: ['Parallel to the incident ray', 'Always perpendicular to it', 'Stopped inside the glass'], correct: 0 },
    { title: 'The atmosphere bends starlight', kind: 'atmosphere', body: 'Air layers have slightly different temperatures and refractive indices. Starlight bends gradually through them, so a star appears a little higher than its true position.', how: 'Moving air changes the layers, making the apparent position and brightness flicker. Planets appear steadier because they look like tiny disks, not point sources.', why: 'Atmospheric refraction also lets us see the Sun a little before it actually rises above the horizon and shortly after it sets.', example: 'A star close to the horizon can appear noticeably higher than its true position.', formula: 'Apparent altitude ≈ true altitude + atmospheric bending', question: 'Why do stars twinkle more noticeably than planets?', choices: ['Stars appear as point sources', 'Stars make their own air', 'Planets do not emit any light'], correct: 0 },
    { title: 'A mirage is a real ray-path illusion', kind: 'mirage', body: 'A hot road warms the air just above it. Light bends through these changing air layers and can reach your eye along a curved path that seems to come from the road.', how: 'Your brain traces the arriving ray backward in a straight line, making a patch of sky look like water on the ground.', why: 'A mirage is not a pool of water; it is an image formed by refraction through air at different temperatures.', example: 'On a hot day, a distant road may look shiny or wet, but the “water” seems to move away as you approach.', formula: 'Changing air temperature → changing refractive index → curved light path', question: 'What creates the apparent “water” in a road mirage?', choices: ['Refraction through differently heated air', 'A hidden pool on every road', 'Light reflecting from the road like a mirror'], correct: 0 },
    { title: 'A prism spreads white light into colours', kind: 'dispersion', body: 'White light contains many colours. A prism bends each wavelength by a slightly different amount, separating the colours into a spectrum.', how: 'In glass, violet bends more than red. Changing the prism angle changes the spread; the wavelength-dependent index in this model estimates the difference.', why: 'Dispersion helps explain rainbows and reveals that white light is made of many colours.', example: 'A glass prism spreads sunlight into red, orange, yellow, green, blue, indigo and violet.', formula: 'Thin-prism estimate: deviation δ ≈ (n − 1)A', question: 'Which colour bends more in a glass prism?', choices: ['Violet', 'Red', 'They always bend equally'], correct: 0 },
    { title: 'Total internal reflection traps light', kind: 'tir', body: 'When light travels from a higher-index material to a lower-index one, it bends away from the normal. Above a special angle, it reflects completely back inside.', how: 'The critical angle is the incident angle that would make the refracted ray travel along the boundary. Total internal reflection happens only beyond it.', why: 'This effect keeps light inside optical fibres and helps diamonds sparkle.', example: 'For glass to air, the critical angle is sin⁻¹(1 ÷ 1.52) ≈ 41°.', formula: 'sin C = n₂/n₁ · total internal reflection when i > C', question: 'What must be true for total internal reflection?', choices: ['Light goes from higher n to lower n and i exceeds C', 'Light goes from lower n to higher n', 'The incident angle must be zero'], correct: 0 },
    { title: 'A rainbow combines refraction, dispersion and reflection', kind: 'rainbow', body: 'A raindrop acts like a tiny prism. Sunlight refracts and spreads into colours as it enters, reflects inside the drop, then refracts again as it leaves.', how: 'Many droplets send different colours toward your eyes at different angles. In a primary rainbow, red is near 42° and violet near 40° from the antisolar direction.', why: 'A rainbow appears opposite the Sun, and each observer sees light from different droplets.', example: 'A red ray and a violet ray leave a droplet at slightly different angles, making the familiar colour arc.', formula: 'Rainbow = refraction + dispersion + internal reflection', question: 'Which processes work together to make a primary rainbow?', choices: ['Refraction, dispersion and internal reflection', 'Only reflection from a cloud', 'Only absorption by raindrops'], correct: 0 },
  ]
  const currentPage = pages[page]
  const metrics = getRefractionMetrics(refractionDefaults)
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${currentPage.title}. ${currentPage.body} How it works: ${currentPage.how} Example: ${currentPage.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.84
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = choiceIndex => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === currentPage.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-refraction', JSON.stringify(next))
    }
  }
  const movePage = next => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book refraction-book">
      <div className="visual-top"><span>CHAPTER 06 · LIGHT LAB {page + 1} · {currentPage.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{currentPage.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><RefractionDiagram kind={currentPage.kind} values={refractionDefaults} metrics={metrics} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Let us investigate!</span>
          <p>{currentPage.body}</p>
          <div className="picture-why"><b>How it works</b><p>{currentPage.how}</p></div>
          <div className="picture-example"><b>Worked example</b><p>{currentPage.example}</p></div>
          <div className="picture-formula"><b>Key relationship</b><code>{currentPage.formula}</code></div>
          <div className="picture-why"><b>Why it matters</b><p>{currentPage.why}</p></div>
        </aside>
      </div>
      <AdvancedRefractionSimulation key={currentPage.kind} kind={currentPage.kind} />
      <section className="mini-check">
        <div className="mini-mascot">🔦</div>
        <div className="mini-question">
          <span>QUICK CHECK · MODEL {page + 1}</span><b>{currentPage.question}</b>
          <div className="mini-options">{currentPage.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === currentPage.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === currentPage.correct ? 'mini-right' : 'mini-wrong'}>{answer === currentPage.correct ? 'Correct! You earned a star.' : `Review the model: ${currentPage.choices[currentPage.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous model</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open model ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next model →</button>
      </div>
    </div>
  )
}

function AdvancedRefractionSimulation({ kind }) {
  const [values, setValues] = useState(refractionDefaults)
  const set = (key, value) => setValues(old => ({ ...old, [key]: Number(value) }))
  const reset = () => setValues(refractionDefaults)
  const metrics = getRefractionMetrics(values)
  const titles = {
    boundary: 'Live ray bending at a boundary',
    snell: 'Snell’s law measurement bench',
    index: 'Light speed and material index',
    slab: 'Parallel-sided slab displacement',
    atmosphere: 'Atmospheric refraction and star position',
    mirage: 'Hot-road air-gradient ray model',
    dispersion: 'Wavelength-dependent prism model',
    tir: 'Critical-angle and fibre model',
    rainbow: 'Rain-drop colour-angle explorer',
  }
  const range = (label, key, min, max, step = 1, display = value => String(value)) => (
    <label key={key}><span><b>{label}</b><em>{display(values[key])}</em></span><input type="range" min={min} max={max} step={step} value={values[key]} onChange={event => set(key, event.target.value)} /></label>
  )

  return (
    <section className="concept-simulation refraction-simulation">
      <div className="simulation-head"><div><span>ADVANCED INTERACTIVE OPTICS LAB</span><h3>{titles[kind]}</h3></div><span className="simulation-badge">CHAPTER 6</span></div>
      <div className="simulation-stage"><RefractionDiagram kind={kind} values={values} metrics={metrics} /></div>
      <div className="simulation-controls">
        {kind === 'boundary' && <>
          {range('Incident angle from normal', 'incidentAngle', 0, 80, 1, v => `${v}°`)}
          {range('Starting material index n₁', 'incidentN', 1, 2.42, 0.01, v => v.toFixed(2))}
          {range('Second material index n₂', 'refractedN', 1, 2.42, 0.01, v => v.toFixed(2))}
          <p>{metrics.boundaryTir ? 'No refracted ray: total internal reflection occurs.' : `Refracted angle r ≈ ${metrics.refractedAngle.toFixed(1)}° · ${values.incidentN < values.refractedN ? 'toward the normal' : values.incidentN > values.refractedN ? 'away from the normal' : 'no bending (equal indices)'}.`}</p>
        </>}
        {kind === 'snell' && <>
          {range('Incident angle i', 'snellAngle', 5, 80, 1, v => `${v}°`)}
          {range('Glass refractive index', 'snellIndex', 1.1, 2.42, 0.01, v => v.toFixed(2))}
          {range('Measured refracted angle r', 'measuredAngle', 3, 80, 1, v => `${v}°`)}
          <p>Predicted r ≈ {metrics.snellPrediction.toFixed(1)}° · measured sin(i)/sin(r) = {metrics.measuredRefractiveIndex.toFixed(3)} · target n = {values.snellIndex.toFixed(2)}.</p>
        </>}
        {kind === 'index' && <>
          {range('Choose a material', 'indexMedium', 0, 3, 1, v => `${opticalMedia[v].name} · n=${opticalMedia[v].n}`)}
          {range('Reference material', 'indexReference', 0, 3, 1, v => `${opticalMedia[v].name} · n=${opticalMedia[v].n}`)}
          <p>Absolute speed v₂ = c/n₂ ≈ {(metrics.speedInMedium / 1e6).toFixed(1)} million m/s · relative index n₂₁ = n₂/n₁ = v₁/v₂ ≈ {metrics.relativeIndex.toFixed(3)}. Refractive index is unitless.</p>
        </>}
        {kind === 'slab' && <>
          {range('Incident angle', 'slabAngle', 5, 75, 1, v => `${v}°`)}
          {range('Slab refractive index', 'slabIndex', 1.1, 2.42, 0.01, v => v.toFixed(2))}
          {range('Slab thickness', 'slabThickness', 2, 30, 1, v => `${v} mm`)}
          <p>Inside angle r ≈ {metrics.slabRefractedAngle.toFixed(1)}° · lateral shift d ≈ {metrics.lateralShift.toFixed(2)} mm. The exiting ray stays parallel to the incoming ray.</p>
        </>}
        {kind === 'atmosphere' && <>
          {range('Star’s true altitude', 'starAltitude', 1, 80, 1, v => `${v}° above horizon`)}
          {range('Changing-air shimmer', 'turbulence', 0, 100, 1, v => `${v}%`)}
          <p>Approximate apparent rise ≈ {metrics.atmosphericRefraction.toFixed(2)}° · small position flicker ≈ ±{metrics.shimmer.toFixed(2)}°. Approximate atmosphere model, not a weather forecast.</p>
          <p>Atmospheric bending also lets us see sunrise slightly early and sunset slightly late.</p>
        </>}
        {kind === 'mirage' && <>
          {range('Hot road surface', 'surfaceHeat', 20, 100, 1, v => `${v}°C`)}
          <p>Warm near-ground air has a slightly lower refractive index (model n ≈ {metrics.nHotAir.toFixed(6)}). The curved ray is exaggerated to make the mirage easier to see; it is not a full atmospheric ray trace.</p>
        </>}
        {kind === 'dispersion' && <>
          {range('Prism angle A', 'prismAngle', 20, 60, 1, v => `${v}°`)}
          <p>Estimated refractive index: red (700 nm) n≈{metrics.redIndex.toFixed(3)}, violet (400 nm) n≈{metrics.violetIndex.toFixed(3)} · thin-prism deviations ≈ {metrics.redDeviation.toFixed(1)}° red and {metrics.violetDeviation.toFixed(1)}° violet. Small-angle approximation.</p>
        </>}
        {kind === 'tir' && <>
          {range('Dense material', 'denseMedium', 0, 2, 1, v => `${['Water · n=1.333', 'Glass · n=1.52', 'Diamond · n=2.42'][v]}`)}
          {range('Incident angle in dense material', 'tirAngle', 0, 89, 1, v => `${v}°`)}
          <p>Critical angle C ≈ {metrics.criticalAngle.toFixed(1)}° · {metrics.totalInternalReflection ? 'i > C: total internal reflection; the ray stays inside.' : `i < C: ray exits at r ≈ ${metrics.tirRefractionAngle.toFixed(1)}°; some light may reflect.`}</p>
        </>}
        {kind === 'rainbow' && <>
          {range('Look direction from antisolar point', 'rainbowAngle', 35, 45, 0.1, v => `${v.toFixed(1)}°`)}
          <p>{metrics.rainbowWavelength === null ? 'Outside the primary bow: red is near 42° and violet near 40°.' : `Inside the primary bow: approximate color wavelength ≈ ${metrics.rainbowWavelength.toFixed(0)} nm. Red is near 42°; violet near 40°.`}</p>
          <p>The ray sketch shows refraction and dispersion on entry, one internal reflection, then refraction out. Angles are approximate for a primary rainbow.</p>
        </>}
        <button className="simulation-reset" onClick={reset}>Reset model</button>
      </div>
    </section>
  )
}

function RefractionDiagram({ kind, values, metrics }) {
  const angle = kind === 'snell' ? values.snellAngle : values.incidentAngle
  const firstIndex = kind === 'snell' ? 1 : values.incidentN
  const secondIndex = kind === 'snell' ? values.snellIndex : values.refractedN
  const angleRad = metrics.radians(angle)
  const firstX = 310 - 120 * Math.sin(angleRad)
  const firstY = 112 - 120 * Math.cos(angleRad)
  const boundaryRefraction = kind === 'snell' ? metrics.snellPrediction : metrics.refractedAngle
  const refractedX = boundaryRefraction === null ? 310 : 310 + 120 * Math.sin(metrics.radians(boundaryRefraction))
  const refractedY = boundaryRefraction === null ? 112 : 112 + 120 * Math.cos(metrics.radians(boundaryRefraction))
  const selectedColor = metrics.rainbowWavelength === null ? '#7e68d5' : `hsl(${Math.max(0, Math.min(260, (700 - metrics.rainbowWavelength) * 0.87))} 75% 48%)`
  const slabHeight = 50 + ((values.slabThickness - 2) / 28) * 90
  const slabTop = (220 - slabHeight) / 2
  const slabBottom = slabTop + slabHeight
  const slabEntryX = 260
  const slabExitX = slabEntryX + slabHeight * Math.tan(metrics.radians(metrics.slabRefractedAngle))
  const slabIncidentEndX = slabEntryX - 45 * Math.tan(metrics.radians(values.slabAngle))
  const slabEmergentEndX = slabExitX + 45 * Math.tan(metrics.radians(values.slabAngle))
  const mirageBend = (values.surfaceHeat - 20) / 80

  return (
    <svg viewBox="0 0 620 220" role="img" aria-label={`Interactive ${kind} refraction simulation`}>
      {(kind === 'boundary' || kind === 'snell') && <>
        <rect x="0" y="0" width="620" height="112" fill="#f3f8ff"/><rect x="0" y="112" width="620" height="108" fill="#dcecf4"/>
        <path d="M0 112H620M310 24V204" stroke="#8594a8" strokeWidth="2" strokeDasharray="6 5"/>
        <path d={`M${firstX} ${firstY}L310 112`} stroke="#e0a13c" strokeWidth="5"/>
        {!metrics.boundaryTir && <path d={`M310 112L${refractedX} ${refractedY}`} stroke="#6b5bc7" strokeWidth="5"/>}
        {metrics.boundaryTir && <path d={`M310 112L${310 + 120 * Math.sin(angleRad)} ${112 - 120 * Math.cos(angleRad)}`} stroke="#6b5bc7" strokeWidth="5"/>}
        <text x="84" y="44" className="svg-small">{kind === 'snell' ? 'air · n≈1.00' : `n₁=${firstIndex.toFixed(2)}`}</text>
        <text x="84" y="190" className="svg-small">{kind === 'snell' ? `glass · n=${secondIndex.toFixed(2)}` : `n₂=${secondIndex.toFixed(2)}`}</text>
        <text x="323" y="55" className="svg-small">normal</text><text x="310" y="214" textAnchor="middle" className="svg-formula">{kind === 'snell' ? `sin i / sin r ≈ ${metrics.measuredRefractiveIndex.toFixed(2)}` : metrics.boundaryTir ? 'Total internal reflection' : `i=${angle}° · r=${boundaryRefraction.toFixed(1)}°`}</text>
      </>}
      {kind === 'index' && <>
        <rect x="55" y="48" width="510" height="122" rx="18" fill="#eff3fb" stroke="#9aa7bc" strokeWidth="3"/>
        <path d="M85 110H520" stroke="#ef9b40" strokeWidth="7" markerEnd="url(#refraction-arrow)"/>
        <path d="M105 88h82M105 132h82" stroke="#b2bfd2" strokeWidth="2"/>
        <text x="310" y="83" textAnchor="middle" className="svg-formula">{metrics.selectedMedium.name} · n = {metrics.selectedMedium.n}</text>
        <text x="310" y="150" textAnchor="middle" className="svg-small">light speed ≈ {(metrics.speedInMedium / 1e6).toFixed(0)} million m/s</text>
        <text x="310" y="205" textAnchor="middle" className="svg-note">Larger refractive index → slower light in the material</text>
      </>}
      {kind === 'slab' && <>
        <rect x="150" y={slabTop} width="320" height={slabHeight} fill="#cfe8f3" fillOpacity=".75" stroke="#6699b1" strokeWidth="3"/>
        <path d={`M${slabIncidentEndX} ${slabTop - 45}L${slabEntryX} ${slabTop}L${slabExitX} ${slabBottom}L${slabEmergentEndX} ${slabBottom + 45}`} fill="none" stroke="#e09b39" strokeWidth="5"/>
        <path d={`M${slabEntryX} ${slabTop}L${slabEntryX + (slabHeight + 45) * Math.tan(metrics.radians(values.slabAngle))} ${slabBottom + 45}`} fill="none" stroke="#6558c4" strokeWidth="2" strokeDasharray="7 5"/>
        <path d={`M${slabEntryX} ${slabTop - 14}V${slabBottom + 14}M${slabExitX} ${slabTop - 14}V${slabBottom + 14}`} stroke="#8794a8" strokeWidth="1.5" strokeDasharray="4 4"/>
        <text x="310" y="206" textAnchor="middle" className="svg-note">Parallel emergent ray · lateral shift ≈ {metrics.lateralShift.toFixed(1)} mm</text>
      </>}
      {kind === 'atmosphere' && <>
        {[0,1,2,3,4].map(layer => <rect key={layer} x="65" y={42 + layer * 29} width="490" height="29" fill={['#e9f4ff','#e1effb','#d8eaf7','#cfe4f2','#c6dfef'][layer]} opacity=".8"/>)}
        <path d="M0 188H620" stroke="#687b91" strokeWidth="3"/>
        <circle cx="115" cy="170" r="13" fill="#f1c96e"/>
        <path d="M510 35Q435 55 360 92T190 170" fill="none" stroke="#675ac9" strokeWidth="4"/>
        <circle cx="510" cy="35" r="8" fill="#e9b64f"/><circle cx="510" cy={35 - metrics.atmosphericRefraction * 5} r="6" fill="#f1c96e" opacity=".55"/>
        <path d="M510 30L480 22M510 30L482 40" stroke="#da8062" strokeWidth="2" strokeDasharray="4 3"/>
        <text x="310" y="211" textAnchor="middle" className="svg-note">Real star near horizon · apparent position is higher</text>
        <text x="75" y="32" className="svg-small">upper, thinner air</text><text x="75" y="181" className="svg-small">lower, denser air</text>
      </>}
      {kind === 'mirage' && <>
        <rect x="40" y="178" width="540" height="30" rx="5" fill="#e6c88d"/><path d="M40 178H580" stroke="#bd9560" strokeWidth="4"/>
        <circle cx="505" cy="63" r="14" fill="#f1c86a"/><circle cx="505" cy="155" r="10" fill="#f1c86a" opacity=".5"/>
        <path d={`M505 63C430 ${88 + mirageBend * 26} 365 ${149 - mirageBend * 20} 306 ${140 - mirageBend * 12}S190 ${92 + mirageBend * 22} 110 110`} fill="none" stroke="#5d7ed0" strokeWidth="5"/>
        <path d="M110 110L505 155" fill="none" stroke="#ba6fb4" strokeWidth="2" strokeDasharray="7 5"/>
        <path d="M80 167Q160 145 240 167T400 167T560 167" fill="none" stroke="#e58a52" strokeWidth="3"/>
        <text x="80" y="52" className="svg-small">cooler air</text><text x="80" y="155" className="svg-small">hot, less-dense air</text>
        <text x="310" y="215" textAnchor="middle" className="svg-note">Curved ray appears to come from below the road</text>
      </>}
      {kind === 'dispersion' && <>
        <path d="M235 50L325 179L405 50Z" fill="#d7edf7" fillOpacity=".8" stroke="#6c94b0" strokeWidth="3"/>
        <path d="M65 110L270 110" stroke="#fff1a8" strokeWidth="8"/>
        {['#ef5148','#ed9b3b','#e6ce4d','#54a76a','#4d8bd0','#6955bc','#8a4c99'].map((color, i) => <path key={color} d={`M${300 + i * 2} 108L${455 + i * 15} ${110 + (i - 3) * values.prismAngle * 0.38}`} stroke={color} strokeWidth="4"/>)}
        <text x="94" y="92" className="svg-small">white light</text><text x="485" y="64" className="svg-small">R</text><text x="515" y="126" className="svg-small">V</text>
        <text x="310" y="207" textAnchor="middle" className="svg-note">Violet bends more · red bends less (schematic spread)</text>
      </>}
      {kind === 'tir' && <>
        <rect x="0" y="0" width="620" height="112" fill="#eef7fc"/><rect x="0" y="112" width="620" height="108" fill="#d1e8f4"/>
        <path d="M0 112H620M310 27V205" stroke="#8794a8" strokeWidth="2" strokeDasharray="5 5"/>
        <path d={`M${310 - 145 * Math.sin(metrics.radians(values.tirAngle))} ${112 + 145 * Math.cos(metrics.radians(values.tirAngle))}L310 112`} stroke="#e2a13f" strokeWidth="5"/>
        <path d={`M310 112L${310 + 145 * Math.sin(metrics.radians(values.tirAngle))} ${112 + 145 * Math.cos(metrics.radians(values.tirAngle))}`} stroke="#6658c5" strokeWidth="5"/>
        {!metrics.totalInternalReflection && <path d={`M310 112L${310 + 145 * Math.sin(metrics.radians(metrics.tirRefractionAngle))} ${112 - 145 * Math.cos(metrics.radians(metrics.tirRefractionAngle))}`} stroke="#e18463" strokeWidth="4"/>}
        <text x="68" y="185" className="svg-small">dense material</text><text x="68" y="38" className="svg-small">air</text>
        <text x="310" y="212" textAnchor="middle" className="svg-note">Critical angle C ≈ {metrics.criticalAngle.toFixed(1)}°</text>
      </>}
      {kind === 'rainbow' && <>
        <circle cx="315" cy="112" r="82" fill="#d9eff9" stroke="#78a8c1" strokeWidth="3"/>
        <circle cx="315" cy="112" r="53" fill="none" stroke="#c4e3f1" strokeWidth="2"/>
        <path d="M70 68L254 90Q348 48 367 102Q380 140 315 171L100 194" fill="none" stroke="#e25750" strokeWidth="4"/>
        <path d="M70 68L259 91Q342 62 352 105Q358 133 315 171L100 194" fill="none" stroke="#7257c5" strokeWidth="4"/>
        <path d="M70 68L174 81M70 68L170 143" stroke="#eabf54" strokeWidth="3" markerEnd="url(#refraction-arrow)"/>
        <circle cx="100" cy="194" r="7" fill="#f1c76a"/>
        <text x="315" y="31" textAnchor="middle" className="svg-note">Sunlight enters → separates → reflects inside → exits</text>
        <text x="96" y="217" className="svg-small">observer · {values.rainbowAngle.toFixed(1)}°</text>
        <text x="485" y="75" className="svg-small">red ≈ 42°</text><text x="485" y="98" className="svg-small">violet ≈ 40°</text>
        <path d="M425 80Q465 89 425 105" fill="none" stroke={selectedColor} strokeWidth="5"/>
      </>}
      <defs><marker id="refraction-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6958bd"/></marker></defs>
    </svg>
  )
}

const lensDefaults = {
  lensType: 0, focalLength: 10, objectDistance: 20, objectHeight: 5,
  powerOne: 2, powerTwo: 2.5, powerThree: 1.7,
  eyeObjectDistance: 25, eyeLight: 70,
  visionDefect: 0, farPoint: 100, nearPoint: 75,
  apparentHeight: 2, apparentDistance: 25, magnifierFocal: 5,
  microscopeObjective: 1, microscopeEyepiece: 2.5, microscopeTube: 15,
  telescopeObjective: 100, telescopeEyepiece: 2.5, telescopeDiameter: 80,
  application: 0, flickerFrequency: 12, colourLight: 50, coneColour: 0,
}

function getLensMetrics(values, fixedLensType = null) {
  const lensType = fixedLensType ?? values.lensType
  const signedFocalLength = values.focalLength * (lensType === 0 ? 1 : -1)
  const signedObjectDistance = -values.objectDistance
  const imageDenominator = 1 / signedFocalLength + 1 / signedObjectDistance
  const imageAtInfinity = Math.abs(imageDenominator) < 0.0001
  const imageDistance = imageAtInfinity ? null : 1 / imageDenominator
  const magnification = imageAtInfinity ? null : imageDistance / signedObjectDistance
  const imageHeight = magnification === null ? null : magnification * values.objectHeight
  const lensPower = 100 / signedFocalLength
  const combinedPower = values.powerOne + values.powerTwo + values.powerThree
  const effectiveFocalLength = Math.abs(combinedPower) < 0.0001 ? null : 100 / combinedPower
  const retinaDistance = 2
  const eyeFocalLength = 1 / (1 / retinaDistance + 1 / values.eyeObjectDistance)
  const pupilDiameter = 1.5 + (100 - values.eyeLight) * 0.05
  const correctionPower = values.visionDefect === 0
    ? -100 / values.farPoint
    : 100 * (1 / 25 - 1 / values.nearPoint)
  const apparentAngle = 2 * Math.atan(values.apparentHeight / (2 * values.apparentDistance)) * 180 / Math.PI
  const magnifierPower = 25 / values.magnifierFocal
  const microscopeMagnification = values.microscopeTube / values.microscopeObjective * 25 / values.microscopeEyepiece
  const telescopeMagnification = values.telescopeObjective / values.telescopeEyepiece
  const relativeLightGathering = (values.telescopeDiameter / 7) ** 2
  const persistenceImages = values.flickerFrequency / 16
  const rodResponse = Math.max(0, Math.min(100, 100 - values.colourLight * 1.1))
  const coneResponse = Math.max(0, Math.min(100, (values.colourLight - 5) * 1.5))
  const colourNames = ['Red', 'Green', 'Blue']
  const selectedCone = colourNames[values.coneColour]

  return {
    lensType, signedFocalLength, signedObjectDistance, imageAtInfinity,
    imageDistance, magnification, imageHeight, lensPower, combinedPower,
    effectiveFocalLength, eyeFocalLength, pupilDiameter, correctionPower,
    apparentAngle, magnifierPower, microscopeMagnification,
    telescopeMagnification, relativeLightGathering, persistenceImages,
    rodResponse, coneResponse, selectedCone,
  }
}

function LensVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-lenses')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'A lens bends light to make images', kind: 'parts', body: 'A lens is a clear material with curved surfaces. Light refracts as it enters and leaves the lens. The optical centre is the point where a ray passes straight through.', how: 'The principal axis passes through the optical centre. Curved surfaces have centres of curvature; the principal focus is where parallel rays meet—or appear to spread from.', why: 'These parts give us a map for drawing rays and predicting where an image will form.', example: 'A convex lens is thicker in the middle; a concave lens is thinner in the middle.', formula: 'Focal length f = distance from O to F', question: 'Which point lets a ray pass through a thin lens without changing direction?', choices: ['Optical centre', 'Principal focus only', 'Retina'], correct: 0 },
    { title: 'Convex lenses converge; concave lenses diverge', kind: 'focus', body: 'A convex lens brings parallel rays together at a real focus. A concave lens spreads parallel rays so they seem to come from a virtual focus.', how: 'The focal length is measured from the optical centre to the focus. A stronger lens has a shorter focal length.', why: 'Converging and diverging behavior explains magnifiers, spectacles and image formation.', example: 'A convex lens can focus sunlight to a small bright spot; never look at the Sun through a lens.', formula: 'Convex: f positive · Concave: f negative', question: 'What does a concave lens do to parallel rays?', choices: ['Spreads them apart', 'Brings them to a real focus', 'Stops them'], correct: 0 },
    { title: 'Move the object to change a convex-lens image', kind: 'convex', body: 'A convex lens can make different images depending on the object position. Outside the focus it can make a real, inverted image; inside the focus it makes a virtual, upright, magnified image.', how: 'Move the object relative to F and 2F. At 2F the image is same-sized; between F and 2F it is enlarged; at F the image is very far away.', why: 'This explains how cameras, projectors and magnifying glasses form useful images.', example: 'With f = 10 cm and object distance 20 cm, the image forms 20 cm away, inverted and the same size.', formula: '1/f = 1/v − 1/u', question: 'An object at 2F of a convex lens makes an image that is…', choices: ['Real, inverted and same-sized', 'Virtual and upright', 'Always smaller'], correct: 0 },
    { title: 'A concave lens makes an upright smaller image', kind: 'concave', body: 'A concave lens spreads rays. For a real object, the rays appear to come from a virtual image on the same side as the object.', how: 'The image is always virtual, upright and smaller. It cannot be caught on a screen.', why: 'This dependable image behavior is useful in spectacles and wide-view peepholes.', example: 'Looking through a concave lens makes an object look smaller and upright.', formula: 'f is negative · v is negative for a virtual image', question: 'A concave lens normally forms what kind of image?', choices: ['Virtual, upright and smaller', 'Real, inverted and larger', 'Real and same-sized'], correct: 0 },
    { title: 'Use signs to solve the lens formula', kind: 'equation', body: 'The lens formula connects object distance, image distance and focal length. The Cartesian sign convention treats the optical centre as zero.', how: 'For an object on the left, u is negative. A convex lens has positive f; a concave lens has negative f. Then solve for v and magnification.', why: 'Signs tell whether an image is real or virtual and on which side of the lens it appears.', example: 'u = −25 cm, f = +10 cm gives v ≈ +16.7 cm: a real image on the far side.', formula: '1/f = 1/v − 1/u · m = v/u = hᵢ/hₒ', question: 'With this sign convention, a real image on the right has image distance…', choices: ['Positive', 'Negative', 'Always zero'], correct: 0 },
    { title: 'Lens power and lenses in contact', kind: 'power', body: 'Lens power measures how strongly a lens converges or diverges light. Power is measured in dioptres (D).', how: 'Convert focal length to metres before using P = 1/f. For thin lenses touching each other, add their powers.', why: 'Power makes it easy to describe spectacle lenses and combinations.', example: 'A +2 D lens and a +2.5 D lens together have +4.5 D power.', formula: 'P = 1/f (metres) · Ptotal = P₁ + P₂ + …', question: 'A shorter focal length means a lens has…', choices: ['Greater power', 'Smaller power', 'No power'], correct: 0 },
    { title: 'Your eye focuses on the retina', kind: 'eye', body: 'The cornea and crystalline lens focus light on the retina. The iris changes the pupil size, while the retina’s light-sensitive cells send signals to the brain.', how: 'Ciliary muscles change the lens shape: flatter for far objects and rounder for nearby objects. This focusing ability is called accommodation.', why: 'Accommodation helps us see objects at many distances, from a faraway board to a nearby book.', example: 'For a normal eye, the near point is about 25 cm and the far point is approximately infinity.', formula: 'Near-point viewing: eye lens adjusts focus onto retina', question: 'Which part changes the size of the pupil?', choices: ['Iris', 'Retina', 'Optic nerve'], correct: 0 },
    { title: 'Correct vision defects with the right lens', kind: 'vision', body: 'In myopia, distant images focus in front of the retina; a concave lens helps. In hypermetropia, near images focus behind it; a convex lens helps. Presbyopia is age-related loss of accommodation.', how: 'Myopia needs negative-power correction. Hypermetropia and reading correction for presbyopia need positive power. Some people use bifocals for both distance and near vision.', why: 'The correcting lens changes incoming rays so the eye can focus the image on its retina.', example: 'A myopic far point of 1 m needs about −1 D for distant viewing.', formula: 'Myopia: negative power · Hypermetropia / near addition: positive power', question: 'Which lens corrects myopia?', choices: ['Concave lens', 'Convex lens', 'A plane glass sheet'], correct: 0 },
    { title: 'Apparent size depends on viewing angle', kind: 'apparent', body: 'An object looks larger when it covers a larger angle at your eye. Bringing it closer increases this angle, but the eye cannot focus clearly closer than its near point.', how: 'Compare the object height and viewing distance to estimate its angular size. A normal eye’s comfortable near point is about 25 cm.', why: 'This explains why magnifying glasses help us inspect tiny details.', example: 'The same 2 cm object subtends a larger angle at 25 cm than at 1 m.', formula: 'Angular size ≈ 2 tan⁻¹(height / 2 × distance)', question: 'For the same object, what makes its apparent angle larger?', choices: ['Bringing it closer', 'Moving it farther away', 'Making the room darker'], correct: 0 },
    { title: 'A simple microscope magnifies close objects', kind: 'magnifier', body: 'A simple microscope is one convex lens used as a magnifying glass. It makes a nearby object appear larger.', how: 'A short focal length gives greater angular magnification. Place the object inside the focal length to see an upright virtual image.', why: 'Watchmakers and gem specialists use magnifiers to see tiny details.', example: 'For f = 5 cm, the relaxed-eye estimate is 25/5 = 5×.', formula: 'Approximate magnifying power M ≈ D/f, where D = 25 cm', question: 'Which lens is used as a simple magnifier?', choices: ['Convex lens', 'Concave lens', 'Opaque plate'], correct: 0 },
    { title: 'A compound microscope magnifies in two steps', kind: 'microscope', body: 'A compound microscope uses an objective lens and an eyepiece. The objective first makes an enlarged intermediate image; the eyepiece magnifies it again.', how: 'A short-focal-length objective and eyepiece, with a suitable tube length, produce large total magnification.', why: 'This lets scientists study cells and other tiny objects that a simple magnifier cannot enlarge enough.', example: 'With tube length 15 cm, objective 1 cm and eyepiece 2.5 cm, the approximate magnification is 150×.', formula: 'M ≈ (tube length/fₒ)(25 cm/fₑ)', question: 'Which lens first forms the enlarged intermediate image?', choices: ['Objective', 'Eyepiece', 'Iris'], correct: 0 },
    { title: 'A telescope makes distant objects look larger', kind: 'telescope', body: 'A refracting telescope uses a large objective lens to collect light and form an image, then an eyepiece to magnify that image for your eye.', how: 'For a simple astronomical telescope in normal adjustment, angular magnification is approximately the objective focal length divided by the eyepiece focal length.', why: 'A large objective gathers more light, helping us observe faint distant objects.', example: 'An objective of 100 cm and eyepiece of 2.5 cm give about 40× angular magnification.', formula: 'M ≈ fₒ/fₑ', question: 'Why is a telescope’s objective lens made large?', choices: ['To collect more light', 'To make the sky brighter by itself', 'To remove gravity'], correct: 0 },
    { title: 'Lenses help cameras, projectors and peepholes', kind: 'applications', body: 'Different optical tools use lenses in different ways. A camera focuses a real image, a magnifier makes a close object look bigger, and a concave peephole shows a wider view.', how: 'Choose a tool and trace the kind of ray behavior it needs: focusing, magnifying, correcting vision or spreading light.', why: 'It connects lens rules to everyday devices, from spectacles to cameras and optical instruments.', example: 'A projector uses a convex lens to create a large real image on a screen; a torch may use a concave lens to spread light.', formula: 'Device design = lens type + object position + desired image', question: 'Which lens is commonly used to focus a camera image onto a sensor?', choices: ['Convex lens', 'Concave lens only', 'Flat mirror'], correct: 0 },
    { title: 'Persistence of vision links fast images', kind: 'persistence', body: 'A visual sensation remains briefly on the retina after the light is gone. The textbook gives about 1/16 second for this persistence.', how: 'When pictures change quickly enough, each impression overlaps the next and motion can look continuous.', why: 'This helps explain simple spinning-picture toys and moving images in films.', example: 'At about 16 pictures each second, new pictures arrive around as quickly as the old impression fades.', formula: 'Persistence time ≈ 1/16 s · overlap begins near 16 Hz', question: 'Why can rapidly changing pictures seem continuous?', choices: ['Retinal impressions persist briefly', 'The pictures stop changing', 'The eye lens becomes opaque'], correct: 0 },
    { title: 'Rods and cones help us see brightness and colour', kind: 'colour', body: 'The retina contains rods and cones. Rods are sensitive in dim light and mainly help with brightness; cones work best in brighter light and help distinguish colours.', how: 'Different cone responses help the brain compare red, green and blue light. If some cone responses are missing, distinguishing certain colours can be difficult.', why: 'It explains why colours look less vivid in dim light and why colour vision varies between people.', example: 'At dusk, you may still see a shape but have trouble telling its colour.', formula: 'Rods → dim-light brightness · Cones → colour in brighter light', question: 'Which retinal cells are mainly responsible for colour vision?', choices: ['Cones', 'Rods', 'The pupil'], correct: 0 },
  ]
  const currentPage = pages[page]
  const fixedType = currentPage.kind === 'concave' ? 1 : currentPage.kind === 'convex' ? 0 : null
  const metrics = getLensMetrics(lensDefaults, fixedType)
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${currentPage.title}. ${currentPage.body} How it works: ${currentPage.how} Example: ${currentPage.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.84
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = choiceIndex => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === currentPage.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-lenses', JSON.stringify(next))
    }
  }
  const movePage = next => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book lens-book">
      <div className="visual-top"><span>CHAPTER 07 · OPTICS STUDIO {page + 1} · {currentPage.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{currentPage.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><LensDiagram kind={currentPage.kind} values={lensDefaults} metrics={metrics} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Let us investigate!</span>
          <p>{currentPage.body}</p>
          <div className="picture-why"><b>How it works</b><p>{currentPage.how}</p></div>
          <div className="picture-example"><b>Worked example</b><p>{currentPage.example}</p></div>
          <div className="picture-formula"><b>Key relationship</b><code>{currentPage.formula}</code></div>
          <div className="picture-why"><b>Why it matters</b><p>{currentPage.why}</p></div>
        </aside>
      </div>
      <AdvancedLensSimulation key={currentPage.kind} kind={currentPage.kind} />
      <section className="mini-check">
        <div className="mini-mascot">🔍</div>
        <div className="mini-question">
          <span>QUICK CHECK · MODEL {page + 1}</span><b>{currentPage.question}</b>
          <div className="mini-options">{currentPage.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === currentPage.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === currentPage.correct ? 'mini-right' : 'mini-wrong'}>{answer === currentPage.correct ? 'Correct! You earned a star.' : `Review the model: ${currentPage.choices[currentPage.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous model</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open model ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next model →</button>
      </div>
    </div>
  )
}

function AdvancedLensSimulation({ kind }) {
  const [values, setValues] = useState(lensDefaults)
  const set = (key, value) => setValues(old => ({ ...old, [key]: Number(value) }))
  const reset = () => setValues(lensDefaults)
  const fixedType = kind === 'convex' ? 0 : kind === 'concave' ? 1 : null
  const metrics = getLensMetrics(values, fixedType)
  const titles = {
    parts: 'Lens anatomy and optical landmarks',
    focus: 'Trace parallel rays through a lens',
    convex: 'Convex-lens object-position explorer',
    concave: 'Concave-lens image explorer',
    equation: 'Signed lens-equation workbench',
    power: 'Dioptre and lens-combination calculator',
    eye: 'Eye accommodation and pupil model',
    vision: 'Vision-defect correction model',
    apparent: 'Apparent-size and near-point model',
    magnifier: 'Simple microscope magnification',
    microscope: 'Two-stage compound microscope',
    telescope: 'Refracting telescope and light collection',
    applications: 'Lens choices in everyday optical tools',
    persistence: 'Persistence-of-vision timing model',
    colour: 'Rod-and-cone response explorer',
  }
  const range = (label, key, min, max, step = 1, display = value => String(value)) => (
    <label key={key}><span><b>{label}</b><em>{display(values[key])}</em></span><input type="range" min={min} max={max} step={step} value={values[key]} onChange={event => set(key, event.target.value)} /></label>
  )

  return (
    <section className="concept-simulation lens-simulation">
      <div className="simulation-head"><div><span>ADVANCED INTERACTIVE OPTICS LAB</span><h3>{titles[kind]}</h3></div><span className="simulation-badge">CHAPTER 7</span></div>
      <div className="simulation-stage"><LensDiagram kind={kind} values={values} metrics={metrics} /></div>
      <div className="simulation-controls">
        {kind === 'parts' && <>
          {range('Lens shape', 'lensType', 0, 1, 1, v => v ? 'Concave · diverging' : 'Convex · converging')}
          {range('Focal length magnitude', 'focalLength', 5, 25, 1, v => `${v} cm`)}
          <p>Optical centre O is the middle point · F is {values.focalLength} cm from O · C₁ and C₂ mark the surface-curvature centres.</p>
        </>}
        {kind === 'focus' && <>
          {range('Lens shape', 'lensType', 0, 1, 1, v => v ? 'Concave lens' : 'Convex lens')}
          {range('Focal length magnitude', 'focalLength', 5, 25, 1, v => `${v} cm`)}
          <p>{values.lensType ? 'Refracted rays spread; their backward extensions meet at a virtual focus.' : 'Parallel rays meet at the real principal focus.'} A shorter focal length means stronger bending.</p>
        </>}
        {(kind === 'convex' || kind === 'concave' || kind === 'equation') && <>
          {kind === 'equation' && range('Lens type', 'lensType', 0, 1, 1, v => v ? 'Concave' : 'Convex')}
          {range('Focal length magnitude', 'focalLength', 5, 30, 1, v => `${v} cm`)}
          {range('Object distance', 'objectDistance', 5, 100, 1, v => `${v} cm`)}
          {range('Object height', 'objectHeight', 1, 10, 1, v => `${v} cm`)}
          <p>u = {metrics.signedObjectDistance} cm · f = {metrics.signedFocalLength} cm · {metrics.imageAtInfinity ? 'image at infinity (object at focus)' : `v = ${metrics.imageDistance.toFixed(2)} cm · m = ${metrics.magnification.toFixed(2)} · hᵢ = ${metrics.imageHeight.toFixed(2)} cm`}.</p>
          <p>{metrics.imageAtInfinity ? 'Parallel emergent rays.' : metrics.imageDistance > 0 ? 'Real image on the other side; negative magnification means inverted.' : 'Virtual, upright image on the object side.'} Uses 1/f = 1/v − 1/u.</p>
        </>}
        {kind === 'power' && <>
          {range('Lens 1 power', 'powerOne', -10, 10, 0.1, v => `${v.toFixed(1)} D`)}
          {range('Lens 2 power', 'powerTwo', -10, 10, 0.1, v => `${v.toFixed(1)} D`)}
          {range('Lens 3 power', 'powerThree', -10, 10, 0.1, v => `${v.toFixed(1)} D`)}
          <p>Total power = {metrics.combinedPower.toFixed(1)} D · effective focal length {metrics.effectiveFocalLength === null ? 'is infinite (net power zero)' : `≈ ${metrics.effectiveFocalLength.toFixed(1)} cm`}.</p>
        </>}
        {kind === 'eye' && <>
          {range('Object distance', 'eyeObjectDistance', 25, 500, 5, v => `${v} cm`)}
          {range('Room brightness', 'eyeLight', 0, 100, 1, v => `${v}%`)}
          <p>To focus on the retina at 2 cm, the eye lens needs f ≈ {metrics.eyeFocalLength.toFixed(2)} cm. Pupil opening in this simplified model ≈ {metrics.pupilDiameter.toFixed(1)} mm. The near point is about 25 cm; far point is infinity.</p>
        </>}
        {kind === 'vision' && <>
          {range('Vision condition', 'visionDefect', 0, 2, 1, v => ['Myopia (distant blur)', 'Hypermetropia (near blur)', 'Presbyopia (age-related near blur)'][v])}
          {values.visionDefect === 0 && range('Myopic far point', 'farPoint', 20, 200, 1, v => `${v} cm`)}
          {values.visionDefect !== 0 && range('Unaided near point', 'nearPoint', 30, 150, 1, v => `${v} cm`)}
          <p>Estimated correction ≈ {metrics.correctionPower > 0 ? '+' : ''}{metrics.correctionPower.toFixed(2)} D · {metrics.correctionPower < 0 ? 'concave diverging lens' : 'convex converging lens'}. Educational estimate only—not a prescription.</p>
          <p>{values.visionDefect === 2 ? 'Presbyopia often needs a positive near addition; bifocals can combine this with distance correction.' : 'The correcting lens shifts the focus onto the retina.'}</p>
        </>}
        {kind === 'apparent' && <>
          {range('Object height', 'apparentHeight', 0.2, 10, 0.1, v => `${v.toFixed(1)} cm`)}
          {range('Viewing distance', 'apparentDistance', 10, 150, 1, v => `${v} cm`)}
          <p>Angular size ≈ {metrics.apparentAngle.toFixed(2)}° · near point reference ≈ 25 cm. Moving closer makes the angle bigger, but inside the near point the eye cannot focus comfortably.</p>
        </>}
        {kind === 'magnifier' && <>
          {range('Convex magnifier focal length', 'magnifierFocal', 1, 12, 0.5, v => `${v.toFixed(1)} cm`)}
          <p>Approximate angular magnification M ≈ 25/f = {metrics.magnifierPower.toFixed(1)}× for a relaxed eye. Shorter focal length gives more magnification.</p>
        </>}
        {kind === 'microscope' && <>
          {range('Objective focal length', 'microscopeObjective', 0.5, 3, 0.1, v => `${v.toFixed(1)} cm`)}
          {range('Eyepiece focal length', 'microscopeEyepiece', 1, 5, 0.1, v => `${v.toFixed(1)} cm`)}
          {range('Tube length', 'microscopeTube', 10, 25, 1, v => `${v} cm`)}
          <p>Approximate total magnification ≈ (L/fₒ)(25/fₑ) = {metrics.microscopeMagnification.toFixed(1)}×. The objective’s intermediate image becomes the eyepiece’s object.</p>
        </>}
        {kind === 'telescope' && <>
          {range('Objective focal length', 'telescopeObjective', 30, 200, 1, v => `${v} cm`)}
          {range('Eyepiece focal length', 'telescopeEyepiece', 1, 10, 0.5, v => `${v.toFixed(1)} cm`)}
          {range('Objective diameter', 'telescopeDiameter', 20, 200, 1, v => `${v} mm`)}
          <p>Angular magnification ≈ fₒ/fₑ = {metrics.telescopeMagnification.toFixed(1)}× · relative light gathering vs a 7 mm pupil ≈ {metrics.relativeLightGathering.toFixed(0)}× (area scales with diameter squared).</p>
        </>}
        {kind === 'applications' && <>
          {range('Optical tool', 'application', 0, 3, 1, v => ['Camera · focus real image', 'Projector · enlarge onto screen', 'Door peephole · wider view', 'Torch · spread the beam'][v])}
          <p>{[
            'A convex lens focuses light to make a real, inverted image on the camera sensor.',
            'A convex lens projects a real, enlarged image onto a screen when the object is beyond its focus.',
            'A concave lens makes an upright, smaller virtual image, helping a peephole show a wider field.',
            'A diverging lens spreads outgoing rays to illuminate a wider area.',
          ][values.application]}</p>
        </>}
        {kind === 'persistence' && <>
          {range('Picture changes per second', 'flickerFrequency', 1, 32, 1, v => `${v} Hz`)}
          <p>Retinal persistence ≈ 1/16 s = 62.5 ms · about {metrics.persistenceImages.toFixed(2)} picture impressions overlap in that time. The 16 Hz boundary is an illustration, not a universal display-safety standard.</p>
        </>}
        {kind === 'colour' && <>
          {range('Light level', 'colourLight', 0, 100, 1, v => `${v}%`)}
          {range('Cone colour channel', 'coneColour', 0, 2, 1, v => metrics.selectedCone)}
          <p>Illustrative responses: rod brightness signal ≈ {metrics.rodResponse.toFixed(0)}% · cone colour signal ≈ {metrics.coneResponse.toFixed(0)}% · selected {metrics.selectedCone} channel.</p>
          <p>Rods and cones respond differently; this simple model explains trends, not medical colour-vision testing.</p>
        </>}
        <button className="simulation-reset" onClick={reset}>Reset model</button>
      </div>
    </section>
  )
}

function LensDiagram({ kind, values, metrics }) {
  const lensScale = Math.min(4, 205 / Math.max(values.objectDistance, values.focalLength * 2, metrics.imageAtInfinity ? 1 : Math.abs(metrics.imageDistance)))
  const objectX = 310 - values.objectDistance * lensScale
  const imageX = metrics.imageAtInfinity
    ? (metrics.lensType === 0 ? 555 : 65)
    : Math.max(45, Math.min(575, 310 + metrics.imageDistance * lensScale))
  const axisY = 145
  const objectY = axisY - values.objectHeight * lensScale
  const imageHeightPx = metrics.imageAtInfinity ? 0 : Math.max(-95, Math.min(95, metrics.imageHeight * lensScale))
  const imageY = axisY - imageHeightPx
  const centralRayY = Math.max(12, Math.min(208, axisY + (axisY - objectY) * 250 / Math.max(1, 310 - objectX)))
  const virtualRayY = Math.max(12, Math.min(208, objectY + (objectY - imageY) * 250 / Math.max(1, 310 - imageX)))
  const colorNames = ['#e45757', '#53a76d', '#5278d4']

  return (
    <svg viewBox="0 0 620 220" role="img" aria-label={`Interactive ${kind} lens simulation`}>
      {(kind === 'parts' || kind === 'focus') && <>
        <path d="M55 112H565" stroke="#8a96aa" strokeWidth="2"/>
        {values.lensType === 0
          ? <path d="M310 42Q258 112 310 182Q362 112 310 42Z" fill="#cfeaf5" stroke="#648da5" strokeWidth="3"/>
          : <><path d="M292 42Q321 112 292 182" fill="none" stroke="#648da5" strokeWidth="4"/><path d="M328 42Q299 112 328 182" fill="none" stroke="#648da5" strokeWidth="4"/></>}
        <circle cx="310" cy="112" r="5" fill="#715fc5"/>
        <circle cx={310 - values.focalLength * 5} cy="112" r="5" fill="#e29d49"/><circle cx={310 + values.focalLength * 5} cy="112" r="5" fill="#e29d49"/>
        <circle cx={310 - values.focalLength * 10} cy="112" r="4" fill="#8e99ab"/><circle cx={310 + values.focalLength * 10} cy="112" r="4" fill="#8e99ab"/>
        {kind === 'focus' && values.lensType === 0 && <><path d={`M80 65H310L${310 + values.focalLength * 5} 112M80 112H${310 + values.focalLength * 5} 112M80 159H310L${310 + values.focalLength * 5} 112`} fill="none" stroke="#e1a044" strokeWidth="3"/></>}
        {kind === 'focus' && values.lensType === 1 && <><path d="M80 65H310L540 28M80 112H310L540 112M80 159H310L540 196" fill="none" stroke="#e1a044" strokeWidth="3"/><path d={`M${310 - values.focalLength * 5} 112L310 112M${310 - values.focalLength * 5} 112L80 65M${310 - values.focalLength * 5} 112L80 159`} fill="none" stroke="#8f80d0" strokeDasharray="5 5" strokeWidth="2"/></>}
        <text x="310" y="207" textAnchor="middle" className="svg-note">{values.lensType ? 'Diverging lens · virtual focus' : 'Converging lens · real focus'} · f = {values.focalLength} cm</text>
        <text x="310" y="98" textAnchor="middle" className="svg-small">O</text>
        <text x={310 - values.focalLength * 5} y="99" textAnchor="middle" className="svg-small">F₁</text><text x={310 + values.focalLength * 5} y="99" textAnchor="middle" className="svg-small">F₂</text>
        {kind === 'parts' && <><text x={310 - values.focalLength * 10} y="135" textAnchor="middle" className="svg-small">C₁</text><text x={310 + values.focalLength * 10} y="135" textAnchor="middle" className="svg-small">C₂</text><text x="310" y="28" textAnchor="middle" className="svg-note">Principal axis · optical centre · focal points</text></>}
      </>}
      {(kind === 'convex' || kind === 'concave' || kind === 'equation') && <>
        <path d="M45 145H575" stroke="#8a96aa" strokeWidth="2"/>
        {metrics.lensType === 0
          ? <path d="M310 45Q275 112 310 180Q345 112 310 45Z" fill="#d9eef7" stroke="#668fa8" strokeWidth="3"/>
          : <><path d="M294 45Q316 112 294 180" fill="none" stroke="#668fa8" strokeWidth="4"/><path d="M326 45Q304 112 326 180" fill="none" stroke="#668fa8" strokeWidth="4"/></>}
        <path d="M310 50V180" stroke="#9eb4c3" strokeWidth="2" strokeDasharray="4 4"/>
        <circle cx={310 - metrics.signedFocalLength * lensScale} cy="145" r="4" fill="#c28b45"/><circle cx={310 + metrics.signedFocalLength * lensScale} cy="145" r="4" fill="#c28b45"/>
        {metrics.imageDistance < 0
          ? <><path d={`M${objectX} ${objectY}L560 ${centralRayY}M310 ${objectY}L560 ${virtualRayY}`} fill="none" stroke="#725dc5" strokeWidth="3"/><path d={`M${imageX} ${imageY}L560 ${centralRayY}M${imageX} ${imageY}L310 ${objectY}`} fill="none" stroke="#8f80d0" strokeWidth="2" strokeDasharray="5 4"/></>
          : <path d={`M${objectX} ${objectY}L310 145L${imageX} ${imageY}M${objectX} ${objectY}H310L${imageX} ${imageY}`} fill="none" stroke="#725dc5" strokeWidth="3"/>}
        {metrics.imageAtInfinity && <path d={`M310 ${objectY}L560 ${objectY}`} fill="none" stroke="#e29d49" strokeWidth="3" markerEnd="url(#lens-arrow)"/>}
        <path d={`M${objectX} ${axisY}V${objectY}`} stroke="#e08e4d" strokeWidth="5" markerEnd="url(#lens-arrow)"/>
        <path d={`M${imageX} ${axisY}V${imageY}`} stroke={metrics.imageDistance < 0 ? '#5d9c79' : '#d76060'} strokeWidth="5" markerEnd="url(#lens-arrow)"/>
        <text x={objectX} y="197" textAnchor="middle" className="svg-small">object · {values.objectDistance} cm</text>
        <text x={imageX} y={imageY < axisY ? imageY - 10 : imageY + 18} textAnchor="middle" className="svg-small">{metrics.imageAtInfinity ? 'image at ∞' : `image · ${metrics.imageDistance.toFixed(1)} cm`}</text>
        <text x="310" y="28" textAnchor="middle" className="svg-note">{metrics.lensType ? 'Concave lens' : 'Convex lens'} · {metrics.imageAtInfinity ? 'parallel rays' : metrics.imageDistance > 0 ? 'real, inverted image' : 'virtual, upright image'}</text>
      </>}
      {kind === 'power' && <>
        {values.powerOne !== 0 && <path d="M180 63V177" stroke={values.powerOne > 0 ? '#5b9ab2' : '#a47dc2'} strokeWidth="8"/>}
        {values.powerTwo !== 0 && <path d="M310 63V177" stroke={values.powerTwo > 0 ? '#5b9ab2' : '#a47dc2'} strokeWidth="8"/>}
        {values.powerThree !== 0 && <path d="M440 63V177" stroke={values.powerThree > 0 ? '#5b9ab2' : '#a47dc2'} strokeWidth="8"/>}
        <text x="180" y="48" textAnchor="middle" className="svg-small">{values.powerOne.toFixed(1)} D</text><text x="310" y="48" textAnchor="middle" className="svg-small">{values.powerTwo.toFixed(1)} D</text><text x="440" y="48" textAnchor="middle" className="svg-small">{values.powerThree.toFixed(1)} D</text>
        <path d="M110 145H510" stroke="#8a96aa" strokeWidth="2" markerEnd="url(#lens-arrow)"/>
        <text x="310" y="208" textAnchor="middle" className="svg-formula">P total = {metrics.combinedPower.toFixed(1)} D</text>
      </>}
      {kind === 'eye' && <>
        <ellipse cx="330" cy="112" rx="190" ry="78" fill="#eef7fb" stroke="#7798ad" strokeWidth="4"/>
        <path d="M180 55Q145 112 180 169" fill="none" stroke="#6e9fb7" strokeWidth="8"/>
        <ellipse cx="260" cy="112" rx="23" ry={metrics.pupilDiameter * 4} fill="#b9dbe8" stroke="#668da2" strokeWidth="3"/>
        <path d="M295 72Q320 112 295 152Q350 112 295 72Z" fill="#d8eff7" stroke="#617f9d" strokeWidth="3"/>
        <path d="M500 45V179" stroke="#d17b75" strokeWidth="6"/>
        <path d="M80 78L295 94L500 92M80 145L295 130L500 132" fill="none" stroke="#e19d49" strokeWidth="3"/>
        <text x="177" y="205" className="svg-small">cornea</text><text x="255" y="205" className="svg-small">iris/pupil</text><text x="335" y="205" className="svg-small">lens</text><text x="487" y="205" className="svg-small">retina</text>
        <text x="330" y="30" textAnchor="middle" className="svg-note">Accommodation focuses the image onto the retina</text>
      </>}
      {kind === 'vision' && <>
        <ellipse cx="410" cy="112" rx="150" ry="76" fill="#eff8fb" stroke="#7798ad" strokeWidth="4"/>
        <path d="M292 53Q270 112 292 171" fill="none" stroke="#568ca8" strokeWidth="7"/>
        <path d="M505 45V179" stroke="#d17b75" strokeWidth="6"/>
        <path d={`M75 82L292 98L${values.visionDefect === 0 ? 445 : values.visionDefect === 1 ? 540 : 505} 112M75 142L292 126L${values.visionDefect === 0 ? 445 : values.visionDefect === 1 ? 540 : 505} 112`} fill="none" stroke="#e39c48" strokeWidth="3"/>
        <path d="M190 68Q178 112 190 156" fill="none" stroke={metrics.correctionPower < 0 ? '#8e6abd' : '#5e9bad'} strokeWidth="5"/>
        <text x="190" y="194" textAnchor="middle" className="svg-small">{metrics.correctionPower < 0 ? 'concave correction' : 'convex correction'}</text>
        <text x="410" y="30" textAnchor="middle" className="svg-note">{['Myopia: focus before retina', 'Hypermetropia: focus behind retina', 'Presbyopia: near focus needs help'][values.visionDefect]}</text>
      </>}
      {kind === 'apparent' && <>
        <circle cx="105" cy="110" r="22" fill="#d8e6f4" stroke="#6c8ca5" strokeWidth="3"/>
        <path d="M150 70V150M105 110L150 70M105 110L150 150" stroke="#e4a247" strokeWidth="3"/>
        <path d="M400 48V172" stroke="#70819a" strokeWidth="5"/><circle cx="400" cy="110" r="28" fill="#eef7fb" stroke="#7798ad" strokeWidth="4"/>
        <path d="M150 70L400 110M150 150L400 110" stroke="#705cc2" strokeWidth="2"/>
        <text x="105" y="190" textAnchor="middle" className="svg-small">object</text><text x="400" y="198" textAnchor="middle" className="svg-small">eye</text>
        <text x="280" y="210" textAnchor="middle" className="svg-note">Apparent angle ≈ {metrics.apparentAngle.toFixed(2)}°</text>
      </>}
      {kind === 'magnifier' && <>
        <path d="M300 48Q250 112 300 176Q350 112 300 48Z" fill="#d9eef7" stroke="#668fa8" strokeWidth="4"/>
        <path d="M80 145V105M80 105L300 105L530 65M80 105L300 145L530 145" fill="none" stroke="#e2a04b" strokeWidth="3"/>
        <path d="M530 65L300 105M530 145L300 145" fill="none" stroke="#816bc6" strokeWidth="2" strokeDasharray="6 5"/>
        <text x="300" y="205" textAnchor="middle" className="svg-formula">Approximate magnification {metrics.magnifierPower.toFixed(1)}×</text>
        <text x="80" y="168" textAnchor="middle" className="svg-small">tiny object</text>
      </>}
      {kind === 'microscope' && <>
        <path d="M195 55Q175 112 195 169M405 55Q385 112 405 169" stroke="#638da5" strokeWidth="8" fill="none"/>
        <path d="M75 145V125M75 125L195 145L300 70L405 145L535 115M75 125L195 125L300 70L405 125L535 95" fill="none" stroke="#e09b49" strokeWidth="3"/>
        <path d="M75 145V125" stroke="#d36760" strokeWidth="6"/>
        <circle cx="300" cy="70" r="6" fill="#705cc5"/>
        <text x="195" y="194" textAnchor="middle" className="svg-small">objective</text><text x="405" y="194" textAnchor="middle" className="svg-small">eyepiece</text>
        <text x="310" y="30" textAnchor="middle" className="svg-formula">Total magnification ≈ {metrics.microscopeMagnification.toFixed(0)}×</text>
      </>}
      {kind === 'telescope' && <>
        <path d="M205 50V175M420 65V160" stroke="#608da6" strokeWidth="9"/>
        <path d="M70 76L205 76L310 112L420 112L550 92M70 145L205 145L310 112L420 112L550 132" fill="none" stroke="#e0a047" strokeWidth="3"/>
        <path d="M70 76L205 76L310 112M70 145L205 145L310 112" fill="none" stroke="#a3b8c5" strokeWidth="2" strokeDasharray="5 4"/>
        <text x="205" y="197" textAnchor="middle" className="svg-small">large objective</text><text x="420" y="183" textAnchor="middle" className="svg-small">eyepiece</text>
        <text x="310" y="30" textAnchor="middle" className="svg-formula">{metrics.telescopeMagnification.toFixed(1)}× angular magnification</text>
      </>}
      {kind === 'applications' && <>
        <path d="M125 75H475V151H125z" fill="#f3f6fb" stroke="#aab4c6" strokeWidth="3"/>
        <path d="M235 64V162" stroke="#668fa8" strokeWidth="8"/>
        <circle cx="145" cy="112" r="20" fill="#e8b55f"/>
        {values.application < 2
          ? <><path d="M165 94L235 94L355 112M165 130L235 130L355 112" fill="none" stroke="#e09b49" strokeWidth="3"/><rect x="350" y="86" width="12" height="52" rx="4" fill="#755fc2"/><text x="356" y="175" textAnchor="middle" className="svg-small">{values.application === 0 ? 'sensor' : 'screen'}</text></>
          : <><path d="M165 94L235 100L472 70M165 130L235 124L472 154" fill="none" stroke="#e09b49" strokeWidth="3"/><path d="M472 70L235 100M472 154L235 124" fill="none" stroke="#7d6ac3" strokeWidth="2" strokeDasharray="5 4"/><text x="480" y="185" textAnchor="middle" className="svg-small">{values.application === 2 ? 'wide virtual view' : 'wide beam'}</text></>}
        <text x="235" y="195" textAnchor="middle" className="svg-small">{values.application < 2 ? 'convex lens' : 'concave / diverging lens'}</text>
        <text x="310" y="30" textAnchor="middle" className="svg-note">{['Camera', 'Projector', 'Peephole', 'Torch'][values.application]} · choose the ray behavior</text>
      </>}
      {kind === 'persistence' && <>
        {Array.from({ length: Math.max(1, Math.min(5, Math.ceil(metrics.persistenceImages))) }, (_, i) => <g key={i} opacity={Math.max(.15, 1 - i * .17)}><circle cx={135 + i * 75} cy="105" r="24" fill={i === 0 ? '#e5b55d' : '#c5c6e8'}/><path d={`M${135 + i * 75} 130V170`} stroke="#687694" strokeWidth="5"/></g>)}
        <path d="M90 190H530" stroke="#8b96a8" strokeWidth="2" markerEnd="url(#lens-arrow)"/>
        <text x="310" y="45" textAnchor="middle" className="svg-note">{values.flickerFrequency} images each second</text>
        <text x="310" y="213" textAnchor="middle" className="svg-formula">{metrics.persistenceImages.toFixed(2)} impressions in 1/16 s</text>
      </>}
      {kind === 'colour' && <>
        <rect x="85" y="55" width="450" height="112" rx="18" fill={`hsl(${[0,120,225][values.coneColour]} 75% ${Math.max(28, 82 - values.colourLight * .45)}%)`} stroke="#9aa7bc" strokeWidth="3"/>
        <circle cx="180" cy="110" r="34" fill="#8db0cc" opacity={Math.max(.15, metrics.rodResponse / 100)}/>
        <circle cx="310" cy="110" r="34" fill={colorNames[values.coneColour]} opacity={Math.max(.12, metrics.coneResponse / 100)}/>
        <circle cx="440" cy="110" r="34" fill="#e9b55b" opacity={Math.max(.12, metrics.coneResponse / 100)}/>
        <text x="180" y="174" textAnchor="middle" className="svg-small">rods</text><text x="310" y="174" textAnchor="middle" className="svg-small">cones</text><text x="440" y="174" textAnchor="middle" className="svg-small">brain signal</text>
        <text x="310" y="32" textAnchor="middle" className="svg-note">Dim light → brightness; bright light → colour detail</text>
      </>}
      <defs><marker id="lens-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6958bd"/></marker></defs>
    </svg>
  )
}

const metallurgyDefaults = {
  sample: 0, metalChoice: 2, metalReaction: 0, reactionAcid: 0,
  displacementA: 6, displacementB: 9, compound: 0, ionicState: 0,
  nonmetal: 0, oxygenSupply: 1,
  oreMass: 1000, oreGrade: 40, recovery: 85, separationMethod: 0,
  extractionMetal: 0, oreType: 0, bauxiteProcess: 0, bauxiteMass: 1000,
  bauxiteGrade: 50, bauxiteRecovery: 90,
  electrolysisCurrent: 100, electrolysisHours: 4, electrolysisEfficiency: 90,
  oxideMass: 1, aluminiumMass: 0.5,
  refiningCurrent: 10, refiningHours: 2, refiningEfficiency: 95,
  platingMetal: 0, platingCurrent: 2, platingMinutes: 30, platingArea: 100, platingEfficiency: 90,
  corrosionMetal: 0, humidity: 60, oxygenLevel: 70, saltLevel: 10, exposureDays: 30,
  protection: 0, coatingIntegrity: 90, zincRemaining: 80,
  alloyType: 0, alloyBatch: 10,
}

const reactivitySeries = [
  { metal: 'K', rank: 0 }, { metal: 'Na', rank: 1 }, { metal: 'Ca', rank: 2 },
  { metal: 'Mg', rank: 3 }, { metal: 'Al', rank: 4 }, { metal: 'Zn', rank: 5 },
  { metal: 'Fe', rank: 6 }, { metal: 'Sn', rank: 7 }, { metal: 'Pb', rank: 8 },
  { metal: 'Cu', rank: 9 }, { metal: 'Hg', rank: 10 }, { metal: 'Ag', rank: 11 },
  { metal: 'Au', rank: 12 },
]

const metalSamples = [
  { name: 'Copper', className: 'Metal', state: 'solid', lustre: 'shiny', conducts: 'excellent', shape: 'malleable and ductile', heat: 'high' },
  { name: 'Aluminium', className: 'Metal', state: 'solid', lustre: 'shiny', conducts: 'good', shape: 'malleable and ductile', heat: 'high' },
  { name: 'Iron', className: 'Metal', state: 'solid', lustre: 'shiny when polished', conducts: 'good', shape: 'malleable', heat: 'high' },
  { name: 'Mercury', className: 'Metal exception', state: 'liquid at room temperature', lustre: 'shiny', conducts: 'good', shape: 'liquid', heat: 'moderate' },
  { name: 'Graphite', className: 'Nonmetal exception', state: 'solid', lustre: 'dark', conducts: 'conducts electricity', shape: 'brittle', heat: 'good' },
  { name: 'Diamond', className: 'Nonmetal exception', state: 'solid', lustre: 'shiny', conducts: 'electrical insulator', shape: 'extremely hard', heat: 'excellent' },
  { name: 'Bromine', className: 'Nonmetal exception', state: 'liquid at room temperature', lustre: 'not metallic', conducts: 'poor', shape: 'liquid', heat: 'poor' },
]

const compoundModels = [
  { formula: 'NaCl', positive: 'Na⁺', negative: 'Cl⁻', cations: 1, anions: 1, transfer: 1 },
  { formula: 'MgCl₂', positive: 'Mg²⁺', negative: 'Cl⁻', cations: 1, anions: 2, transfer: 2 },
  { formula: 'Al₂O₃', positive: 'Al³⁺', negative: 'O²⁻', cations: 2, anions: 3, transfer: 6 },
  { formula: 'KBr', positive: 'K⁺', negative: 'Br⁻', cations: 1, anions: 1, transfer: 1 },
]

function getMetallurgyMetrics(values) {
  const sample = metalSamples[values.sample]
  const metal = ['Na', 'Ca', 'Mg', 'Zn', 'Fe', 'Cu', 'Ag', 'Au'][values.metalChoice]
  const reactions = [
    {
      label: 'oxygen',
      result: {
        Na: '4Na + O₂ → 2Na₂O', Ca: '2Ca + O₂ → 2CaO', Mg: '2Mg + O₂ → 2MgO',
        Zn: '2Zn + O₂ → 2ZnO', Fe: '3Fe + 2O₂ → Fe₃O₄', Cu: '2Cu + O₂ → 2CuO',
        Ag: 'No simple oxide reaction in this model', Au: 'No reaction with oxygen in ordinary conditions',
      }[metal],
      note: 'Metals react with oxygen to form metal oxides; many metal oxides form alkaline solutions with water.',
    },
    {
      label: 'cold water',
      result: {
        Na: '2Na + 2H₂O → 2NaOH + H₂ + heat', Ca: 'Ca + 2H₂O → Ca(OH)₂ + H₂',
        Mg: 'Very slow with cold water', Zn: 'No reaction with cold water', Fe: 'No reaction with cold water',
        Cu: 'No reaction', Ag: 'No reaction', Au: 'No reaction',
      }[metal],
      note: 'Reactions vary greatly. Sodium and potassium react dangerously vigorously; this is a paper model only, not an experiment.',
    },
    {
      label: 'steam',
      result: {
        Na: 'Not modelled: reacts very vigorously with water', Ca: 'Ca + H₂O(g) → CaO + H₂',
        Mg: 'Mg + H₂O(g) → MgO + H₂', Zn: 'Zn + H₂O(g) → ZnO + H₂',
        Fe: '3Fe + 4H₂O(g) → Fe₃O₄ + 4H₂', Cu: 'No reaction', Ag: 'No reaction', Au: 'No reaction',
      }[metal],
      note: 'Some moderately reactive metals react with steam, forming an oxide and hydrogen.',
    },
    {
      label: 'dilute hydrochloric acid',
      result: {
        Na: '2Na + 2HCl → 2NaCl + H₂', Ca: 'Ca + 2HCl → CaCl₂ + H₂',
        Mg: 'Mg + 2HCl → MgCl₂ + H₂', Zn: 'Zn + 2HCl → ZnCl₂ + H₂',
        Fe: 'Fe + 2HCl → FeCl₂ + H₂', Cu: 'No hydrogen displacement', Ag: 'No hydrogen displacement', Au: 'No hydrogen displacement',
      }[metal],
      note: 'Metals above hydrogen in the reactivity series can release hydrogen from dilute non-oxidizing acids.',
    },
    {
      label: 'nitric acid',
      result: metal === 'Cu'
        ? values.reactionAcid === 0 ? 'Cu + 4HNO₃(conc.) → Cu(NO₃)₂ + 2NO₂ + 2H₂O' : '3Cu + 8HNO₃(dil.) → 3Cu(NO₃)₂ + 2NO + 4H₂O'
        : metal === 'Au' ? 'Gold is not dissolved by nitric acid alone' : 'Oxidizing acid: products depend on metal and acid concentration',
      note: 'Nitric acid is an oxidizing acid, so copper produces nitrogen oxides rather than hydrogen gas.',
    },
    {
      label: 'aqua regia',
      result: metal === 'Au' || metal === 'Ag' ? 'Can dissolve gold; freshly mixed HCl:HNO₃ is 3:1 by volume' : 'Strongly corrosive mixture; specialised chemistry, not a classroom activity',
      note: 'Aqua regia is highly corrosive and fuming. Shown only as textbook context—never prepare or handle it.',
    },
  ][values.metalReaction]
  const displacementA = reactivitySeries[values.displacementA]
  const displacementB = reactivitySeries[values.displacementB]
  const displacementOccurs = displacementA.rank < displacementB.rank
  const compound = compoundModels[values.compound]
  const ionicConductivity = values.ionicState === 0 ? 'does not conduct: ions are fixed in the solid lattice' : values.ionicState === 3 ? 'does not conduct in this nonpolar solvent model' : 'conducts: ions can move in the molten material or aqueous solution'
  const nonmetal = ['Carbon', 'Sulfur', 'Chlorine', 'Nitrogen'][values.nonmetal]
  const nonmetalReaction = values.nonmetal === 0
    ? values.oxygenSupply ? 'C + O₂ → CO₂ (complete combustion)' : '2C + O₂ → 2CO (limited oxygen)'
    : values.nonmetal === 1 ? 'S + O₂ → SO₂ (acidic oxide)'
      : values.nonmetal === 2 ? ['Cl₂ + H₂O ⇌ HOCl + HCl', 'Cl₂ + 2HBr → 2HCl + Br₂', 'Nonmetal/acid reaction selected', 'No reaction in this simplified model'][values.oxygenSupply]
        : 'N₂ + 3H₂ ⇌ 2NH₃ (requires suitable conditions and catalyst)'
  const valuableMass = values.oreMass * values.oreGrade / 100
  const recoveredMineral = valuableMass * values.recovery / 100
  const tailingsMass = values.oreMass - recoveredMineral
  const separationNames = ['Wilfley table', 'Hydraulic separation', 'Magnetic separation', 'Froth flotation', 'Leaching']
  const separationDescriptions = [
    'Water carries away lighter gangue; heavier ore particles settle or are caught by riffles.',
    'A water jet carries lighter gangue upward and out while heavier ore particles collect below.',
    'A magnet attracts magnetic components; nonmagnetic particles follow another path.',
    'Hydrophobic sulphide ore attaches to oil-coated bubbles and rises in froth; wettable gangue stays in water.',
    'A selective solution dissolves the wanted compound while insoluble gangue can be filtered away.',
  ]
  const extractionMetal = ['Potassium', 'Sodium', 'Aluminium', 'Zinc', 'Iron', 'Copper', 'Mercury', 'Gold'][values.extractionMetal]
  const extractionRoute = [
    'Electrolyse a molten salt: very reactive metal ions need electrons supplied at the cathode.',
    'Electrolyse a molten salt: very reactive metal ions need electrons supplied at the cathode.',
    'Concentrate bauxite, convert it to alumina, then electrolyse molten alumina with cryolite.',
    'Roast/calcine the ore to an oxide, then reduce the oxide with carbon or another reductant.',
    'Roast/calcine the ore to an oxide, then reduce the oxide with carbon or another reductant.',
    'A less reactive sulphide may be heated in air and then self-reduced; native copper is uncommon.',
    'Cinnabar (HgS) is heated in air; mercury vapour forms and is condensed in industrial processing.',
    'Very unreactive gold can occur native; ore processing separates it from surrounding material.',
  ][values.extractionMetal]
  const oreMolarMass = values.oreType === 0 ? 97.44 : 125.39
  const oxideMolarMass = 81.38
  const gasMolarMass = values.oreType === 0 ? 64.07 : 44.01
  const oreMoles = values.oreMass * 1000 / oreMolarMass
  const zincOxideKg = oreMoles * oxideMolarMass / 1000
  const gasKg = oreMoles * gasMolarMass / 1000
  const oreReaction = values.oreType === 0 ? '2ZnS + 3O₂ → 2ZnO + 2SO₂' : 'ZnCO₃ → ZnO + CO₂'
  const aluminaRecoveredKg = values.bauxiteMass * values.bauxiteGrade / 100 * values.bauxiteRecovery / 100
  const aluminiumTheoreticalG = values.electrolysisCurrent * values.electrolysisHours * 3600 * 26.9815 / (3 * 96485)
  const aluminiumProducedG = aluminiumTheoreticalG * values.electrolysisEfficiency / 100
  const electrolysisEnergyKWh = 5 * values.electrolysisCurrent * values.electrolysisHours / 1000
  const oxideMoles = values.oxideMass * 1000 / 159.687
  const aluminiumMoles = values.aluminiumMass * 1000 / 26.9815
  const thermitExtent = Math.min(oxideMoles, aluminiumMoles / 2)
  const ironProducedKg = thermitExtent * 2 * 55.845 / 1000
  const oxideConsumedKg = thermitExtent * 159.687 / 1000
  const aluminiumConsumedKg = thermitExtent * 2 * 26.9815 / 1000
  const copperRefinedG = values.refiningCurrent * values.refiningHours * 3600 * 63.546 / (2 * 96485) * values.refiningEfficiency / 100
  const platingMetals = [
    { name: 'Copper', molarMass: 63.546, valence: 2, density: 8960 },
    { name: 'Silver', molarMass: 107.868, valence: 1, density: 10490 },
    { name: 'Gold', molarMass: 196.967, valence: 3, density: 19300 },
    { name: 'Nickel', molarMass: 58.693, valence: 2, density: 8908 },
  ]
  const selectedPlatingMetal = platingMetals[values.platingMetal]
  const platedMassG = values.platingCurrent * values.platingMinutes * 60 * selectedPlatingMetal.molarMass / (selectedPlatingMetal.valence * 96485) * values.platingEfficiency / 100
  const platingThicknessMicrometres = platedMassG / 1000 / selectedPlatingMetal.density / (values.platingArea / 10000) * 1e6
  const corrosionName = ['Iron', 'Copper', 'Silver', 'Aluminium', 'Gold'][values.corrosionMetal]
  const corrosionProduct = ['Hydrated iron oxide (rust)', 'Green copper patina (basic copper compounds)', 'Black silver sulfide (Ag₂S)', 'Thin aluminium oxide layer', 'No appreciable corrosion in ordinary air'][values.corrosionMetal]
  const corrosionFactor = [1, 0.65, 0.45, 0.2, 0][values.corrosionMetal]
  const corrosionRateIndex = corrosionFactor * values.humidity / 100 * values.oxygenLevel / 100 * (1 + values.saltLevel / 50) * Math.sqrt(values.exposureDays / 30)
  const coatingExposed = 1 - values.coatingIntegrity / 100
  const protectionRisk = [
    coatingExposed,
    coatingExposed * 1.1,
    (100 - values.zincRemaining) / 100,
    coatingExposed * 1.5,
    coatingExposed,
  ][values.protection]
  const alloyOptions = [
    { name: 'Bronze', parts: [['Copper', 90], ['Tin', 10]], note: 'A copper–tin alloy; the textbook example uses 90% copper and 10% tin.' },
    { name: 'Common 18/8 stainless steel', parts: [['Iron', 74], ['Chromium', 18], ['Nickel', 8]], note: 'Typical 18/8 steel is about 18% chromium and 8% nickel; exact recipes vary by grade.' },
    { name: 'Brass', parts: [['Copper', 70], ['Zinc', 30]], note: 'A copper–zinc alloy; composition varies with the intended use.' },
    { name: 'Amalgam (model)', parts: [['Silver', 50], ['Mercury', 50]], note: 'Amalgam means an alloy containing mercury; real formulations vary. This is a naming illustration only.' },
  ][values.alloyType]
  const alloyMasses = alloyOptions.parts.map(([, percent]) => values.alloyBatch * percent / 100)

  return {
    sample, metal, reaction: reactions, displacementA, displacementB, displacementOccurs,
    compound, ionicConductivity, nonmetal, nonmetalReaction, valuableMass,
    recoveredMineral, tailingsMass, separationNames, separationDescriptions,
    extractionMetal, extractionRoute, oreReaction, zincOxideKg, gasKg,
    aluminaRecoveredKg, aluminiumTheoreticalG, aluminiumProducedG,
    electrolysisEnergyKWh, ironProducedKg, oxideConsumedKg, aluminiumConsumedKg,
    copperRefinedG, selectedPlatingMetal, platedMassG, platingThicknessMicrometres,
    corrosionName, corrosionProduct, corrosionRateIndex,
    protectionRisk, alloyOptions, alloyMasses,
  }
}

function MetallurgyVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-metallurgy')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'Metals and nonmetals have useful patterns', kind: 'properties', body: 'Metals are often shiny, malleable, ductile and good conductors. Nonmetals often differ, but science has exceptions: graphite conducts electricity, diamond conducts heat, and mercury is a liquid metal.', how: 'Compare each sample’s state, appearance, conductivity and ability to change shape. A single property does not define every member of a group.', why: 'These properties help us choose materials for wires, cooking tools, buildings and many other uses.', example: 'Copper is a good electrical conductor; graphite is a nonmetal that also conducts electricity.', formula: 'Classify using a pattern of properties—not one rule alone.', question: 'Which nonmetal is a well-known electrical conductor?', choices: ['Graphite', 'Sulfur', 'Oxygen'], correct: 0 },
    { title: 'Metals react in different ways', kind: 'metal-reactions', body: 'Metals can react with oxygen, water, acids and other metal-salt solutions. How strongly they react depends on their position in the reactivity series.', how: 'Choose a metal and a reactant in the virtual model. Compare products: oxides with oxygen, hydrogen from some water or dilute-acid reactions, and salts in displacement reactions.', why: 'Reactivity helps predict safe storage, chemical products and how a metal can be extracted from its ore.', example: 'Magnesium reacts with dilute hydrochloric acid to form magnesium chloride and hydrogen.', formula: 'Metal + acid → salt + hydrogen (for suitable metals and acids)', question: 'What gas is often released when a suitable metal reacts with dilute HCl?', choices: ['Hydrogen', 'Oxygen', 'Nitrogen'], correct: 0 },
    { title: 'The reactivity series predicts displacement', kind: 'displacement', body: 'A more reactive metal can take the place of a less reactive metal in its compound. A less reactive metal cannot displace a more reactive one.', how: 'Compare the two metals’ positions in the series. If the solid metal is higher, predict a reaction; otherwise, no displacement.', why: 'Displacement tests help compare reactivity and explain metal coatings and extraction.', example: 'Iron is above copper, so iron displaces copper from copper sulfate solution.', formula: 'More reactive metal + less-reactive metal salt → new salt + displaced metal', question: 'Will iron displace copper from copper sulfate?', choices: ['Yes, iron is more reactive', 'No, copper is more reactive', 'Neither can react'], correct: 0 },
    { title: 'Electrons join metals and nonmetals', kind: 'electron-transfer', body: 'A metal atom can lose electrons to become a positive ion. A nonmetal can gain electrons to become a negative ion. Opposite charges attract and form an ionic compound.', how: 'Transfer enough electrons so each ion reaches a stable outer shell, then choose ion counts that make the total positive and negative charge balance.', why: 'This explains why NaCl contains Na⁺ and Cl⁻, while MgCl₂ needs two chloride ions for each magnesium ion.', example: 'Magnesium loses two electrons; two chlorine atoms each gain one, producing MgCl₂.', formula: 'Total positive charge + total negative charge = 0', question: 'What charge does a metal ion usually have after losing electrons?', choices: ['Positive', 'Negative', 'No charge ever'], correct: 0 },
    { title: 'Nonmetals form several kinds of compounds', kind: 'nonmetal-reactions', body: 'Many nonmetals form acidic oxides with oxygen. Carbon can form CO₂ when oxygen is plentiful or CO when oxygen is limited. Nonmetals generally do not react with water or dilute acids, though halogens are exceptions.', how: 'Select a nonmetal and reaction condition. The model shows common examples; actual reactions can need heat, pressure or catalysts.', why: 'The products explain acidic gases, combustion and important industrial chemistry.', example: 'Sulfur burns in oxygen to form sulfur dioxide, an acidic oxide.', formula: 'C + O₂ → CO₂ · 2C + O₂ → 2CO', question: 'What can carbon form when oxygen is limited?', choices: ['Carbon monoxide, CO', 'Only carbon dioxide', 'Sodium oxide'], correct: 0 },
    { title: 'Ionic compounds form ordered crystals', kind: 'ionic-properties', body: 'Positive and negative ions arrange in a repeating crystal lattice. Strong attraction holds the solid together, making many ionic substances hard and giving them high melting points.', how: 'In a solid, ions are locked in place and cannot carry current. When molten or dissolved in water, mobile ions can carry charge.', why: 'This links the particle picture to melting, dissolving and electrical conductivity.', example: 'Solid sodium chloride does not conduct, but molten or dissolved sodium chloride can.', formula: 'Mobile ions → electrical conduction', question: 'Why can molten salt conduct electricity?', choices: ['Its ions can move', 'Its ions disappear', 'It becomes a metal wire'], correct: 0 },
    { title: 'Ore contains valuable mineral and gangue', kind: 'ores', body: 'A mineral is a naturally occurring substance containing a metal compound. An ore is a mineral from which a metal can be extracted economically. Unwanted rocky material is called gangue.', how: 'Estimate how much desired mineral is in a sample, then separate as much gangue as practical before extraction.', why: 'Concentrating the ore saves energy, chemicals and transport.', example: 'Bauxite is the main ore of aluminium; it contains alumina along with impurities such as iron oxide and silica.', formula: 'Ore = useful mineral + gangue', question: 'What is the unwanted rocky material mixed with ore called?', choices: ['Gangue', 'Alloy', 'Anode'], correct: 0 },
    { title: 'Choose a method to concentrate ore', kind: 'concentration', body: 'Concentration removes gangue before metal extraction. Methods use differences in weight, magnetism, surface wetting or selective solubility.', how: 'Compare Wilfley-table and hydraulic gravity separation, magnetic separation, froth flotation and leaching. Recovery in the model is illustrative, not plant data.', why: 'Different ores need different separation methods; one technique cannot be used for every ore.', example: 'Froth flotation concentrates some sulphide ores because ore particles attach to oil-coated bubbles.', formula: 'Concentrated ore = useful mineral with less gangue', question: 'Which method is commonly used for sulphide ores?', choices: ['Froth flotation', 'Only hand sorting', 'Electroplating'], correct: 0 },
    { title: 'Reactivity decides the extraction route', kind: 'extraction-route', body: 'Metallurgy includes extracting metals from ores and purifying them. Highly reactive metals are difficult to reduce with carbon, while many moderately reactive oxides can be reduced chemically.', how: 'Use the reactivity series: very reactive metals generally need electrolysis; moderately reactive metals can often be reduced from oxides; very unreactive metals may occur native.', why: 'Choosing the route depends on chemistry and can greatly affect energy use and pollution.', example: 'Aluminium is extracted by electrolysis; zinc oxide can be reduced using carbon. Mercury is obtained from cinnabar by heating in air.', formula: 'Ore concentration → extraction/reduction → refining', question: 'How is a very reactive metal such as aluminium commonly extracted?', choices: ['Electrolysis', 'Simple filtering', 'Cooling the ore'], correct: 0 },
    { title: 'Roasting and calcination prepare ores', kind: 'roasting', body: 'Roasting strongly heats a sulphide ore in air to make an oxide. Calcination heats a carbonate ore with limited or no air to make an oxide.', how: 'Choose the ore: zinc sulfide releases sulfur dioxide during roasting; zinc carbonate releases carbon dioxide during calcination.', why: 'Metal oxides are often easier to reduce to metal than sulphides or carbonates.', example: 'ZnCO₃ → ZnO + CO₂ is calcination; 2ZnS + 3O₂ → 2ZnO + 2SO₂ is roasting.', formula: 'Sulphide + oxygen → oxide + SO₂ · carbonate → oxide + CO₂', question: 'Which process heats a sulphide ore in air?', choices: ['Roasting', 'Calcination', 'Electroplating'], correct: 0 },
    { title: 'Bauxite is purified before aluminium is made', kind: 'bauxite', body: 'Bauxite contains hydrated alumina mixed with impurities. In Bayer’s or Hall’s process, a suitable alkaline solution dissolves the alumina-bearing material so insoluble impurities can be filtered away.', how: 'Alumina is amphoteric: it reacts with both acids and bases. The alkaline solution is processed to precipitate aluminium hydroxide, then heating removes water and produces alumina (Al₂O₃).', why: 'Aluminium is highly reactive, so the ore must first be concentrated and converted into alumina.', example: 'Bayer’s process leaches bauxite with hot concentrated sodium hydroxide; the textbook also describes Hall’s sodium-carbonate route.', formula: 'Al(OH)₃ → Al₂O₃ + 3H₂O (on heating)', question: 'What is the main aluminium compound obtained before electrolysis?', choices: ['Alumina, Al₂O₃', 'Copper sulfate', 'Iron sulfide'], correct: 0 },
    { title: 'Electrolysis extracts aluminium from alumina', kind: 'aluminium', body: 'Aluminium ions gain electrons at the cathode and become molten aluminium. Oxide ions lose electrons at the anode. Cryolite and fluorspar help lower the operating temperature of the melt.', how: 'The model uses Faraday’s law to estimate deposited aluminium from current and time. It also shows why carbon anodes are gradually consumed.', why: 'This explains why aluminium extraction uses substantial electricity and why anodes need replacement.', example: 'Al³⁺ + 3e⁻ → Al at the cathode; 2O²⁻ → O₂ + 4e⁻ at the anode.', formula: 'm = ItM/(zF) · z = 3 for Al³⁺', question: 'Where is aluminium deposited during electrolysis?', choices: ['Cathode', 'Anode', 'Ore surface before electrolysis'], correct: 0 },
    { title: 'Reduction transfers oxygen or electrons', kind: 'redox', body: 'Reduction of a metal ion means gaining electrons. A reducing agent supplies those electrons. The thermit reaction uses aluminium to remove oxygen from iron oxide and releases heat.', how: 'Balance the equation and compare reactant amounts to find which reactant limits the theoretical iron yield. This is a virtual stoichiometry model, not an experiment guide.', why: 'Redox reactions help extract moderately reactive metals and are used in specialised welding.', example: 'Fe₂O₃ + 2Al → 2Fe + Al₂O₃ + heat.', formula: 'Fe₂O₃ + 2Al → 2Fe + Al₂O₃', question: 'In the thermit reaction, which metal removes oxygen from iron oxide?', choices: ['Aluminium', 'Copper', 'Silver'], correct: 0 },
    { title: 'Electrolytic refining purifies metal', kind: 'refining', body: 'Impure copper can be used as the anode and a thin pure copper sheet as the cathode in a copper-ion solution. Copper moves from the anode to the cathode; some impurities collect as anode sludge.', how: 'Current and time determine the theoretical copper transfer. The efficiency control estimates less-than-perfect deposition.', why: 'Refining produces high-purity metal needed for uses such as electrical wiring.', example: 'Cu²⁺ + 2e⁻ → Cu deposits on the cathode.', formula: 'm = ItM/(zF) · z = 2 for Cu²⁺', question: 'Where does purified copper deposit?', choices: ['On the cathode', 'On the anode', 'In the power switch'], correct: 0 },
    { title: 'Electroplating deposits a thin metal layer', kind: 'plating', body: 'Electroplating uses electricity to coat an object with another metal. The object being coated is the cathode; metal ions in solution gain electrons and form a thin layer on it.', how: 'Faraday’s law relates current and time to deposited mass. The model estimates an even coating thickness from plated mass and surface area.', why: 'Silver-plated spoons and gold-plated ornaments use this process for appearance and surface properties.', example: 'Ag⁺ + e⁻ → Ag deposits silver on the cathode.', formula: 'm = ItM/(zF) · thickness = plated volume / area', question: 'In electroplating, which electrode is the object being coated?', choices: ['Cathode', 'Anode', 'Neither electrode'], correct: 0 },
    { title: 'Corrosion changes metals over time', kind: 'corrosion', body: 'Corrosion is damage caused when a metal reacts with its surroundings. Iron rusts in moist air; copper can turn green, silver can turn black, and aluminium forms a thin oxide layer.', how: 'Water, oxygen, salts and time affect corrosion. Different metals form different surface products; noble metals such as gold resist ordinary corrosion. Mild acids such as lemon juice can help remove basic green copper deposits.', why: 'Corrosion can weaken structures, damage tools and create large repair costs.', example: 'Rust is hydrated iron oxide; damp conditions help it form.', formula: 'Iron + oxygen + water → hydrated iron oxide (rust)', question: 'What two conditions help iron rust?', choices: ['Oxygen and moisture', 'Darkness and sound', 'Only dry nitrogen'], correct: 0 },
    { title: 'Coatings protect metals in different ways', kind: 'protection', body: 'Paint, oil and grease act as barriers. Galvanizing coats iron with zinc, which can protect iron sacrificially. Tin or a less-reactive plating can behave differently if scratched.', how: 'Choose a coating and change its integrity. A damaged barrier exposes metal; zinc can still protect nearby iron while zinc remains.', why: 'The best protection depends on the object, environment, coating damage and whether sacrificial protection is needed.', example: 'A zinc coating can protect an iron nail even at a small scratch until the zinc is used up.', formula: 'Barrier coating blocks air/water · zinc coating can act sacrificially', question: 'Which coating can sacrificially protect scratched iron?', choices: ['Zinc', 'Tin', 'Paint alone'], correct: 0 },
    { title: 'Alloys combine ingredients for useful properties', kind: 'alloys', body: 'An alloy is a mixture of a metal with other elements. The ingredients and proportions can change strength, hardness and corrosion resistance.', how: 'Select an alloy and batch size to calculate ingredient masses. Recipe percentages are approximate; real grades vary.', why: 'Alloys are used when pure metals do not have the combination of properties needed.', example: 'Bronze can be about 90% copper and 10% tin. Common 18/8 stainless steel contains about 18% chromium and 8% nickel.', formula: 'Ingredient mass = total alloy mass × ingredient percentage', question: 'What elements form the textbook bronze example?', choices: ['Copper and tin', 'Iron and oxygen', 'Gold and silver only'], correct: 0 },
  ]
  const currentPage = pages[page]
  const metrics = getMetallurgyMetrics(metallurgyDefaults)
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${currentPage.title}. ${currentPage.body} How it works: ${currentPage.how} Example: ${currentPage.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.84
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = choiceIndex => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === currentPage.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-metallurgy', JSON.stringify(next))
    }
  }
  const movePage = next => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book metallurgy-book">
      <div className="visual-top"><span>CHAPTER 08 · METALWORKS LAB {page + 1} · {currentPage.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{currentPage.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><MetallurgyDiagram kind={currentPage.kind} values={metallurgyDefaults} metrics={metrics} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Let us investigate!</span>
          <p>{currentPage.body}</p>
          <div className="picture-why"><b>How it works</b><p>{currentPage.how}</p></div>
          <div className="picture-example"><b>Worked example</b><p>{currentPage.example}</p></div>
          <div className="picture-formula"><b>Key relationship</b><code>{currentPage.formula}</code></div>
          <div className="picture-why"><b>Why it matters</b><p>{currentPage.why}</p></div>
        </aside>
      </div>
      <AdvancedMetallurgySimulation key={currentPage.kind} kind={currentPage.kind} />
      <section className="mini-check">
        <div className="mini-mascot">⚒️</div>
        <div className="mini-question">
          <span>QUICK CHECK · MODEL {page + 1}</span><b>{currentPage.question}</b>
          <div className="mini-options">{currentPage.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === currentPage.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === currentPage.correct ? 'mini-right' : 'mini-wrong'}>{answer === currentPage.correct ? 'Correct! You earned a star.' : `Review the model: ${currentPage.choices[currentPage.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous model</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open model ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next model →</button>
      </div>
    </div>
  )
}

function AdvancedMetallurgySimulation({ kind }) {
  const [values, setValues] = useState(metallurgyDefaults)
  const set = (key, value) => setValues(old => ({ ...old, [key]: Number(value) }))
  const reset = () => setValues(metallurgyDefaults)
  const metrics = getMetallurgyMetrics(values)
  const titles = {
    properties: 'Compare metals and nonmetals',
    'metal-reactions': 'Virtual metal-reaction explorer',
    displacement: 'Reactivity-series displacement test',
    'electron-transfer': 'Ionic formula and electron-transfer builder',
    'nonmetal-reactions': 'Nonmetal reaction and oxide model',
    'ionic-properties': 'Crystal, state and conductivity model',
    ores: 'Ore-grade and gangue calculator',
    concentration: 'Compare ore-concentration methods',
    'extraction-route': 'Choose an extraction route from reactivity',
    roasting: 'Roasting versus calcination mass model',
    bauxite: 'Bayer/Hall bauxite purification model',
    aluminium: 'Aluminium electrolysis Faraday calculator',
    redox: 'Thermit reaction limiting-reagent model',
    refining: 'Electrolytic copper-refining calculator',
    plating: 'Electroplating Faraday calculator',
    corrosion: 'Environment and metal-corrosion model',
    protection: 'Coating damage and sacrificial protection',
    alloys: 'Alloy ingredient and batch calculator',
  }
  const range = (label, key, min, max, step = 1, display = value => String(value)) => (
    <label key={key}><span><b>{label}</b><em>{display(values[key])}</em></span><input type="range" min={min} max={max} step={step} value={values[key]} onChange={event => set(key, event.target.value)} /></label>
  )

  return (
    <section className="concept-simulation metallurgy-simulation">
      <div className="simulation-head"><div><span>ADVANCED INTERACTIVE MATERIALS LAB</span><h3>{titles[kind]}</h3></div><span className="simulation-badge">CHAPTER 8</span></div>
      <div className="simulation-stage"><MetallurgyDiagram kind={kind} values={values} metrics={metrics} /></div>
      <div className="simulation-controls">
        {kind === 'properties' && <>
          {range('Sample material', 'sample', 0, 6, 1, v => `${metalSamples[v].name} · ${metalSamples[v].className}`)}
          <p>{metrics.sample.state} · {metrics.sample.lustre} · {metrics.sample.conducts} · {metrics.sample.shape} · thermal conduction: {metrics.sample.heat}. Notice the exceptions.</p>
        </>}
        {kind === 'metal-reactions' && <>
          {range('Metal sample', 'metalChoice', 0, 7, 1, v => ['Sodium', 'Calcium', 'Magnesium', 'Zinc', 'Iron', 'Copper', 'Silver', 'Gold'][v])}
          {range('Reactant', 'metalReaction', 0, 5, 1, v => ['Oxygen', 'Cold water', 'Steam', 'Dilute hydrochloric acid', 'Nitric acid', 'Aqua regia'][v])}
          {(values.metalReaction === 4) && range('Nitric acid condition', 'reactionAcid', 0, 1, 1, v => v ? 'Dilute' : 'Concentrated')}
          <p>{metrics.reaction.result}</p><p>{metrics.reaction.note}</p>
        </>}
        {kind === 'displacement' && <>
          {range('Solid metal A', 'displacementA', 0, 12, 1, v => reactivitySeries[v].metal)}
          {range('Metal B in the salt solution', 'displacementB', 0, 12, 1, v => reactivitySeries[v].metal)}
          <p>{metrics.displacementOccurs ? `${metrics.displacementA.metal} is more reactive: displacement is predicted.` : `${metrics.displacementA.metal} is not more reactive than ${metrics.displacementB.metal}: no displacement is predicted.`}</p>
          <p>Series: K &gt; Na &gt; Ca &gt; Mg &gt; Al &gt; Zn &gt; Fe &gt; Sn &gt; Pb &gt; Cu &gt; Hg &gt; Ag &gt; Au.</p>
        </>}
        {kind === 'electron-transfer' && <>
          {range('Ionic compound', 'compound', 0, 3, 1, v => compoundModels[v].formula)}
          <p>{metrics.compound.positive} and {metrics.compound.negative} combine in the ratio {metrics.compound.cations}:{metrics.compound.anions}. Electrons transferred per formula unit: {metrics.compound.transfer}. Total charge balances to zero.</p>
        </>}
        {kind === 'nonmetal-reactions' && <>
          {range('Nonmetal', 'nonmetal', 0, 3, 1, v => ['Carbon', 'Sulfur', 'Chlorine', 'Nitrogen'][v])}
          {values.nonmetal === 0 && range('Oxygen available', 'oxygenSupply', 0, 1, 1, v => v ? 'Plenty' : 'Limited')}
          {values.nonmetal === 2 && range('Reaction context', 'oxygenSupply', 0, 3, 1, v => ['Water', 'Acid displacement', 'Other condition', 'No simple reaction'][v])}
          <p>{metrics.nonmetalReaction}</p><p>{metrics.nonmetal === 1 ? 'SO₂ is an acidic oxide; some nonmetal oxides are neutral, such as CO.' : 'Nonmetals generally form negative ions by accepting electrons; noble gases are mostly unreactive.'}</p>
        </>}
        {kind === 'ionic-properties' && <>
          {range('State / medium', 'ionicState', 0, 3, 1, v => ['Solid crystal', 'Molten', 'Dissolved in water', 'Mixed with kerosene'][v])}
          {range('Compound example', 'compound', 0, 3, 1, v => compoundModels[v].formula)}
          <p>{metrics.ionicConductivity}. Opposite ions attract strongly, so ionic solids are typically hard and have high melting points; many dissolve in water but not in kerosene.</p>
        </>}
        {kind === 'ores' && <>
          {range('Raw ore mass', 'oreMass', 100, 10000, 100, v => `${(v / 1000).toFixed(1)} kg`)}
          {range('Valuable mineral grade', 'oreGrade', 5, 90, 1, v => `${v}%`)}
          <p>Valuable mineral ≈ {metrics.valuableMass.toFixed(1)} kg · gangue ≈ {(values.oreMass - metrics.valuableMass).toFixed(1)} kg. An ore is useful when metal extraction is practical and economical.</p>
        </>}
        {kind === 'concentration' && <>
          {range('Method', 'separationMethod', 0, 4, 1, v => metrics.separationNames[v])}
          {range('Feed ore mass', 'oreMass', 100, 10000, 100, v => `${(v / 1000).toFixed(1)} kg`)}
          {range('Mineral grade', 'oreGrade', 5, 90, 1, v => `${v}%`)}
          {range('Illustrative mineral recovery', 'recovery', 50, 99, 1, v => `${v}%`)}
          <p>{metrics.separationDescriptions[values.separationMethod]}</p>
          <p>Useful mineral recovered ≈ {metrics.recoveredMineral.toFixed(1)} kg · material rejected / lost ≈ {metrics.tailingsMass.toFixed(1)} kg. Recovery is an educational estimate, not industrial data.</p>
        </>}
        {kind === 'extraction-route' && <>
          {range('Metal to extract', 'extractionMetal', 0, 7, 1, v => ['Potassium', 'Sodium', 'Aluminium', 'Zinc', 'Iron', 'Copper', 'Mercury', 'Gold'][v])}
          <p>{metrics.extractionRoute}</p><p>More reactive metals hold their ions more strongly and require a more energy-intensive reduction method.</p>
        </>}
        {kind === 'roasting' && <>
          {range('Ore type', 'oreType', 0, 1, 1, v => v ? 'Zinc carbonate · calcination' : 'Zinc sulfide · roasting')}
          {range('Ore mass', 'oreMass', 100, 10000, 100, v => `${(v / 1000).toFixed(1)} kg`)}
          <p>{metrics.oreReaction}</p><p>Ideal stoichiometry: zinc oxide ≈ {metrics.zincOxideKg.toFixed(2)} kg · {values.oreType ? 'CO₂' : 'SO₂'} gas ≈ {metrics.gasKg.toFixed(2)} kg. Real ore contains impurities and plant losses.</p>
        </>}
        {kind === 'bauxite' && <>
          {range('Process', 'bauxiteProcess', 0, 1, 1, v => v ? 'Hall · sodium carbonate route' : 'Bayer · sodium hydroxide route')}
          {range('Bauxite feed mass', 'bauxiteMass', 100, 10000, 100, v => `${(v / 1000).toFixed(1)} kg`)}
          {range('Alumina-bearing fraction', 'bauxiteGrade', 30, 70, 1, v => `${v}%`)}
          {range('Illustrative recovery', 'bauxiteRecovery', 50, 99, 1, v => `${v}%`)}
          <p>{values.bauxiteProcess ? 'Sodium carbonate leaching → filter insoluble gangue → CO₂ precipitation of Al(OH)₃ → calcination.' : 'Hot NaOH leaching → filter insoluble iron-rich residue → precipitate Al(OH)₃ → calcination to Al₂O₃.'}</p>
          <p>Estimated alumina-bearing product ≈ {metrics.aluminaRecoveredKg.toFixed(1)} kg. This is a simplified material balance.</p>
        </>}
        {kind === 'aluminium' && <>
          {range('Current', 'electrolysisCurrent', 5, 1000, 5, v => `${v} A`)}
          {range('Electrolysis time', 'electrolysisHours', 0.5, 24, 0.5, v => `${v} h`)}
          {range('Current efficiency', 'electrolysisEfficiency', 50, 100, 1, v => `${v}%`)}
          <p>Faraday estimate of aluminium: {metrics.aluminiumProducedG.toFixed(1)} g · theoretical at 100%: {metrics.aluminiumTheoreticalG.toFixed(1)} g · electrical energy at a simplified 5 V: {metrics.electrolysisEnergyKWh.toFixed(2)} kWh.</p>
          <p>Al³⁺ + 3e⁻ → Al at the cathode. Oxygen at the carbon anodes reacts with carbon, so anodes are gradually consumed. Cryolite lowers the operating temperature.</p>
        </>}
        {kind === 'redox' && <>
          {range('Iron(III) oxide mass', 'oxideMass', 0.1, 10, 0.1, v => `${v.toFixed(1)} kg`)}
          {range('Aluminium available', 'aluminiumMass', 0.05, 10, 0.05, v => `${v.toFixed(2)} kg`)}
          <p>Fe₂O₃ consumed ≈ {metrics.oxideConsumedKg.toFixed(3)} kg · Al consumed ≈ {metrics.aluminiumConsumedKg.toFixed(3)} kg · theoretical iron formed ≈ {metrics.ironProducedKg.toFixed(3)} kg.</p>
          <p>Limiting reagent controls the yield. The thermit equation releases intense heat; this is a paper model only, not an experiment guide.</p>
        </>}
        {kind === 'refining' && <>
          {range('Refining current', 'refiningCurrent', 1, 100, 1, v => `${v} A`)}
          {range('Electrolysis time', 'refiningHours', 0.5, 24, 0.5, v => `${v} h`)}
          {range('Current efficiency', 'refiningEfficiency', 50, 100, 1, v => `${v}%`)}
          <p>Estimated copper transferred to the cathode ≈ {metrics.copperRefinedG.toFixed(2)} g, using Cu²⁺ + 2e⁻ → Cu. Less-reactive impurities can collect as anode sludge.</p>
        </>}
        {kind === 'plating' && <>
          {range('Coating metal', 'platingMetal', 0, 3, 1, v => ['Copper','Silver','Gold','Nickel'][v])}
          {range('Plating current', 'platingCurrent', 0.1, 20, 0.1, v => `${v.toFixed(1)} A`)}
          {range('Time', 'platingMinutes', 1, 240, 1, v => `${v} min`)}
          {range('Surface area', 'platingArea', 10, 500, 5, v => `${v} cm²`)}
          {range('Current efficiency', 'platingEfficiency', 50, 100, 1, v => `${v}%`)}
          <p>Estimated deposit ≈ {metrics.platedMassG.toFixed(2)} g · average thickness ≈ {metrics.platingThicknessMicrometres.toFixed(2)} μm, using Faraday’s law and an even-coating assumption.</p>
          <p>Object to coat = cathode; metal ions gain electrons there. Real plating depends on bath chemistry, shape and current distribution.</p>
        </>}
        {kind === 'corrosion' && <>
          {range('Metal surface', 'corrosionMetal', 0, 4, 1, v => ['Iron', 'Copper', 'Silver', 'Aluminium', 'Gold'][v])}
          {range('Relative humidity', 'humidity', 0, 100, 1, v => `${v}%`)}
          {range('Oxygen availability', 'oxygenLevel', 0, 100, 1, v => `${v}%`)}
          {range('Salt exposure', 'saltLevel', 0, 100, 1, v => `${v}%`)}
          {range('Exposure time', 'exposureDays', 1, 365, 1, v => `${v} days`)}
          <p>Likely surface product: {metrics.corrosionProduct}. Relative risk index ≈ {metrics.corrosionRateIndex.toFixed(2)} (illustrative, not a measured corrosion rate).</p>
        </>}
        {kind === 'protection' && <>
          {range('Protection method', 'protection', 0, 4, 1, v => ['Paint / barrier', 'Oil / grease', 'Galvanizing with zinc', 'Tin / noble-metal plating', 'Anodized oxide layer'][v])}
          {range('Coating integrity', 'coatingIntegrity', 0, 100, 1, v => `${v}% intact`)}
          {values.protection === 2 && range('Zinc layer remaining', 'zincRemaining', 0, 100, 1, v => `${v}%`)}
          <p>Illustrative corrosion exposure index ≈ {metrics.protectionRisk.toFixed(2)}. {values.protection === 2 ? 'Zinc corrodes preferentially and can protect exposed iron until the zinc is used up.' : 'A scratch can expose the base metal; a less-reactive coating may not sacrificially protect it.'}</p>
          <p>This compares principles, not coating lifetime or engineering performance.</p>
        </>}
        {kind === 'alloys' && <>
          {range('Alloy recipe', 'alloyType', 0, 3, 1, v => metrics.alloyOptions.name)}
          {range('Batch size', 'alloyBatch', 0.1, 100, 0.1, v => `${v.toFixed(1)} kg`)}
          <p>{metrics.alloyOptions.parts.map(([element], i) => `${element}: ${metrics.alloyMasses[i].toFixed(2)} kg`).join(' · ')}</p>
          <p>{metrics.alloyOptions.note} Alloy properties depend on composition and processing.</p>
        </>}
        <button className="simulation-reset" onClick={reset}>Reset model</button>
      </div>
    </section>
  )
}

function MetallurgyDiagram({ kind, values, metrics }) {
  const alloyColors = ['#b77844', '#89959f', '#c9954e', '#92a4bc']
  return (
    <svg viewBox="0 0 620 220" role="img" aria-label={`Advanced ${kind} metallurgy simulation`}>
      {kind === 'properties' && <>
        <rect x="95" y="52" width="430" height="118" rx="20" fill="#f3f6fa" stroke="#aab4c6" strokeWidth="3"/>
        <rect x="145" y="85" width="112" height="52" rx="10" fill={values.sample < 4 ? '#b7c8d2' : '#686e78'} stroke="#71839a" strokeWidth="3"/>
        <path d="M325 111H465" stroke="#e0a044" strokeWidth="6" markerEnd="url(#metal-arrow)"/>
        <circle cx="470" cy="111" r="13" fill="#e5b356"/>
        <text x="310" y="38" textAnchor="middle" className="svg-note">{metrics.sample.name} · {metrics.sample.className}</text>
        <text x="310" y="202" textAnchor="middle" className="svg-small">{metrics.sample.conducts} · {metrics.sample.shape}</text>
      </>}
      {kind === 'metal-reactions' && <>
        <path d="M185 54V152Q185 180 215 180H405Q435 180 435 152V54" fill="#e8f4fa" stroke="#8299ae" strokeWidth="4"/>
        <rect x="205" y="120" width="210" height="55" rx="12" fill="#a9d2e3" opacity=".8"/>
        <rect x="287" y="101" width="46" height="38" rx="8" fill="#a7adb3" stroke="#727c87" strokeWidth="3"/>
        {[0,1,2,3,4].map(i => <circle key={i} cx={260+i*30} cy={95-(i%2)*18} r={4+i%3} fill="#f1c15f" opacity=".8"/>)}
        <text x="310" y="37" textAnchor="middle" className="svg-note">{metrics.metal} + {metrics.reaction.label}</text>
        <text x="310" y="209" textAnchor="middle" className="svg-small">Virtual chemistry model · products update with controls</text>
      </>}
      {kind === 'displacement' && <>
        <rect x="94" y="60" width="190" height="112" rx="14" fill="#ddf0f8" stroke="#7ea5b8" strokeWidth="3"/>
        <rect x="336" y="60" width="190" height="112" rx="14" fill="#e7f2e5" stroke="#84a784" strokeWidth="3"/>
        <rect x="178" y="78" width="20" height="79" rx="7" fill="#9ea8b1"/><rect x="421" y="78" width="20" height="79" rx="7" fill={metrics.displacementOccurs ? '#d38b52' : '#9ea8b1'}/>
        {metrics.displacementOccurs && [0,1,2,3,4,5].map(i => <circle key={i} cx={365+i*17} cy={105+(i%2)*25} r="5" fill="#cf7d4e"/>)}
        <text x="190" y="194" textAnchor="middle" className="svg-small">{metrics.displacementA.metal} in {metrics.displacementB.metal} salt</text>
        <text x="431" y="194" textAnchor="middle" className="svg-small">{metrics.displacementOccurs ? 'displaced metal forms' : 'no displacement'}</text>
        <text x="310" y="34" textAnchor="middle" className="svg-formula">{metrics.displacementOccurs ? 'Reaction predicted' : 'No reaction predicted'}</text>
      </>}
      {kind === 'electron-transfer' && <>
        <circle cx="205" cy="108" r="49" fill="#e8edf7" stroke="#7788a0" strokeWidth="3"/><circle cx="415" cy="108" r="49" fill="#eef5fb" stroke="#7798ad" strokeWidth="3"/>
        <text x="205" y="114" textAnchor="middle" className="svg-formula">{metrics.compound.positive}</text><text x="415" y="114" textAnchor="middle" className="svg-formula">{metrics.compound.negative}</text>
        <path d="M260 108H350" stroke="#6958bd" strokeWidth="4" markerEnd="url(#metal-arrow)"/>
        {Array.from({ length: Math.min(metrics.compound.transfer, 6) }, (_, i) => <circle key={i} cx={279+i*12} cy={90+(i%2)*34} r="4" fill="#e6a544"/>)}
        <text x="310" y="191" textAnchor="middle" className="svg-note">{metrics.compound.formula} · neutral overall</text>
      </>}
      {kind === 'nonmetal-reactions' && <>
        <circle cx="170" cy="110" r="40" fill="#e9e3cb" stroke="#9c9172" strokeWidth="3"/><circle cx="280" cy="110" r="27" fill="#d5e7ee" stroke="#8098a5" strokeWidth="3"/>
        <path d="M320 110H390" stroke="#675ac5" strokeWidth="4" markerEnd="url(#metal-arrow)"/><rect x="405" y="68" width="116" height="84" rx="13" fill="#edf2f7" stroke="#9ba8b9" strokeWidth="3"/>
        <text x="170" y="116" textAnchor="middle" className="svg-small">{metrics.nonmetal}</text><text x="280" y="116" textAnchor="middle" className="svg-small">reactant</text>
        <text x="463" y="108" textAnchor="middle" className="svg-small">product</text><text x="310" y="198" textAnchor="middle" className="svg-formula">{metrics.nonmetalReaction}</text>
      </>}
      {kind === 'ionic-properties' && <>
        {Array.from({ length: 5 }, (_, row) => Array.from({ length: 7 }, (_, col) => <circle key={`${row}-${col}`} cx={140+col*57} cy={55+row*28} r="11" fill={(row+col)%2 ? '#7196bd' : '#e08b71'}/>))}
        <text x="310" y="208" textAnchor="middle" className="svg-note">{metrics.compound.formula} · {['ions fixed','ions mobile','ions in solution','ions remain in separate phase'][values.ionicState]}</text>
      </>}
      {kind === 'ores' && <>
        <rect x="100" y="62" width="190" height="120" rx="16" fill="#eee7d7" stroke="#b09b75" strokeWidth="3"/>
        <rect x="330" y="62" width="190" height="120" rx="16" fill="#dfeff6" stroke="#7fa7bb" strokeWidth="3"/>
        {Array.from({ length: 14 }, (_, i) => <circle key={i} cx={122+(i%5)*34} cy={83+Math.floor(i/5)*31} r="8" fill={i < Math.round(values.oreGrade/7) ? '#c28e43' : '#9fa9ae'}/>)}
        <path d="M294 120H326" stroke="#6958bd" strokeWidth="4" markerEnd="url(#metal-arrow)"/>
        <text x="195" y="202" textAnchor="middle" className="svg-small">ore + gangue</text><text x="425" y="202" textAnchor="middle" className="svg-small">mineral grade {values.oreGrade}%</text>
      </>}
      {kind === 'concentration' && <>
        <rect x="78" y="62" width="464" height="112" rx="16" fill="#edf3f7" stroke="#9ca9bb" strokeWidth="3"/>
        {(values.separationMethod === 0 || values.separationMethod === 1) && <><path d="M100 78L490 155" stroke="#a47c4c" strokeWidth="6"/>{[0,1,2,3,4].map(i=><circle key={i} cx={175+i*47} cy={108+i*7} r="8" fill={i%2?'#aab0b4':'#c89045'}/>)}{values.separationMethod===1&&<path d="M120 135H475" stroke="#75a9c1" strokeWidth="4" markerEnd="url(#metal-arrow)"/>}</>}
        {values.separationMethod === 2 && <><path d="M130 105H480" stroke="#798a9f" strokeWidth="7"/><path d="M420 65V150" stroke="#735bc1" strokeWidth="9"/>{[0,1,2,3].map(i=><circle key={i} cx={400+i*18} cy={108+i*10} r="7" fill="#b88749"/>)}</>}
        {values.separationMethod === 3 && <><path d="M165 156V112Q165 90 205 90H420" fill="none" stroke="#77a6ba" strokeWidth="8"/>{[0,1,2,3,4].map(i=><circle key={i} cx={230+i*38} cy={95-i%2*12} r="9" fill="#d6b66e"/>)}</>}
        {values.separationMethod === 4 && <><path d="M170 68V155H450V68" fill="#d7edf4" stroke="#7d9bb1" strokeWidth="3"/><circle cx="260" cy="112" r="13" fill="#c18d4d"/><path d="M315 112H415" stroke="#6958bd" strokeWidth="4" markerEnd="url(#metal-arrow)"/></>}
        <text x="310" y="205" textAnchor="middle" className="svg-note">{metrics.separationNames[values.separationMethod]} · recovery {values.recovery}%</text>
      </>}
      {kind === 'extraction-route' && <>
        <path d="M100 155H520" stroke="#8794a8" strokeWidth="3" markerEnd="url(#metal-arrow)"/>
        {[0,1,2,3,4,5].map(i=><circle key={i} cx={120+i*68} cy="155" r="11" fill={i<=values.extractionMetal? '#e0aa51':'#c9d1da'}/>)}
        <text x="310" y="65" textAnchor="middle" className="svg-formula">{metrics.extractionMetal}</text>
        <text x="310" y="112" textAnchor="middle" className="svg-note">{metrics.extractionRoute.split(';')[0]}</text>
        <text x="310" y="202" textAnchor="middle" className="svg-small">reactivity increases toward the left</text>
      </>}
      {kind === 'roasting' && <>
        <rect x="120" y="58" width="150" height="105" rx="15" fill="#ede6db" stroke="#a78b63" strokeWidth="3"/><rect x="350" y="58" width="150" height="105" rx="15" fill="#f4ead9" stroke="#c1965a" strokeWidth="3"/>
        <path d="M275 110H345" stroke="#6b5bc4" strokeWidth="5" markerEnd="url(#metal-arrow)"/>
        <path d="M175 146Q150 112 180 82Q210 112 188 146" fill="#e98648"/>
        <text x="195" y="187" textAnchor="middle" className="svg-small">{values.oreType ? 'carbonate: heat' : 'sulphide: heat + O₂'}</text>
        <text x="425" y="187" textAnchor="middle" className="svg-small">metal oxide for reduction</text>
        <text x="310" y="35" textAnchor="middle" className="svg-note">{values.oreType ? 'Calcination' : 'Roasting'}</text>
      </>}
      {kind === 'bauxite' && <>
        <rect x="72" y="70" width="118" height="86" rx="14" fill="#d3bd8e" stroke="#98815e" strokeWidth="3"/>
        <path d="M196 113H240M380 113H421" stroke="#685ac4" strokeWidth="4" markerEnd="url(#metal-arrow)"/>
        <rect x="245" y="70" width="130" height="86" rx="14" fill="#e8f3f6" stroke="#7fa6b6" strokeWidth="3"/><rect x="426" y="70" width="120" height="86" rx="14" fill="#f0e2c7" stroke="#b29665" strokeWidth="3"/>
        <text x="131" y="108" textAnchor="middle" className="svg-small">bauxite</text><text x="131" y="130" textAnchor="middle" className="svg-small">{values.bauxiteGrade}% alumina-rich</text>
        <text x="310" y="108" textAnchor="middle" className="svg-small">selective</text><text x="310" y="130" textAnchor="middle" className="svg-small">leaching + filter</text>
        <text x="486" y="108" textAnchor="middle" className="svg-small">Al₂O₃</text><text x="486" y="130" textAnchor="middle" className="svg-small">{metrics.aluminaRecoveredKg.toFixed(0)} kg</text>
        <text x="310" y="197" textAnchor="middle" className="svg-note">dissolve target → separate gangue → precipitate → calcine</text>
      </>}
      {kind === 'aluminium' && <>
        <rect x="130" y="57" width="360" height="122" rx="20" fill="#e7eef4" stroke="#8f9dad" strokeWidth="4"/>
        <rect x="148" y="132" width="324" height="31" fill="#c1d9e7"/><path d="M230 55V115M390 55V115" stroke="#48596b" strokeWidth="10"/>
        <rect x="235" y="140" width="150" height="26" fill="#d48b51"/>
        <text x="310" y="34" textAnchor="middle" className="svg-note">Electrolytic cell · cryolite lowers operating temperature</text>
        <text x="230" y="108" textAnchor="middle" className="svg-small">anode (+)</text><text x="390" y="108" textAnchor="middle" className="svg-small">cathode (−)</text>
        <text x="310" y="210" textAnchor="middle" className="svg-formula">Al deposited ≈ {metrics.aluminiumProducedG.toFixed(1)} g</text>
      </>}
      {kind === 'redox' && <>
        <circle cx="185" cy="111" r="48" fill="#bd8262"/><circle cx="435" cy="111" r="48" fill="#b7c4d2"/>
        <path d="M240 111H378" stroke="#6958bd" strokeWidth="5" markerEnd="url(#metal-arrow)"/>
        <text x="185" y="117" textAnchor="middle" className="svg-formula">Fe₂O₃</text><text x="435" y="117" textAnchor="middle" className="svg-formula">Al</text>
        <path d="M300 75Q330 47 350 77Q370 105 350 140Q330 170 300 140Q280 110 300 75" fill="#ef9a49" opacity=".75"/>
        <text x="310" y="205" textAnchor="middle" className="svg-note">limiting reagent → theoretical iron yield</text>
      </>}
      {kind === 'refining' && <>
        <rect x="155" y="62" width="310" height="115" rx="18" fill="#d9edf5" stroke="#829eb2" strokeWidth="3"/>
        <path d="M240 56V158" stroke="#997a62" strokeWidth="14"/><path d="M380 56V158" stroke="#cb9c65" strokeWidth="8"/>
        <path d="M240 54V35M380 54V35" stroke="#49566a" strokeWidth="3"/>
        {[0,1,2,3,4].map(i=><circle key={i} cx={283+i*19} cy={100+(i%2)*26} r="5" fill="#c47b4d"/>)}
        <text x="240" y="197" textAnchor="middle" className="svg-small">impure anode</text><text x="380" y="197" textAnchor="middle" className="svg-small">pure cathode</text>
        <text x="310" y="28" textAnchor="middle" className="svg-note">Cu dissolves at anode · pure copper plates at cathode</text>
      </>}
      {kind === 'plating' && <>
        <rect x="135" y="64" width="350" height="112" rx="18" fill="#e1eff5" stroke="#879fb0" strokeWidth="3"/>
        <path d="M220 55V151" stroke="#9f7d61" strokeWidth="12"/><path d="M400 55V151" stroke="#c49b58" strokeWidth="9"/>
        {[0,1,2,3,4,5].map(i=><circle key={i} cx={340+i*14} cy={90+(i%2)*30} r="5" fill="#c18a52"/>)}
        <path d="M220 40H400" stroke="#596779" strokeWidth="3"/><text x="220" y="194" textAnchor="middle" className="svg-small">metal anode</text>
        <text x="400" y="194" textAnchor="middle" className="svg-small">object cathode</text>
        <text x="310" y="28" textAnchor="middle" className="svg-note">{metrics.selectedPlatingMetal.name} coating · {metrics.platingThicknessMicrometres.toFixed(1)} μm</text>
      </>}
      {kind === 'corrosion' && <>
        <rect x="94" y="82" width="432" height="72" rx="14" fill={values.corrosionMetal===0?'#b97860':'#b8c5ce'} stroke="#7c8da0" strokeWidth="3"/>
        <path d="M100 80H520" stroke={values.corrosionMetal===0?'#a04f38':'#758899'} strokeWidth="8"/>
        {[0,1,2,3,4,5,6].map(i=><circle key={i} cx={150+i*51} cy={65-(i%2)*20} r="5" fill="#83a6bf" opacity={values.humidity/100}/>)}
        <text x="310" y="120" textAnchor="middle" className="svg-formula">{metrics.corrosionName}</text>
        <text x="310" y="197" textAnchor="middle" className="svg-small">{metrics.corrosionProduct} · risk index {metrics.corrosionRateIndex.toFixed(2)}</text>
      </>}
      {kind === 'protection' && <>
        <rect x="110" y="80" width="400" height="74" rx="10" fill="#bdc8d2" stroke="#718296" strokeWidth="3"/>
        <rect x="110" y="71" width="400" height="15" rx="6" fill={values.protection===2?'#8eb66f':values.protection===3?'#d4c07c':values.protection===4?'#9cc7d5':'#6a8cc7'} opacity={values.coatingIntegrity/100}/>
        {values.coatingIntegrity < 95 && <path d="M305 70L320 90L311 108" stroke="#a34d3e" strokeWidth="5"/>}
        <text x="310" y="127" textAnchor="middle" className="svg-formula">Iron base</text>
        <text x="310" y="199" textAnchor="middle" className="svg-small">{['barrier','barrier','sacrificial zinc','noble coating','protective oxide'][values.protection]} · integrity {values.coatingIntegrity}%</text>
      </>}
      {kind === 'alloys' && <>
        <circle cx="310" cy="110" r="67" fill={alloyColors[values.alloyType]} stroke="#6e7c8f" strokeWidth="4"/>
        {Array.from({ length: 12 }, (_, i) => <circle key={i} cx={260+(i%4)*34} cy={75+Math.floor(i/4)*34} r="7" fill={i%3===0?'#e7d59b':'#6c7f93'} opacity=".9"/>)}
        <text x="310" y="202" textAnchor="middle" className="svg-note">{metrics.alloyOptions.name} · {values.alloyBatch.toFixed(1)} kg batch</text>
      </>}
      <defs><marker id="metal-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6958bd"/></marker></defs>
    </svg>
  )
}

const electricDefaults = {
  voltage: 6, resistance: 3, circuitTime: 10,
  appliancePower: 1100, hours: 2, days: 30, tariff: 5,
  current: 3, heatResistance: 11, heatTime: 10,
  faultMode: 0, fuseRating: 5,
  wireCurrent: 2, wireDistance: 2, wireDirection: 1,
  turns: 200, coilCurrent: 1, coilLength: 0.2, core: 0,
  fieldStrength: 0.5, motorCurrent: 2, wireLength: 0.3, motorAngle: 90, motorDirection: 0,
  motorTurns: 50, motorArea: 0.01, motorField: 0.5, motorPosition: 90, commutator: 1,
  inductionTurns: 100, inductionField: 0.5, inductionArea: 0.01, fluxRate: 2, inductionDirection: 1,
  waveMode: 1, amplitude: 5, frequency: 50, phase: 90,
  generatorTurns: 100, generatorField: 0.5, generatorArea: 0.01, generatorFrequency: 5, generatorAngle: 90, generatorMode: 0,
}

function getElectricMetrics(values) {
  const current = values.voltage / values.resistance
  const power = current * values.voltage
  const energy = values.appliancePower * values.hours * values.days / 1000
  const faultResistance = [6, 2, 0.4][values.faultMode]
  const faultCurrent = 12 / faultResistance
  const fuseBlown = faultCurrent > values.fuseRating
  const wireFieldMicrotesla = 2e-7 * values.wireCurrent / (values.wireDistance / 100) * 1e6
  const coreFactor = values.core ? 50 : 1
  const solenoidFieldMilliTesla = 4 * Math.PI * 1e-7 * values.turns * values.coilCurrent / values.coilLength * coreFactor * 1000
  const motorForce = values.fieldStrength * values.motorCurrent * values.wireLength * Math.sin(values.motorAngle * Math.PI / 180)
  const motorTorque = values.motorTurns * values.motorField * values.motorCurrent * values.motorArea * Math.sin(values.motorPosition * Math.PI / 180)
  const workingTorque = values.commutator ? Math.abs(motorTorque) : motorTorque
  const inductionVoltage = values.inductionTurns * values.inductionField * values.inductionArea * values.fluxRate * values.inductionDirection
  const waveCurrent = values.waveMode ? values.amplitude * Math.sin(values.phase * Math.PI / 180) : values.amplitude
  const maxGeneratorVoltage = values.generatorTurns * values.generatorField * values.generatorArea * 2 * Math.PI * values.generatorFrequency
  const generatorVoltage = maxGeneratorVoltage * Math.sin(values.generatorAngle * Math.PI / 180)
  const outputGeneratorVoltage = values.generatorMode ? Math.abs(generatorVoltage) : generatorVoltage
  const heatJoules = values.current ** 2 * values.heatResistance * values.heatTime
  return {
    current, power, circuitCharge: current * values.circuitTime,
    circuitEnergy: power * values.circuitTime,
    energy, bill: energy * values.tariff,
    heatJoules, faultResistance, faultCurrent, fuseBlown,
    safeLoadCurrent: fuseBlown ? 0 : faultCurrent,
    wireFieldMicrotesla, solenoidFieldMilliTesla, motorForce, workingTorque,
    inductionVoltage, waveCurrent, maxGeneratorVoltage, generatorVoltage, outputGeneratorVoltage,
  }
}

const carbonDefaults = {
  sample: 0, bondMolecule: 0, carbonCount: 4, skeleton: 0, hydrocarbonType: 0,
  seriesMember: 3, isomerFormula: 0, nameCompound: 0, functionalGroup: 0,
  combustionFuel: 2, oxygenSupply: 1, oxidationProgress: 50, additionType: 0,
  substitutionStep: 1, ethanolReaction: 0, acidReaction: 0, acidConcentration: 50,
  esterAlcohol: 0, soapAmount: 50, saponificationProgress: 50, catalystOn: 1,
  polymerFamily: 0, repeatCount: 6, polymerType: 0,
}

const carbonExamples = [
  { name: 'Methane', formula: 'CH₄', structure: 'CH₄', type: 'hydrocarbon' },
  { name: 'Ethene', formula: 'C₂H₄', structure: 'CH₂=CH₂', type: 'hydrocarbon' },
  { name: 'Ethanol', formula: 'C₂H₆O', structure: 'CH₃–CH₂–OH', type: 'organic compound' },
  { name: 'Carbon dioxide', formula: 'CO₂', structure: 'O=C=O', type: 'inorganic carbon compound' },
  { name: 'Sodium carbonate', formula: 'Na₂CO₃', structure: 'carbonate salt', type: 'inorganic carbon compound' },
  { name: 'Urea', formula: 'CH₄N₂O', structure: 'NH₂–CO–NH₂', type: 'organic compound' },
]

const carbonFunctionalGroups = [
  { group: '–OH', family: 'Alcohol', example: 'Ethanol · CH₃CH₂OH' },
  { group: '–CHO', family: 'Aldehyde', example: 'Ethanal · CH₃CHO' },
  { group: '>C=O', family: 'Ketone', example: 'Propanone · CH₃COCH₃' },
  { group: '–COOH', family: 'Carboxylic acid', example: 'Ethanoic acid · CH₃COOH' },
  { group: '–O–', family: 'Ether', example: 'Methoxy methane · CH₃OCH₃' },
  { group: '–COO–', family: 'Ester', example: 'Ethyl ethanoate · CH₃COOCH₂CH₃' },
  { group: '–NH₂', family: 'Amine', example: 'Ethanamine · CH₃CH₂NH₂' },
  { group: '–Cl', family: 'Haloalkane', example: 'Chloroethane · CH₃CH₂Cl' },
  { group: 'C=C', family: 'Alkene', example: 'Ethene · CH₂=CH₂' },
]

const carbonPolymers = [
  { name: 'Polyethylene (PE)', monomer: 'Ethene · CH₂=CH₂', unit: '–CH₂–CH₂–', use: 'bags and containers', family: 'addition polymer' },
  { name: 'Polyvinyl chloride (PVC)', monomer: 'Chloroethene · CH₂=CHCl', unit: '–CH₂–CHCl–', use: 'pipes and cable insulation', family: 'addition polymer' },
  { name: 'Teflon (PTFE)', monomer: 'Tetrafluoroethene · CF₂=CF₂', unit: '–CF₂–CF₂–', use: 'non-stick surfaces', family: 'addition polymer' },
  { name: 'Polypropylene (PP)', monomer: 'Propene · CH₂=CHCH₃', unit: '–CH₂–CH(CH₃)–', use: 'fibres and containers', family: 'addition polymer' },
  { name: 'Polystyrene', monomer: 'Styrene · C₆H₅CH=CH₂', unit: '–CH₂–CH(C₆H₅)–', use: 'protective foam and products', family: 'addition polymer' },
  { name: 'PET', monomer: 'Ethylene glycol + terephthalic acid', unit: 'repeating ester links', use: 'bottles and polyester fibre', family: 'copolymer' },
]

const naturalPolymers = [
  { name: 'Starch', monomer: 'glucose', found: 'plant food stores' },
  { name: 'Cellulose', monomer: 'glucose', found: 'plant cell walls, cotton and wood' },
  { name: 'Proteins', monomer: 'amino acids', found: 'muscles, hair, skin and enzymes' },
  { name: 'DNA / RNA', monomer: 'nucleotides', found: 'cells; hereditary information' },
  { name: 'Natural rubber', monomer: 'isoprene', found: 'latex of rubber trees' },
]

function getCarbonMetrics(values) {
  const sample = carbonExamples[values.sample]
  const bondExamples = [
    { name: 'Methane', formula: 'CH₄', bonds: 'four C–H single bonds', pairs: 4 },
    { name: 'Ethene', formula: 'C₂H₄', bonds: 'one C=C double bond and four C–H bonds', pairs: 6 },
    { name: 'Ethyne', formula: 'C₂H₂', bonds: 'one C≡C triple bond and two C–H bonds', pairs: 5 },
    { name: 'Carbon dioxide', formula: 'CO₂', bonds: 'two C=O double bonds', pairs: 4 },
  ]
  const bondMolecule = bondExamples[values.bondMolecule]
  const hydrocarbonType = values.hydrocarbonType
  const carbonCount = Math.max(hydrocarbonType === 0 ? 1 : 2, values.carbonCount)
  const formula = hydrocarbonType === 3 ? 'C₆H₆'
    : hydrocarbonType === 0 ? `C${carbonCount}H${2 * carbonCount + 2}`
      : `C${carbonCount}H${2 * carbonCount + (hydrocarbonType === 1 ? 0 : -2)}`
  const alkaneStructure = carbonCount === 1 ? 'CH₄' : carbonCount === 2 ? 'CH₃–CH₃' : `CH₃–(CH₂)${carbonCount - 2}–CH₃`
  const hydrocarbonStructure = hydrocarbonType === 3 ? 'benzene ring with alternating double bonds'
    : hydrocarbonType === 0 ? alkaneStructure
      : hydrocarbonType === 1 ? (carbonCount === 2 ? 'CH₂=CH₂' : `CH₂=CH–(CH₂)${Math.max(0, carbonCount - 3)}–CH₃`)
        : (carbonCount === 2 ? 'HC≡CH' : `HC≡C–(CH₂)${Math.max(0, carbonCount - 3)}–CH₃`)
  const familyNames = ['Alkane (saturated)', 'Alkene (double bond)', 'Alkyne (triple bond)', 'Aromatic · benzene model']
  const seriesFormula = `C${values.seriesMember}H${2 * values.seriesMember + 2}`
  const isomerInfo = values.isomerFormula === 0
    ? { formula: 'C₄H₁₀', names: ['Butane', '2-methylpropane'], structures: ['CH₃–CH₂–CH₂–CH₃', '(CH₃)₃CH'] }
    : { formula: 'C₅H₁₂', names: ['Pentane', '2-methylbutane', '2,2-dimethylpropane'], structures: ['CH₃–CH₂–CH₂–CH₂–CH₃', 'CH₃–CH(CH₃)–CH₂–CH₃', 'C(CH₃)₄'] }
  const namedCompounds = [
    { structure: 'CH₃–CH₂–CH₃', name: 'Propane', rule: '3-carbon chain + alkane ending -ane' },
    { structure: 'CH₂=CH₂', name: 'Ethene', rule: '2-carbon chain + double-bond ending -ene' },
    { structure: 'CH₃–CH₂–OH', name: 'Ethanol', rule: '2-carbon chain + alcohol ending -ol' },
    { structure: 'CH₃–CHO', name: 'Ethanal', rule: '2-carbon chain + aldehyde ending -al' },
    { structure: 'CH₃–CO–CH₃', name: 'Propanone', rule: '3-carbon chain + ketone ending -one' },
    { structure: 'CH₃–COOH', name: 'Ethanoic acid', rule: '2-carbon chain + carboxylic-acid ending -oic acid' },
    { structure: 'CH₃–CH₂–NH₂', name: 'Ethanamine', rule: '2-carbon chain + amine ending -amine' },
    { structure: 'CH₃–CHCl–CH₃', name: '2-chloropropane', rule: 'Give the substituent position, then the parent chain name' },
  ]
  const combustion = [
    { fuel: 'Carbon', equation: 'C + O₂ → CO₂ + heat and light', limited: '2C + O₂ → 2CO (limited oxygen)' },
    { fuel: 'Methane', equation: 'CH₄ + 2O₂ → CO₂ + 2H₂O + energy', limited: '2CH₄ + 3O₂ → 2CO + 4H₂O (limited oxygen)' },
    { fuel: 'Propane', equation: 'C₃H₈ + 5O₂ → 3CO₂ + 4H₂O + energy', limited: '2C₃H₈ + 7O₂ → 6CO + 8H₂O (limited oxygen)' },
    { fuel: 'Ethanol', equation: 'C₂H₅OH + 3O₂ → 2CO₂ + 3H₂O + energy', limited: '2C₂H₅OH + 5O₂ → 4CO + 6H₂O (limited oxygen)' },
  ][values.combustionFuel]
  const functionalGroup = carbonFunctionalGroups[values.functionalGroup]
  const polymer = carbonPolymers[values.polymerType]
  const naturalPolymer = naturalPolymers[values.polymerFamily]
  const soapCleaning = Math.round(Math.min(100, values.soapAmount * 100 / 60))
  const oxidationComplete = values.oxidationProgress >= 100
  const additionProduct = values.additionType === 0
    ? 'CH₂=CH₂ + Br₂ → CH₂Br–CH₂Br; bromine colour fades'
    : 'CH₂=CH₂ + H₂ → CH₃–CH₃ (Ni/Pt catalyst)'
  const substitutionProduct = [
    'CH₄ + Cl₂ → CH₃Cl + HCl',
    'CH₃Cl + Cl₂ → CH₂Cl₂ + HCl',
    'CH₂Cl₂ + Cl₂ → CHCl₃ + HCl',
    'CHCl₃ + Cl₂ → CCl₄ + HCl',
  ][values.substitutionStep]
  const ethanolReaction = [
    '2Na + 2CH₃CH₂OH → 2CH₃CH₂ONa + H₂',
    'CH₃CH₂OH → CH₂=CH₂ + H₂O (concentrated acid, heat)',
    'Ethanol + O₂ → CO₂ + H₂O + energy; blended petrol is called gasohol',
  ][values.ethanolReaction]
  const acidReaction = [
    'CH₃COOH + NaOH → CH₃COONa + H₂O',
    '2CH₃COOH + Na₂CO₃ → 2CH₃COONa + H₂O + CO₂↑',
    'CH₃COOH + NaHCO₃ → CH₃COONa + H₂O + CO₂↑',
    '2CH₃COOH + 2Na → 2CH₃COONa + H₂↑ (virtual reaction only)',
  ][values.acidReaction]
  const esterAlcohol = values.esterAlcohol === 0
    ? { name: 'Ethanol', equation: 'CH₃COOH + CH₃CH₂OH ⇌ CH₃COOCH₂CH₃ + H₂O', ester: 'ethyl ethanoate' }
    : { name: 'Methanol', equation: 'CH₃COOH + CH₃OH ⇌ CH₃COOCH₃ + H₂O', ester: 'methyl ethanoate' }
  const saponificationProgress = values.saponificationProgress

  return {
    sample, bondMolecule, carbonCount, hydrocarbonType, formula, hydrocarbonStructure,
    familyNames, seriesFormula, isomerInfo, namedCompound: namedCompounds[values.nameCompound],
    combustion, functionalGroup, polymer, naturalPolymer, soapCleaning, oxidationComplete,
    additionProduct, substitutionProduct, ethanolReaction, acidReaction, esterAlcohol, saponificationProgress,
  }
}

const spaceDefaults = {
  missionType: 0, missionMode: 0, reusableLaunch: 0, satelliteType: 0, panelArea: 4, panelEfficiency: 28, sunlight: 100,
  communicationStep: 0, orbitAltitude: 500, orbitSpeedFactor: 1, orbitPlane: 0,
  orbitCompareAltitude: 20000, burnRate: 30, exhaustSpeed: 2500, propellantMass: 5000,
  payloadMass: 1000, stageCount: 3, emptyStageMass: 700, escapeBody: 0, launchSpeed: 11.2,
  deepSpaceTarget: 0, travelSpeed: 12, moonMission: 0, marsMission: 0,
  indiaSystem: 0, spaceOrganization: 0, debrisLevel: 50, debrisMitigation: 50,
}

const spaceSatelliteTypes = [
  { name: 'Communication', purpose: 'relay telephone, television and internet signals', examples: 'INSAT / GSAT', orbit: 'often geostationary for continuous regional service' },
  { name: 'Weather', purpose: 'observe clouds, storms and changing weather', examples: 'INSAT / GSAT', orbit: 'geostationary or polar depending on coverage needs' },
  { name: 'Broadcast', purpose: 'deliver television and radio programmes', examples: 'INSAT / GSAT', orbit: 'geostationary service can see a broad region' },
  { name: 'Navigation', purpose: 'help determine position and timing', examples: 'IRNSS / NavIC', orbit: 'a planned constellation of satellites' },
  { name: 'Earth observation', purpose: 'map land, oceans, forests, ice and disasters', examples: 'IRS', orbit: 'often a polar or sun-synchronous path' },
  { name: 'Scientific research', purpose: 'study Earth, space and the universe', examples: 'Hubble Space Telescope / research satellites', orbit: 'chosen for the instrument and research goal' },
  { name: 'Security', purpose: 'support national security and observation', examples: 'specialized Earth-observation spacecraft', orbit: 'chosen for the mission; details vary' },
]

const escapeBodies = [
  { name: 'Earth', mass: 5.972e24, radius: 6.371e6 },
  { name: 'Moon', mass: 7.342e22, radius: 1.7374e6 },
  { name: 'Mars', mass: 6.417e23, radius: 3.3895e6 },
]

const deepSpaceTargets = [
  { name: 'Moon', distanceKm: 384400, note: 'average Earth–Moon distance' },
  { name: 'Mars', distanceKm: 54600000, note: 'an approximate close-approach distance; it changes over time' },
  { name: 'Asteroid', distanceKm: 100000000, note: 'illustrative distance for a nearby small-body mission' },
]

const spaceMissionModes = ['Flyby', 'Orbiter', 'Lander', 'Rover', 'Sample return']

const moonMissionExamples = [
  { name: 'Luna 2', year: 1959, mode: 'uncrewed impact mission', result: 'first spacecraft to reach the Moon' },
  { name: 'Apollo 11', year: 1969, mode: 'crewed landing', result: 'Neil Armstrong and Buzz Aldrin walked on the Moon' },
  { name: 'Chandrayaan-1', year: 2008, mode: 'Indian lunar orbiter', result: 'returned important evidence of water-related molecules on the Moon' },
  { name: 'Luna sample-return missions', year: '1970s', mode: 'robotic lander and sample return', result: 'collected lunar material for laboratory study' },
]

const marsMissionExamples = [
  { name: 'Mariner 4', year: 1965, mode: 'flyby', result: 'sent the first close-up images of Mars' },
  { name: 'Viking', year: 1976, mode: 'orbiters and landers', result: 'studied the planet from orbit and its surface' },
  { name: 'Curiosity', year: 2012, mode: 'rover', result: 'explores rocks and past habitability' },
  { name: 'Mars Orbiter Mission (Mangalyaan)', year: '2013–14', mode: 'Indian orbiter', result: 'ISRO reached Mars orbit on its first attempt' },
]

const indiaSpaceSystems = [
  { name: 'INSAT / GSAT', role: 'communication, television broadcasting and meteorology', vehicle: 'GSLV and other suitable launchers' },
  { name: 'IRS', role: 'remote sensing, natural-resource and disaster monitoring', vehicle: 'PSLV' },
  { name: 'IRNSS / NavIC', role: 'regional navigation and precise positioning', vehicle: 'PSLV' },
  { name: 'EDUSAT', role: 'satellite-supported education', vehicle: 'GSLV' },
  { name: 'Chandrayaan-1', role: 'lunar science and mapping', vehicle: 'PSLV' },
  { name: 'Mangalyaan', role: 'Mars observation from orbit', vehicle: 'PSLV' },
]

const spaceOrganizations = [
  { name: 'ISRO', role: 'India’s national space agency; develops missions and launch vehicles', place: 'Headquarters: Bengaluru' },
  { name: 'NASA', role: 'United States civil space and aeronautics agency', place: 'United States' },
  { name: 'Vikram Sarabhai Space Centre', role: 'launch-vehicle research and development', place: 'Thiruvananthapuram' },
  { name: 'Satish Dhawan Space Centre', role: 'major Indian launch facility', place: 'Sriharikota' },
  { name: 'Space Applications Centre', role: 'space applications and satellite payload work', place: 'Ahmedabad' },
  { name: 'Launch sites in the textbook', role: 'launch facilities named include Thumba, Sriharikota and Chandipur', place: 'India' },
  { name: 'Vikram Sarabhai and PRL', role: 'Sarabhai helped establish India’s space programme and the Physical Research Laboratory', place: 'Ahmedabad; first launch centre at Thumba' },
]

function getSpaceMetrics(values) {
  const G = 6.6743e-11
  const earthMass = 5.972e24
  const earthRadius = 6.371e6
  const altitudeM = values.orbitAltitude * 1000
  const orbitalRadiusM = earthRadius + altitudeM
  const circularSpeedMs = Math.sqrt(G * earthMass / orbitalRadiusM)
  const circularSpeedKms = circularSpeedMs / 1000
  const orbitalPeriodHours = 2 * Math.PI * orbitalRadiusM / circularSpeedMs / 3600
  const selectedOrbitSpeed = circularSpeedKms * values.orbitSpeedFactor
  const selectedOrbitState = values.orbitSpeedFactor < 0.98
    ? 'Below circular speed: a low tangential launch may intersect Earth; exact path depends on altitude and direction.'
    : values.orbitSpeedFactor <= 1.02
      ? 'Near circular-orbit speed: gravity bends the path into a nearly circular orbit.'
      : values.orbitSpeedFactor < Math.sqrt(2)
        ? 'Above circular speed but below escape speed: a suitable trajectory is elliptical.'
        : 'At or above local escape speed in this idealized model.'
  const orbitClass = values.orbitAltitude < 2000 ? 'Low Earth orbit (LEO)'
    : values.orbitAltitude < 35780 ? 'Medium Earth orbit (MEO)'
      : 'High orbit (chapter classification)'
  const geostationaryPeriod = 86164
  const geostationaryRadius = Math.cbrt(G * earthMass * geostationaryPeriod ** 2 / (4 * Math.PI ** 2))
  const geostationaryAltitudeKm = geostationaryRadius / 1000 - earthRadius / 1000
  const targetAltitudeM = values.orbitCompareAltitude * 1000 + earthRadius
  const targetSpeedMs = Math.sqrt(G * earthMass / targetAltitudeM)
  const targetPeriodHours = 2 * Math.PI * targetAltitudeM / targetSpeedMs / 3600
  const solarPowerW = 1361 * values.panelArea * values.panelEfficiency / 100 * values.sunlight / 100
  const thrustN = values.burnRate * values.exhaustSpeed
  const initialRocketMass = values.propellantMass + values.payloadMass + values.emptyStageMass * values.stageCount
  const initialAcceleration = thrustN / initialRocketMass
  const discardedMass = Math.max(0, values.stageCount - 1) * values.emptyStageMass
  const escapeBody = escapeBodies[values.escapeBody]
  const escapeSpeedKms = Math.sqrt(2 * G * escapeBody.mass / escapeBody.radius) / 1000
  const escapeStatus = values.launchSpeed >= escapeSpeedKms
    ? 'At or above the ideal minimum escape speed (ignoring atmosphere and steering losses).'
    : 'Below the ideal escape speed; without more energy, the spacecraft remains gravitationally bound.'
  const destination = deepSpaceTargets[values.deepSpaceTarget]
  const radioDelaySeconds = destination.distanceKm / 299792.458
  const straightLineTravelDays = destination.distanceKm / values.travelSpeed / 86400
  const satellite = spaceSatelliteTypes[values.satelliteType]
  const moonMission = moonMissionExamples[values.moonMission]
  const marsMission = marsMissionExamples[values.marsMission]
  const indiaSystem = indiaSpaceSystems[values.indiaSystem]
  const organization = spaceOrganizations[values.spaceOrganization]
  const debrisRiskIndex = values.debrisLevel * (1 - values.debrisMitigation / 100)
  const communicationRoute = ['Ground station → satellite uplink', 'Satellite relays the signal', 'Satellite downlink → receiving station / device'][values.communicationStep]

  return {
    circularSpeedKms, orbitalPeriodHours, selectedOrbitSpeed, selectedOrbitState, orbitClass,
    geostationaryAltitudeKm, targetPeriodHours, targetSpeedKms: targetSpeedMs / 1000,
    solarPowerW, thrustN, initialAcceleration, discardedMass, escapeBody, escapeSpeedKms,
    escapeStatus, destination, radioDelaySeconds, straightLineTravelDays, satellite,
    moonMission, marsMission, indiaSystem, organization, debrisRiskIndex, communicationRoute,
  }
}

function SpaceVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-space')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'Space missions explore and serve', kind: 'missions', body: 'Some missions place artificial satellites around Earth for useful services and research. Other spacecraft travel outward to study the Moon, planets, asteroids, comets or more distant space.', how: 'A mission starts with a question or service goal. Scientists and engineers choose spacecraft, instruments, orbit or destination, communication links and a launch plan.', why: 'Space research gives us new knowledge and practical services, from forecasting storms to communicating across long distances.', example: 'Sputnik 1 became the first artificial satellite in 1957. Yuri Gagarin orbited Earth in 1961; Neil Armstrong stepped on the Moon in 1969; Rakesh Sharma, Kalpana Chawla and Sunita Williams also travelled to space.', formula: 'Mission goal → spacecraft + instruments + trajectory + data', question: 'What is one main purpose of a space mission?', choices: ['Explore space or provide useful services', 'Change the laws of gravity', 'Stop Earth from rotating'], correct: 0 },
    { title: 'A satellite is an object in orbit', kind: 'satellite', body: 'A satellite is an object that revolves around a larger body. The Moon is Earth’s natural satellite; a human-made object placed in orbit is an artificial satellite.', how: 'Gravity pulls the satellite toward Earth while its sideways motion carries it forward. A satellite also needs instruments, communication equipment and a power source.', why: 'Satellites are useful only when their orbit and instruments fit the mission.', example: 'A satellite uses solar panels to power electronics and antennas to receive or send signals.', formula: 'Gravity inward + sideways motion → orbit', question: 'Which is Earth’s natural satellite?', choices: ['The Moon', 'The Sun', 'Mars'], correct: 0 },
    { title: 'Solar panels power many satellites', kind: 'solar-power', body: 'Many satellites use photovoltaic solar panels to convert sunlight into electrical energy. Batteries can store energy for periods when the spacecraft is in Earth’s shadow.', how: 'Panel area, efficiency and available sunlight affect electrical output. The model uses sunlight intensity near Earth and treats panel orientation simply.', why: 'A spacecraft far from a wall socket needs a reliable source of electricity for instruments and communication.', example: 'A satellite may use stored battery power while it passes through Earth’s shadow.', formula: 'Power ≈ sunlight intensity × panel area × efficiency', question: 'What do photovoltaic panels do?', choices: ['Convert sunlight into electricity', 'Make gravity disappear', 'Send the satellite into orbit by themselves'], correct: 0 },
    { title: 'Satellite types match different jobs', kind: 'satellite-types', body: 'Artificial satellites can support communication, broadcasting, weather forecasting, navigation, security, Earth observation and scientific research. Each carries instruments suited to its task.', how: 'Select a mission type to see its purpose, example series and a commonly suitable orbit. Orbit choices depend on coverage and technical needs.', why: 'A satellite is designed around the information or service people need from it.', example: 'Earth-observation satellites help map forests, oceans, ice and areas affected by floods.', formula: 'Purpose determines instrument, orbit and data', question: 'Which satellite type studies clouds and storms?', choices: ['Weather satellite', 'Broadcast satellite only', 'A launch vehicle'], correct: 0 },
    { title: 'Satellites relay messages around Earth', kind: 'communication', body: 'A communication satellite receives a signal from a ground station, processes or relays it, and sends it back toward another station or user. This connection helps link distant regions.', how: 'Follow the signal through uplink, satellite relay and downlink. The satellite must be visible to the relevant ground stations and have suitable communication equipment.', why: 'Satellite links support television, telephone and data services, especially over large or remote regions.', example: 'A television signal can travel from a broadcast station to a satellite and then down to receiving dishes.', formula: 'Uplink → satellite relay → downlink', question: 'What does a communication satellite do?', choices: ['Relays signals between distant places', 'Creates the original television programme', 'Changes radio waves into gravity'], correct: 0 },
    { title: 'Gravity supplies the centripetal force', kind: 'orbital-speed', body: 'A satellite in a circular orbit is continually falling around Earth. Earth’s gravity supplies the inward centripetal force that continually changes the satellite’s direction.', how: 'Equating gravitational force with centripetal force gives circular speed v = √(GM/r), where r is measured from Earth’s centre, not its surface.', why: 'A satellite needs the right sideways speed for its chosen orbit: too slow or too fast gives a different path.', example: 'At higher circular orbits, the required speed is lower than in a low Earth orbit.', formula: 'v = √(GM/r)', question: 'What provides the centripetal force for an Earth satellite?', choices: ['Earth’s gravity', 'The satellite’s solar panels', 'Air resistance'], correct: 0 },
    { title: 'Orbit altitude changes speed and orbit class', kind: 'orbit-classes', body: 'The chapter groups satellite orbits by height: low Earth orbit is about 180–2,000 km, medium Earth orbit about 2,000–35,780 km, and high orbit at or above about 35,780 km.', how: 'Move the orbit-height control to compare the class and circular speed. These are the textbook’s broad altitude bands; real mission orbits are chosen for their purpose.', why: 'Different heights provide different coverage, travel times and viewing conditions.', example: 'The International Space Station and Hubble telescope are in low Earth orbit; many navigation satellites use medium orbits.', formula: 'LEO: 180–2,000 km · MEO: 2,000–35,780 km · high: ≥35,780 km', question: 'Which orbit class is used by many navigation satellites?', choices: ['Medium Earth orbit', 'Only low orbit', 'Only a surface path'], correct: 0 },
    { title: 'Geostationary and polar orbits see different regions', kind: 'geo-polar', body: 'A geostationary satellite circles above the equator in the same direction as Earth’s rotation and takes about one sidereal day per orbit, so it appears above nearly the same point. A polar satellite passes over high latitudes as Earth turns beneath it.', how: 'Compare the equatorial geostationary path with a north-south polar path. Geostationary coverage is useful for continuous regional viewing; polar paths can scan nearly all latitudes.', why: 'Orbit geometry determines which parts of Earth a satellite can observe.', example: 'A geostationary weather satellite can keep watching a region, while a polar Earth-observation satellite revisits many locations.', formula: 'Geostationary: equatorial + prograde + ≈23 h 56 min period', question: 'Why are geostationary satellites poor for viewing polar regions?', choices: ['They remain above the equatorial region', 'They orbit below Earth’s surface', 'They have no instruments'], correct: 0 },
    { title: 'Orbital period grows with orbital radius', kind: 'orbital-period', body: 'A satellite farther from Earth travels around a larger path and moves more slowly. Its orbital period becomes longer. This follows the same gravitational relationship described by Kepler’s third law.', how: 'The circular-orbit model calculates speed and period from the distance between the satellite and Earth’s centre. Increasing orbit height makes the period increase.', why: 'Period helps planners choose a satellite’s revisit time and whether it can remain over a region.', example: 'A geostationary satellite’s orbital period matches Earth’s rotation, so it appears nearly fixed in the sky.', formula: 'T = 2πr/v · T² ∝ r³ for a central mass', question: 'What happens to orbital period as orbit radius increases?', choices: ['It gets longer', 'It always becomes zero', 'It stays exactly the same'], correct: 0 },
    { title: 'Rocket thrust follows Newton’s third law', kind: 'rocket-thrust', body: 'A rocket pushes hot exhaust backward through a nozzle. The exhaust pushes the rocket forward with an equal and opposite force: an example of Newton’s third law.', how: 'The model estimates thrust from exhaust mass flow and exhaust speed. Real launch vehicles involve complex engines, changing mass, gravity and atmospheric drag.', why: 'Unlike a balloon or propeller plane, a rocket carries its own reaction mass and can thrust in the vacuum of space.', example: 'When air rushes out of an untied balloon, the balloon moves in the opposite direction.', formula: 'Thrust ≈ exhaust mass flow rate × exhaust speed', question: 'Why does a rocket move forward when exhaust leaves backward?', choices: ['Action and reaction forces', 'The rocket pushes against empty space', 'The exhaust pulls the rocket backward'], correct: 0 },
    { title: 'Multistage rockets drop empty mass', kind: 'staging', body: 'A launch vehicle carries a large amount of fuel. In a multistage rocket, an empty stage can be detached, so later stages do not need to accelerate that empty tank and engine.', how: 'Adjust stage count, payload and illustrative empty-stage mass. The model compares the mass discarded during staging; it is not a real vehicle design calculator.', why: 'Reducing carried mass helps the remaining stages accelerate the payload more effectively.', example: 'The textbook’s PSLV diagram shows four stages using solid and liquid propulsion.', formula: 'Stage burns fuel → empty stage separates → next stage continues', question: 'Why discard an empty rocket stage?', choices: ['To reduce mass carried by later stages', 'To make the payload heavier', 'To stop the rocket moving'], correct: 0 },
    { title: 'Escape velocity is a minimum energy threshold', kind: 'escape', body: 'Escape velocity is the minimum launch speed needed to escape a planet’s gravity in an ideal model without further propulsion. It depends on the planet’s mass and radius, not on the spacecraft’s mass.', how: 'Use vₑ = √(2GM/R) and compare the selected launch speed with the calculated value. Air resistance, launch direction and continued engine thrust are not included.', why: 'Spacecraft travelling away from Earth need enough total energy to reach their destination.', example: 'Earth’s surface escape speed is about 11.2 km/s; the Moon’s is much lower.', formula: 'vₑ = √(2GM/R)', question: 'Does escape velocity depend on the spacecraft’s mass?', choices: ['No, not in this ideal formula', 'Yes, heavier spacecraft always need more speed', 'Only if it has solar panels'], correct: 0 },
    { title: 'Deep-space missions use different flight paths', kind: 'deep-space', body: 'Spacecraft sent beyond Earth can fly past a target, orbit it, land on it, explore it with a rover, or collect samples and return them. Radio signals carry commands and scientific data.', how: 'Choose a destination and spacecraft speed for an illustrative straight-line travel-time estimate. Real missions use curved trajectories, gravity assists, launch windows and changing distances.', why: 'Different mission designs answer different questions while balancing travel time, fuel and scientific goals.', example: 'A flyby observes a world during a pass; an orbiter can study it repeatedly from space.', formula: 'Flyby · orbiter · lander · rover · sample return', question: 'Which mission type can explore a planet’s surface by driving?', choices: ['Rover', 'Broadcast satellite', 'Geostationary relay'], correct: 0 },
    { title: 'Moon missions began with robotic exploration', kind: 'moon-missions', body: 'The Moon was the first world beyond Earth explored by spacecraft. Missions have included flybys, impacts, orbiters, landers, crewed visits and sample returns.', how: 'Explore a timeline of landmark missions and their mission types. Instruments can study lunar rocks, surface conditions, gravity and water-related evidence.', why: 'Robotic and human missions build knowledge and develop technology for future exploration.', example: 'Chandrayaan-1, launched by India in 2008, orbited the Moon and returned important evidence of water-related molecules.', formula: 'Observe → orbit / land → measure → send data to Earth', question: 'What was Chandrayaan-1’s destination?', choices: ['The Moon', 'Mars', 'Venus'], correct: 0 },
    { title: 'Mars missions can orbit, land or rove', kind: 'mars-missions', body: 'Mars is much farther away than the Moon. Missions have used flybys, orbiters, landers and rovers to study its surface and atmosphere.', how: 'Compare the mission mode and purpose for selected Mars spacecraft. Travel needs careful timing because Earth and Mars move around the Sun.', why: 'Mars observations help scientists understand how planets change and whether environments could once have supported life.', example: 'ISRO’s Mars Orbiter Mission, called Mangalyaan, launched in 2013 and entered Mars orbit in 2014.', formula: 'Launch window + interplanetary trajectory + spacecraft operations', question: 'What kind of spacecraft was Mangalyaan?', choices: ['Mars orbiter', 'Lunar lander', 'Earth weather balloon'], correct: 0 },
    { title: 'India uses satellites and launch vehicles', kind: 'india-systems', body: 'India’s space programme provides communication, broadcasting, education, navigation, Earth observation and planetary science missions. PSLV and GSLV are important Indian launch vehicles.', how: 'Select a system to see its main role and an associated launch vehicle named in the textbook. Specific launches can use different vehicles depending on mission requirements.', why: 'Space technology supports national services, disaster management, research and education.', example: 'IRS satellites support remote sensing; IRNSS, now known as NavIC, supports regional navigation.', formula: 'Mission need → satellite system → appropriate launcher', question: 'Which Indian satellite system supports regional navigation?', choices: ['IRNSS / NavIC', 'IRS only', 'INSAT only'], correct: 0 },
    { title: 'Space organizations and launch centers work together', kind: 'organizations', body: 'Space missions need organizations for research, spacecraft design, launch vehicles, launch facilities, communication and data applications. Teams of scientists and engineers work together.', how: 'Select an agency, research centre or launch site to learn its role and location. The examples include those named in the chapter.', why: 'Large missions require coordinated work across many specialties and facilities.', example: 'Satish Dhawan Space Centre at Sriharikota is a major Indian launch facility.', formula: 'Research + engineering + launch operations + mission control', question: 'Where is Satish Dhawan Space Centre?', choices: ['Sriharikota', 'Ahmedabad', 'Thiruvananthapuram'], correct: 0 },
    { title: 'Space debris can damage working spacecraft', kind: 'debris', body: 'Space debris includes inactive satellites, discarded launcher parts and fragments from collisions. Even small pieces can travel quickly and damage spacecraft.', how: 'Adjust a qualitative debris-density and mitigation model. Tracking objects, planning collision avoidance and responsibly disposing of spacecraft can reduce risk; the index is illustrative, not a measured probability.', why: 'Managing debris helps protect current satellites and keep future space activity possible.', example: 'A retired satellite left in a busy orbit adds to the objects that operators may need to track.', formula: 'More debris + higher relative speed → greater collision concern', question: 'Which action can help reduce future orbital debris?', choices: ['Track objects and plan responsible disposal', 'Add unnecessary objects to orbit', 'Ignore collision warnings'], correct: 0 },
  ]
  const currentPage = pages[page]
  const metrics = getSpaceMetrics(spaceDefaults)
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${currentPage.title}. ${currentPage.body} How it works: ${currentPage.how} Example: ${currentPage.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.84
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = choiceIndex => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === currentPage.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-space', JSON.stringify(next))
    }
  }
  const movePage = next => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book space-book">
      <div className="visual-top"><span>CHAPTER 10 · SPACE MISSION CONTROL {page + 1} · {currentPage.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{currentPage.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><SpaceDiagram kind={currentPage.kind} values={spaceDefaults} metrics={metrics} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Mission briefing!</span>
          <p>{currentPage.body}</p>
          <div className="picture-why"><b>How it works</b><p>{currentPage.how}</p></div>
          <div className="picture-example"><b>Mission example</b><p>{currentPage.example}</p></div>
          <div className="picture-formula"><b>Key idea</b><code>{currentPage.formula}</code></div>
          <div className="picture-why"><b>Why it matters</b><p>{currentPage.why}</p></div>
        </aside>
      </div>
      <AdvancedSpaceSimulation key={currentPage.kind} kind={currentPage.kind} />
      <section className="mini-check">
        <div className="mini-mascot">🛰️</div>
        <div className="mini-question">
          <span>QUICK CHECK · MISSION {page + 1}</span><b>{currentPage.question}</b>
          <div className="mini-options">{currentPage.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === currentPage.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === currentPage.correct ? 'mini-right' : 'mini-wrong'}>{answer === currentPage.correct ? 'Correct! You earned a star.' : `Review the model: ${currentPage.choices[currentPage.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous mission</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open mission ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next mission →</button>
      </div>
    </div>
  )
}

function AdvancedSpaceSimulation({ kind }) {
  const [values, setValues] = useState(spaceDefaults)
  const set = (key, value) => setValues(old => ({ ...old, [key]: Number(value) }))
  const reset = () => setValues(spaceDefaults)
  const metrics = getSpaceMetrics(values)
  const titles = {
    missions: 'Mission planner: orbit or explore',
    satellite: 'Satellite parts and mission payload',
    'solar-power': 'Solar-array power estimator',
    'satellite-types': 'Satellite mission classifier',
    communication: 'Uplink, relay and downlink simulator',
    'orbital-speed': 'Circular orbit and critical velocity',
    'orbit-classes': 'Orbit altitude and circular-speed explorer',
    'geo-polar': 'Geostationary versus polar coverage',
    'orbital-period': 'Orbital period and Kepler relationship',
    'rocket-thrust': 'Rocket thrust and Newton’s third law',
    staging: 'Multistage mass-shedding model',
    escape: 'Planetary escape-velocity calculator',
    'deep-space': 'Deep-space route and signal-delay model',
    'moon-missions': 'Moon mission timeline explorer',
    'mars-missions': 'Mars mission mode and timeline',
    'india-systems': 'Indian satellite-system selector',
    organizations: 'Space agency and center explorer',
    debris: 'Orbital debris-risk and mitigation model',
  }
  const range = (label, key, min, max, step = 1, display = value => String(value)) => (
    <label key={key}><span><b>{label}</b><em>{display(values[key])}</em></span><input type="range" min={min} max={max} step={step} value={values[key]} onChange={event => set(key, event.target.value)} /></label>
  )

  return (
    <section className="concept-simulation space-simulation">
      <div className="simulation-head"><div><span>ADVANCED INTERACTIVE SPACE SCIENCE LAB</span><h3>{titles[kind]}</h3></div><span className="simulation-badge">CHAPTER 10</span></div>
      <div className="simulation-stage"><SpaceDiagram kind={kind} values={values} metrics={metrics} /></div>
      <div className="simulation-controls">
        {kind === 'missions' && <>
          {range('Mission objective', 'missionType', 0, 1, 1, v => v ? 'Explore another world' : 'Operate an Earth-orbiting satellite')}
          <p>{values.missionType ? 'A deep-space mission plans a destination, trajectory, instruments, communication and safe operations.' : 'An Earth-orbiting mission chooses an orbit and payload for communication, observation, navigation or research.'}</p>
          <p>Historical milestones: Yuri Gagarin orbited Earth in 1961; Neil Armstrong stepped on the Moon in 1969; Rakesh Sharma travelled to space in 1984.</p>
        </>}
        {kind === 'satellite' && <>
          {range('Power source', 'sunlight', 0, 100, 1, v => `${v}% sunlight available`)}
          {range('Mission instrument load', 'panelArea', 1, 20, 1, v => `${v} m² panel area`)}
          <p>Satellites combine a bus (power, communication, control) with mission instruments. Solar arrays supply about {metrics.solarPowerW.toFixed(0)} W under the simplified settings; batteries can bridge shadow periods.</p>
          <p>Sputnik 1, launched by the Soviet Union in 1957, was the first artificial satellite.</p>
        </>}
        {kind === 'solar-power' && <>
          {range('Panel area', 'panelArea', 1, 40, 1, v => `${v} m²`)}
          {range('Panel efficiency', 'panelEfficiency', 5, 40, 1, v => `${v}%`)}
          {range('Sunlit fraction', 'sunlight', 0, 100, 1, v => `${v}%`)}
          <p>Illustrative solar output ≈ {metrics.solarPowerW.toFixed(0)} W using 1,361 W/m² sunlight near Earth. Panel angle, temperature, shadow and degradation are simplified.</p>
        </>}
        {kind === 'satellite-types' && <>
          {range('Satellite mission', 'satelliteType', 0, 6, 1, v => spaceSatelliteTypes[v].name)}
          <p><b>Purpose:</b> {metrics.satellite.purpose}.</p><p><b>Examples:</b> {metrics.satellite.examples}. <b>Orbit idea:</b> {metrics.satellite.orbit}.</p>
        </>}
        {kind === 'communication' && <>
          {range('Signal path', 'communicationStep', 0, 2, 1, v => ['Uplink', 'Satellite relay', 'Downlink'][v])}
          <p>Current stage: {metrics.communicationRoute}.</p>
          <p>Signals use radio waves; spacecraft need antennas and ground stations. A satellite relays a signal but does not create the original phone call or TV programme.</p>
        </>}
        {kind === 'orbital-speed' && <>
          {range('Orbit altitude above Earth', 'orbitAltitude', 180, 35780, 10, v => `${v.toLocaleString()} km`)}
          {range('Speed compared with circular speed', 'orbitSpeedFactor', 0.5, 1.5, 0.01, v => `${v.toFixed(2)} × vc`)}
          <p>At {values.orbitAltitude.toLocaleString()} km, circular speed vc ≈ {metrics.circularSpeedKms.toFixed(2)} km/s. Selected speed ≈ {metrics.selectedOrbitSpeed.toFixed(2)} km/s.</p>
          <p>{metrics.selectedOrbitState} Circular speed depends on Earth’s mass and orbital radius—not satellite mass.</p>
        </>}
        {kind === 'orbit-classes' && <>
          {range('Altitude above Earth', 'orbitAltitude', 180, 100000, 10, v => `${v.toLocaleString()} km`)}
          <p>Classification: <b>{metrics.orbitClass}</b>. Circular speed ≈ {metrics.circularSpeedKms.toFixed(2)} km/s; ideal circular period ≈ {metrics.orbitalPeriodHours.toFixed(2)} h.</p>
          <p>Book altitude bands: LEO 180–2,000 km; MEO 2,000–35,780 km; high orbit ≥35,780 km. Boundaries are broad teaching categories.</p>
        </>}
        {kind === 'geo-polar' && <>
          {range('View orbit', 'orbitPlane', 0, 1, 1, v => v ? 'Polar orbit · global latitude coverage' : 'Equatorial geostationary orbit')}
          <p>Geostationary altitude from the circular two-body model ≈ {metrics.geostationaryAltitudeKm.toFixed(0)} km, with a sidereal-day period. A polar satellite crosses different latitudes as Earth rotates beneath it.</p>
          <p>Geostationary requires a circular equatorial orbit moving prograde; “geosynchronous” alone does not always mean fixed over one point.</p>
        </>}
        {kind === 'orbital-period' && <>
          {range('Orbit altitude above Earth', 'orbitCompareAltitude', 180, 100000, 10, v => `${v.toLocaleString()} km`)}
          <p>At this altitude: circular speed ≈ {metrics.targetSpeedKms.toFixed(2)} km/s and period ≈ {metrics.targetPeriodHours.toFixed(2)} h.</p>
          <p>Kepler’s third law for satellites around Earth: T² ∝ r³, where r is measured from Earth’s centre.</p>
        </>}
        {kind === 'rocket-thrust' && <>
          {range('Exhaust mass flow', 'burnRate', 1, 100, 1, v => `${v} kg/s`)}
          {range('Exhaust speed', 'exhaustSpeed', 500, 4500, 50, v => `${v} m/s`)}
          {range('Payload and vehicle mass proxy', 'payloadMass', 100, 10000, 100, v => `${v.toLocaleString()} kg`)}
          <p>Idealized thrust ≈ {metrics.thrustN.toLocaleString()} N from exhaust flow × exhaust speed. The reaction force points the opposite way to the expelled gas.</p>
          <p>Illustrative initial acceleration ≈ {metrics.initialAcceleration.toFixed(2)} m/s² using the total model mass. Gravity and changing mass are not included.</p>
          <p>This classroom model omits changing mass, pressure thrust, gravity losses and atmospheric drag; it is not a launch-vehicle design tool.</p>
        </>}
        {kind === 'staging' && <>
          {range('Number of stages', 'stageCount', 1, 4, 1, v => `${v} stages`)}
          {range('Launch architecture', 'reusableLaunch', 0, 1, 1, v => v ? 'Reusable space shuttle concept' : 'Expendable multistage vehicle')}
          {range('Payload mass', 'payloadMass', 100, 10000, 100, v => `${v.toLocaleString()} kg`)}
          {range('Illustrative empty mass per stage', 'emptyStageMass', 100, 3000, 100, v => `${v.toLocaleString()} kg`)}
          {range('Initial propellant mass', 'propellantMass', 500, 30000, 500, v => `${v.toLocaleString()} kg`)}
          <p>When all but the final stage are discarded, this model removes ≈ {metrics.discardedMass.toLocaleString()} kg of empty hardware from the carried mass.</p>
          <p>{values.reusableLaunch ? 'The space-shuttle concept reused the orbiter; the external fuel tank was not reused.' : 'PSLV and other launch vehicles use multiple stages; empty stages are dropped during flight.'}</p>
          <p>Stage count alone does not determine mission success: real design depends on payload, propulsion, structure, trajectory and safety margins.</p>
        </>}
        {kind === 'escape' && <>
          {range('World', 'escapeBody', 0, 2, 1, v => escapeBodies[v].name)}
          {range('Spacecraft speed', 'launchSpeed', 0, 25, 0.1, v => `${v.toFixed(1)} km/s`)}
          <p>{metrics.escapeBody.name} ideal surface escape speed ≈ {metrics.escapeSpeedKms.toFixed(2)} km/s. {metrics.escapeStatus}</p>
          <p>Formula: vₑ = √(2GM/R). Earth is about 11.2 km/s; the real launch needs to account for atmosphere and trajectory.</p>
        </>}
        {kind === 'deep-space' && <>
          {range('Destination', 'deepSpaceTarget', 0, 2, 1, v => deepSpaceTargets[v].name)}
          {range('Mission mode', 'missionMode', 0, 4, 1, v => spaceMissionModes[v])}
          {range('Illustrative average travel speed', 'travelSpeed', 1, 30, 0.5, v => `${v.toFixed(1)} km/s`)}
          <p>Mission type: <b>{spaceMissionModes[values.missionMode]}</b>. Missions may fly past, orbit, land, explore with a rover or return samples.</p>
          <p>Distance used: {metrics.destination.distanceKm.toLocaleString()} km ({metrics.destination.note}). Straight-line estimate ≈ {metrics.straightLineTravelDays.toFixed(1)} days; this is not an actual trajectory forecast.</p>
          <p>One-way radio signal delay at this distance ≈ {metrics.radioDelaySeconds.toFixed(1)} s. Real mission distances and travel times change with planetary positions and flight paths.</p>
        </>}
        {kind === 'moon-missions' && <>
          {range('Moon mission example', 'moonMission', 0, 3, 1, v => moonMissionExamples[v].name)}
          <p>{metrics.moonMission.year} · {metrics.moonMission.mode}. {metrics.moonMission.result}.</p>
          <p>Mission instruments can measure the Moon remotely; landers and sample-return craft can also study surface material directly.</p>
        </>}
        {kind === 'mars-missions' && <>
          {range('Mars mission example', 'marsMission', 0, 3, 1, v => marsMissionExamples[v].name)}
          <p>{metrics.marsMission.year} · {metrics.marsMission.mode}. {metrics.marsMission.result}.</p>
          <p>Mars missions require long-range communication, autonomous navigation and careful planning around launch windows.</p>
        </>}
        {kind === 'india-systems' && <>
          {range('Indian space system / mission', 'indiaSystem', 0, 5, 1, v => indiaSpaceSystems[v].name)}
          <p><b>Role:</b> {metrics.indiaSystem.role}.</p><p><b>Example launcher:</b> {metrics.indiaSystem.vehicle}. The exact launcher depends on the spacecraft and orbit.</p>
        </>}
        {kind === 'organizations' && <>
          {range('Agency, centre, scientist or launch site', 'spaceOrganization', 0, 6, 1, v => spaceOrganizations[v].name)}
          <p>{metrics.organization.role}. <b>{metrics.organization.place}.</b></p>
          <p>Space projects share work among research laboratories, applications teams, launch facilities, spacecraft operators and international partners.</p>
        </>}
        {kind === 'debris' && <>
          {range('Illustrative debris environment', 'debrisLevel', 0, 100, 1, v => `${v}% relative model`)}
          {range('Tracking / avoidance / disposal effort', 'debrisMitigation', 0, 100, 1, v => `${v}% effort model`)}
          <p>Illustrative concern index: {metrics.debrisRiskIndex.toFixed(0)} (not a collision probability). Higher object density and relative speed increase concern.</p>
          <p>Operators track objects, plan collision avoidance when needed, and consider responsible end-of-mission disposal.</p>
        </>}
        <button className="simulation-reset" onClick={reset}>Reset model</button>
      </div>
    </section>
  )
}

function SpaceDiagram({ kind, values, metrics }) {
  return (
    <svg viewBox="0 0 620 220" role="img" aria-label={`Interactive ${kind} space mission model`}>
      <defs><marker id="space-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6b63c6"/></marker></defs>
      {(kind === 'missions' || kind === 'deep-space' || kind === 'moon-missions' || kind === 'mars-missions') && <>
        <circle cx="150" cy="112" r="44" fill="#4485b8" stroke="#92bbd7" strokeWidth="3"/><text x="150" y="118" textAnchor="middle" className="svg-note">Earth</text>
        <path d="M196 112H403" stroke="#7770ce" strokeWidth="4" markerEnd="url(#space-arrow)"/>
        <circle cx="462" cy="112" r={kind==='mars-missions'?36:25} fill={kind==='mars-missions'?'#d66e4b':'#c6cbd1'} stroke="#a9b0ba" strokeWidth="3"/>
        <text x="462" y="118" textAnchor="middle" className="svg-small">{kind==='mars-missions'?'Mars':kind==='deep-space'?'target':'Moon'}</text>
        <text x="310" y="50" textAnchor="middle" className="svg-note">{kind==='missions'?(values.missionType?'deep-space explorer':'Earth-orbit service') : kind==='deep-space'?`${spaceMissionModes[values.missionMode]} mission`:'scientific observations → data to Earth'}</text>
        {kind==='moon-missions'&&<text x="310" y="188" textAnchor="middle" className="svg-small">{metrics.moonMission.name} · {metrics.moonMission.mode}</text>}
        {kind==='mars-missions'&&<text x="310" y="188" textAnchor="middle" className="svg-small">{metrics.marsMission.name} · {metrics.marsMission.mode}</text>}
      </>}
      {(kind === 'satellite' || kind === 'solar-power' || kind === 'satellite-types' || kind === 'communication') && <>
        <circle cx="312" cy="170" r="90" fill="#347baa" stroke="#8eb8d4" strokeWidth="3"/><path d="M225 172Q312 125 399 172" fill="none" stroke="#a5d2ec" strokeWidth="2"/>
        <rect x="282" y="65" width="60" height="46" rx="8" fill="#d2c68d" stroke="#86794b" strokeWidth="3"/>
        <rect x="226" y="76" width="48" height="25" fill="#597fc2" stroke="#364f83" strokeWidth="2"/><rect x="350" y="76" width="48" height="25" fill="#597fc2" stroke="#364f83" strokeWidth="2"/>
        <path d="M312 65V43" stroke="#e0b46a" strokeWidth="3"/><circle cx="312" cy="39" r="5" fill="#e0b46a"/>
        {kind==='communication'&&<><path d="M114 172Q210 55 295 82" fill="none" stroke="#f0c967" strokeWidth="3" strokeDasharray="7 5" markerEnd="url(#space-arrow)"/><path d="M331 82Q420 55 512 172" fill="none" stroke="#f0c967" strokeWidth="3" strokeDasharray="7 5" markerEnd="url(#space-arrow)"/><text x="105" y="198" className="svg-small">ground station</text><text x="515" y="198" textAnchor="end" className="svg-small">user / station</text></>}
        {kind==='satellite-types'&&<text x="310" y="31" textAnchor="middle" className="svg-note">{metrics.satellite.name} · {metrics.satellite.purpose}</text>}
        {kind==='solar-power'&&<><path d="M88 60L220 84M92 101L216 101M88 143L220 116" stroke="#e7bc58" strokeWidth="4" markerEnd="url(#space-arrow)"/><text x="116" y="39" className="svg-small">{metrics.solarPowerW.toFixed(0)} W estimate</text></>}
        {kind==='satellite'&&<text x="310" y="31" textAnchor="middle" className="svg-note">solar panels · instruments · antenna · control system</text>}
        {kind==='communication'&&<text x="310" y="31" textAnchor="middle" className="svg-note">{metrics.communicationRoute}</text>}
      </>}
      {(kind === 'orbital-speed' || kind === 'orbit-classes' || kind === 'orbital-period') && <>
        <circle cx="310" cy="118" r="46" fill="#3980b1" stroke="#83b3d2" strokeWidth="3"/><text x="310" y="124" textAnchor="middle" className="svg-note">Earth</text>
        <circle cx="310" cy="118" r={kind==='orbit-classes'?Math.min(96,54+values.orbitAltitude/1300):kind==='orbital-period'?Math.min(100,58+values.orbitCompareAltitude/1500):86} fill="none" stroke="#a29be2" strokeWidth="2" strokeDasharray="6 5"/>
        <rect x="386" y="34" width="22" height="15" rx="3" fill="#e0c47a" stroke="#756a49" strokeWidth="2"/>
        <path d="M393 51L377 68" stroke="#d7a94c" strokeWidth="2"/>
        <text x="310" y="202" textAnchor="middle" className="svg-small">{kind==='orbital-speed'?`${metrics.selectedOrbitSpeed.toFixed(2)} km/s selected`:kind==='orbit-classes'?metrics.orbitClass:`period ${metrics.targetPeriodHours.toFixed(2)} h`}</text>
      </>}
      {kind === 'geo-polar' && <>
        <circle cx="310" cy="111" r="68" fill="#347baa" stroke="#8eb8d4" strokeWidth="3"/>
        <ellipse cx="310" cy="111" rx="68" ry="22" fill="none" stroke="#b7d5e5" strokeWidth="2"/><path d="M310 43C275 77 275 145 310 179M310 43C345 77 345 145 310 179" fill="none" stroke="#b7d5e5" strokeWidth="2"/>
        {values.orbitPlane===0?<><ellipse cx="310" cy="111" rx="145" ry="77" fill="none" stroke="#e1bd63" strokeWidth="3"/><rect x="445" y="104" width="20" height="14" fill="#e1bd63"/></>:<><ellipse cx="310" cy="111" rx="50" ry="142" fill="none" stroke="#a69ee5" strokeWidth="3"/><rect x="333" y="28" width="20" height="14" fill="#a69ee5"/></>}
        <text x="310" y="208" textAnchor="middle" className="svg-small">{values.orbitPlane?'polar path crosses many latitudes':'equatorial geostationary view'}</text>
      </>}
      {(kind === 'rocket-thrust' || kind === 'staging') && <>
        <path d="M310 45L348 115H272Z" fill="#e4e6ed" stroke="#777d90" strokeWidth="3"/><rect x="282" y="112" width="56" height="54" rx="8" fill="#c6c9d4" stroke="#777d90" strokeWidth="3"/>
        <path d="M282 133L259 160V119M338 133L361 160V119" fill="#aeb6c5" stroke="#777d90" strokeWidth="3"/>
        <path d="M310 171V207M294 170L283 200M326 170L337 200" stroke="#e8a34c" strokeWidth="5" markerEnd="url(#space-arrow)"/>
        <path d="M310 43V10" stroke="#79a4d0" strokeWidth="4" markerEnd="url(#space-arrow)"/>
        {kind==='rocket-thrust'&&<text x="310" y="27" textAnchor="middle" className="svg-small">forward thrust</text>}
        {kind==='staging'&&<text x="470" y="110" textAnchor="middle" className="svg-note">{values.stageCount} stages</text>}
        <text x="310" y="215" textAnchor="middle" className="svg-small">exhaust downward · rocket thrust upward</text>
      </>}
      {kind === 'escape' && <>
        <circle cx="175" cy="137" r="52" fill="#3980b1" stroke="#83b3d2" strokeWidth="3"/><text x="175" y="143" textAnchor="middle" className="svg-note">{metrics.escapeBody.name}</text>
        <path d="M221 126Q310 44 485 53" fill="none" stroke="#e1bd63" strokeWidth="4" markerEnd="url(#space-arrow)"/>
        <rect x="284" y="77" width="24" height="16" rx="3" fill="#d7c47b"/>
        <text x="350" y="177" textAnchor="middle" className="svg-note">escape speed ≈ {metrics.escapeSpeedKms.toFixed(2)} km/s</text>
      </>}
      {kind === 'organizations' && <>
        <path d="M116 88L310 44L504 88Z" fill="#d7d9e7" stroke="#878ca5" strokeWidth="3"/><rect x="132" y="88" width="356" height="85" fill="#e8eaf2" stroke="#878ca5" strokeWidth="3"/>
        {[0,1,2,3,4].map(i=><rect key={i} x={157+i*69} y="108" width="28" height="65" fill="#bac3d4" stroke="#878ca5" strokeWidth="2"/> )}
        <text x="310" y="201" textAnchor="middle" className="svg-note">{metrics.organization.name}</text>
        <text x="310" y="28" textAnchor="middle" className="svg-small">{metrics.organization.place}</text>
      </>}
      {kind === 'india-systems' && <>
        <circle cx="310" cy="111" r="68" fill="#e4e8f0" stroke="#8b94a8" strokeWidth="3"/><path d="M281 63L327 66L350 93L333 119L345 144L318 162L291 139L270 108Z" fill="#96b9a2" stroke="#6b8f79" strokeWidth="2"/>
        <circle cx="415" cy="75" r="17" fill="#e0c47a"/><path d="M398 82Q363 91 345 104" fill="none" stroke="#6b63c6" strokeWidth="3" strokeDasharray="5 4"/>
        <text x="310" y="204" textAnchor="middle" className="svg-small">{metrics.indiaSystem.name} · {metrics.indiaSystem.vehicle}</text>
        <text x="310" y="29" textAnchor="middle" className="svg-note">Indian space applications</text>
      </>}
      {kind === 'debris' && <>
        <circle cx="310" cy="112" r="58" fill="#3980b1" stroke="#83b3d2" strokeWidth="3"/>
        <ellipse cx="310" cy="112" rx="155" ry="86" fill="none" stroke="#a29be2" strokeWidth="2"/>
        {Array.from({length:Math.round(values.debrisLevel/7)+2},(_,i)=><g key={i}><rect x={170+(i*61)%285} y={38+(i*37)%140} width="12" height="7" transform={`rotate(${i*37} ${170+(i*61)%285} ${38+(i*37)%140})`} fill={i<values.debrisMitigation/10?'#86b48c':'#d0a45f'}/></g>)}
        <text x="310" y="201" textAnchor="middle" className="svg-note">tracked objects · collision avoidance · responsible disposal</text>
      </>}
    </svg>
  )
}

function CarbonVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-carbon')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'Carbon appears in living things and everyday materials', kind: 'classification', body: 'Organic compounds are carbon compounds, but a few carbon compounds are classified as inorganic: carbon dioxide, carbon monoxide, carbonates, bicarbonates and carbides. Carbon is in foods, fuels, fibres and our bodies.', how: 'Sort each example by its chemistry. Do not decide only by whether it contains carbon: CO₂ and sodium carbonate are important exceptions.', why: 'This helps us understand why organic chemistry is often called the chemistry of carbon compounds.', example: 'Urea was made from inorganic substances in a laboratory, showing that an organic compound need not come from a living thing.', formula: 'Most carbon compounds → organic · CO₂, CO, carbonates, bicarbonates, carbides → exceptions', question: 'Which carbon compound is usually classified as inorganic?', choices: ['Carbon dioxide', 'Ethanol', 'Glucose'], correct: 0 },
    { title: 'Covalent bonds are shared electron pairs', kind: 'bonding', body: 'Carbon has four electrons in its outer shell. Instead of losing or gaining four electrons, it usually shares electron pairs with other atoms. One shared pair forms one covalent bond.', how: 'A line between atoms represents a shared pair. Two lines mean a double bond; three lines mean a triple bond.', why: 'Covalent bonding explains the shapes and properties of molecules such as methane, ethene and carbon dioxide.', example: 'In methane, carbon shares one pair with each of four hydrogen atoms, making four C–H bonds.', formula: '1 shared electron pair = 1 covalent bond', question: 'What does one line between atoms represent?', choices: ['One shared electron pair', 'A lost proton', 'A metal sheet'], correct: 0 },
    { title: 'Covalent compounds have different properties from salts', kind: 'properties', body: 'Many simple carbon compounds are made of neutral molecules, not ions. Their forces between molecules are often weaker than the attractions in ionic crystals, so many have comparatively low melting and boiling points and do not conduct electricity.', how: 'Compare the particle models: a covalent molecule stays neutral; a salt has positive and negative ions that can move when molten or dissolved.', why: 'The bonding model helps explain why fuel molecules evaporate or burn, while many salts need much higher temperatures to melt.', example: 'Methane boils at a very low temperature, while sodium chloride has a much higher melting point.', formula: 'Neutral molecules → usually poor electrical conductors', question: 'Why do many carbon compounds conduct electricity poorly?', choices: ['They usually lack mobile ions', 'They contain too many free ions', 'They are all metals'], correct: 0 },
    { title: 'Carbon makes many structures', kind: 'versatility', body: 'Carbon is tetravalent: each carbon can form four covalent bonds. It also forms strong bonds with other carbon atoms, a property called catenation. Carbon can form chains, branches, rings and multiple bonds.', how: 'Change the number of carbon atoms and choose a straight, branched or ring-like skeleton. This model shows the carbon framework; hydrogen atoms complete each carbon’s four bonds.', why: 'Tetravalency and catenation help explain the enormous variety of carbon compounds.', example: 'Carbon atoms form the short chain in propane and the ring structure in benzene.', formula: 'Tetravalency + catenation + multiple bonds → structural variety', question: 'What is carbon’s ability to bond with itself in chains called?', choices: ['Catenation', 'Neutralization', 'Condensation'], correct: 0 },
    { title: 'Hydrocarbons contain only carbon and hydrogen', kind: 'hydrocarbons', body: 'A hydrocarbon contains only carbon and hydrogen. Alkanes have only single carbon-carbon bonds; alkenes contain a double bond; alkynes contain a triple bond. Benzene is a cyclic unsaturated aromatic hydrocarbon.', how: 'Choose a family and chain length. Open-chain formula patterns are CₙH₂ₙ₊₂ for alkanes, CₙH₂ₙ for alkenes, and CₙH₂ₙ₋₂ for alkynes. The aromatic model shows benzene, C₆H₆.', why: 'Hydrocarbons are important fuels and starting materials for many useful substances.', example: 'Ethane C₂H₆ is an alkane, ethene C₂H₄ is an alkene, ethyne C₂H₂ is an alkyne, and benzene is aromatic.', formula: 'Alkane CₙH₂ₙ₊₂ · Alkene CₙH₂ₙ · Alkyne CₙH₂ₙ₋₂', question: 'Which hydrocarbon family contains a C≡C triple bond?', choices: ['Alkynes', 'Alkanes', 'Alcohols'], correct: 0 },
    { title: 'Carbon skeletons can be straight, branched or cyclic', kind: 'skeletons', body: 'The connected carbon atoms form a molecule’s carbon skeleton. It can be a straight chain, a branched chain or a closed ring. The same number of carbon atoms can be arranged in different ways.', how: 'Switch the skeleton model and observe how the carbon framework changes. The remaining carbon bonds are completed by hydrogen atoms in a real molecule.', why: 'Different skeletons can make different compounds, even when their molecular formula is the same.', example: 'Butane can be straight-chain or branched as 2-methylpropane; both have formula C₄H₁₀.', formula: 'Carbon skeleton = connected carbon-atom framework', question: 'What is a closed carbon skeleton called?', choices: ['A ring', 'A salt', 'A monomer'], correct: 0 },
    { title: 'A homologous series follows a pattern', kind: 'homologous', body: 'A homologous series is a family with the same functional group and similar chemical behavior. Consecutive members differ by one –CH₂– unit, and their physical properties change gradually.', how: 'Move along the alkane series. Each step adds one carbon and two hydrogens, increasing relative molecular mass by about 14.', why: 'A pattern lets us predict formulas and properties instead of memorizing every compound separately.', example: 'Methane CH₄ → ethane C₂H₆ → propane C₃H₈ → butane C₄H₁₀.', formula: 'Next member = previous member + CH₂', question: 'How do consecutive members of a homologous series differ?', choices: ['By –CH₂–', 'By –O₂–', 'By one proton only'], correct: 0 },
    { title: 'Isomers have the same formula but different structures', kind: 'isomers', body: 'Structural isomers have the same molecular formula but different arrangements of atoms. Their different shapes can give them different physical properties.', how: 'Compare the straight and branched structures while keeping the formula fixed. The model uses butane and pentane examples.', why: 'Isomerism is another reason a small set of elements can form a huge number of compounds.', example: 'Butane and 2-methylpropane both have formula C₄H₁₀ but different carbon skeletons.', formula: 'Same molecular formula + different structural formula = structural isomers', question: 'What stays the same in structural isomers?', choices: ['Molecular formula', 'Structure', 'Name'], correct: 0 },
    { title: 'Systematic names describe the structure', kind: 'nomenclature', body: 'IUPAC naming gives compounds a consistent name. The name indicates the longest carbon chain and, when needed, the bond type, functional group, substituent and its position.', how: 'Count carbon atoms for the root (meth-, eth-, prop-, but-), then use endings such as -ane, -ene, -ol, -al, -one or -oic acid.', why: 'A systematic name helps readers identify a compound even when common names vary between places.', example: 'CH₃–CH₂–OH has two carbon atoms and an –OH group, so its IUPAC name is ethanol.', formula: 'Root (chain length) + bond / functional-group ending', question: 'What does the ending “-ol” usually identify?', choices: ['An alcohol', 'An alkane', 'A carbonate salt'], correct: 0 },
    { title: 'Functional groups give compounds their reactions', kind: 'functional-groups', body: 'A functional group is an atom or group of atoms that gives a carbon compound characteristic reactions. A different group can turn a similar carbon chain into a different family.', how: 'Select a functional group and match it with its compound family and example. Oxygen, nitrogen and halogens can all be part of functional groups.', why: 'Recognizing the group lets us predict a compound’s family and likely chemistry.', example: 'The –COOH group identifies carboxylic acids such as ethanoic acid.', formula: 'Functional group → family name → characteristic reactions', question: 'Which group identifies carboxylic acids?', choices: ['–COOH', '–NH₂', 'C=C'], correct: 0 },
    { title: 'Combustion releases energy', kind: 'combustion', body: 'Many carbon compounds burn in oxygen to release heat and light. Complete combustion usually forms carbon dioxide and water. With insufficient oxygen, carbon monoxide or soot may form.', how: 'Choose a fuel and oxygen supply. Compare the balanced equations: limited oxygen can produce carbon monoxide, which is poisonous.', why: 'Combustion powers cooking, heating and transport, but needs enough air and careful ventilation.', example: 'Methane + oxygen → carbon dioxide + water + energy.', formula: 'Fuel + O₂ → CO₂ + H₂O + energy (complete combustion)', question: 'What condition favors complete combustion?', choices: ['Enough oxygen', 'No oxygen', 'Only water'], correct: 0 },
    { title: 'Oxidation can change an alcohol into an acid', kind: 'oxidation', body: 'Oxidation can mean gaining oxygen or losing hydrogen; reduction can mean losing oxygen or gaining hydrogen. An oxidant supplies oxygen or helps oxidize another substance, and is reduced in the process. Ethanol can be oxidized to ethanoic acid.', how: 'Increase the virtual reaction-progress control. The model tracks ethanol changing into ethanoic acid and a purple oxidant being used up; it is an illustration, not a practical procedure.', why: 'Oxidation links important functional-group families and helps us describe chemical changes clearly.', example: 'CH₃CH₂OH + 2[O] → CH₃COOH + H₂O.', formula: 'Oxidation: gain O / lose H · Reduction: lose O / gain H', question: 'What is the product when ethanol is oxidized completely in this model?', choices: ['Ethanoic acid', 'Ethene', 'Sodium chloride'], correct: 0 },
    { title: 'Addition changes an unsaturated compound', kind: 'addition', body: 'An addition reaction happens when atoms add across a carbon-carbon double or triple bond. The multiple bond becomes a single bond and the new atoms attach to the carbon atoms.', how: 'Choose bromine addition as a multiple-bond test or hydrogenation. Bromine colour fades as it reacts; hydrogenation needs a catalyst such as nickel. Hydrogenation is also used to make more saturated fats from vegetable oils.', why: 'Addition reactions are used to identify unsaturation and to make saturated products from unsaturated materials.', example: 'Ethene + bromine → 1,2-dibromoethane; hydrogenation of vegetable oils is used in making vanaspati.', formula: 'C=C + X₂ → X–C–C–X', question: 'Which type of hydrocarbon commonly undergoes addition?', choices: ['Unsaturated', 'Saturated alkane only', 'Ionic salt'], correct: 0 },
    { title: 'A catalyst changes reaction speed', kind: 'catalysis', body: 'A catalyst changes the rate of a reaction without being used up overall. It provides a different reaction pathway that needs less energy to get started.', how: 'Compare the virtual hydrogenation model with and without a catalyst. The product is the same; the catalyst makes the process faster under suitable conditions.', why: 'Catalysts help many industrial reactions work efficiently, including hydrogenation and esterification.', example: 'Nickel can catalyze the addition of hydrogen to an unsaturated compound.', formula: 'Catalyst → changes reaction rate · not consumed overall', question: 'What does a catalyst do?', choices: ['Changes reaction rate without being used up overall', 'Becomes the main product', 'Stops every reaction permanently'], correct: 0 },
    { title: 'Substitution replaces one atom with another', kind: 'substitution', body: 'In a substitution reaction, one atom or group in a molecule is replaced by another. In sunlight, an alkane such as methane can react with chlorine, replacing hydrogen atoms one at a time.', how: 'Advance the virtual chlorination stage to see one more hydrogen replaced by chlorine. Each step also produces hydrogen chloride.', why: 'This reaction shows that saturated hydrocarbons can react under suitable conditions even though they are generally less reactive than alkenes.', example: 'CH₄ + Cl₂ → CH₃Cl + HCl in sunlight.', formula: 'R–H + Cl₂ → R–Cl + HCl (light)', question: 'What happens in a substitution reaction?', choices: ['An atom or group is replaced', 'Atoms are only added to a double bond', 'A molecule becomes a metal'], correct: 0 },
    { title: 'Ethanol is a useful alcohol with real hazards', kind: 'ethanol', body: 'Ethanol is a colorless, water-miscible liquid used as a solvent and fuel. It can react with sodium, be dehydrated to ethene, or burn. Methanol is poisonous; alcohol must never be tasted or used in a home experiment.', how: 'Explore a paper model of ethanol’s reactions. Gasohol is petrol blended with ethanol; it is a fuel mixture, not a new pure compound.', why: 'Understanding both uses and hazards helps us make informed choices about household and industrial chemicals.', example: 'Heating ethanol under suitable industrial conditions can remove water to form ethene.', formula: 'Ethanol: CH₃CH₂OH', question: 'Which alcohol is poisonous and can cause blindness or death?', choices: ['Methanol', 'Ethanol in any amount is safe', 'Glycerol only'], correct: 0 },
    { title: 'Ethanoic acid behaves as an acid', kind: 'ethanoic-acid', body: 'Ethanoic acid, also called acetic acid, is the acid in vinegar. Vinegar is a dilute solution, commonly about 5–8%. Ethanoic acid turns blue litmus red and reacts with bases and carbonates. It is a weak acid; hydrochloric acid is stronger at the same concentration.', how: 'Choose neutralization with sodium hydroxide or a reaction with carbonate/bicarbonate. Carbon dioxide is released in the latter reactions. pH paper can compare acidity better than blue litmus alone.', why: 'These reactions help identify acids and explain vinegar’s uses in food preparation and preservation.', example: 'Ethanoic acid + sodium bicarbonate → sodium ethanoate + water + carbon dioxide.', formula: 'Acid + carbonate → salt + water + CO₂', question: 'What gas forms when ethanoic acid reacts with a carbonate?', choices: ['Carbon dioxide', 'Hydrogen', 'Nitrogen'], correct: 0 },
    { title: 'Esterification makes fragrant esters', kind: 'esterification', body: 'A carboxylic acid reacts with an alcohol to form an ester and water. An acid catalyst helps the reaction; many esters have pleasant fruity smells and are used in flavorings and fragrances.', how: 'Select the alcohol to see the ester name and balanced reaction. This is a reversible reaction model, not an instruction to handle concentrated acid or heat chemicals.', why: 'Esterification connects alcohols and acids to useful flavor and fragrance compounds.', example: 'Ethanoic acid + ethanol ⇌ ethyl ethanoate + water.', formula: 'Carboxylic acid + alcohol ⇌ ester + water', question: 'Which two families react to form an ester?', choices: ['Alcohol and carboxylic acid', 'Alkane and salt', 'Metal and water'], correct: 0 },
    { title: 'Saponification makes soap from fats', kind: 'saponification', body: 'Fats are esters. When a fat reacts with sodium hydroxide, soap (sodium salts of fatty acids) and glycerol form. This alkaline breakdown is called saponification.', how: 'Advance the virtual progress control to follow the conversion of a fat molecule into soap molecules and glycerol. The model shows the reaction idea, not a practical recipe.', why: 'Saponification links ester chemistry to an everyday cleaning product.', example: 'Fat + sodium hydroxide → glycerol + soap.', formula: 'Fat + 3NaOH → glycerol + 3RCOONa (soap)', question: 'Which products form when fats undergo saponification?', choices: ['Soap and glycerol', 'Ethanol and oxygen', 'Carbon dioxide and water only'], correct: 0 },
    { title: 'Soap molecules help oil mix with water', kind: 'soap', body: 'A soap molecule has a water-attracting head and an oil-attracting tail. Tails point into oily dirt while heads remain in water; many molecules surround the oil in a micelle so it can be rinsed away.', how: 'Adjust the amount of soap in the virtual wash. Too little soap leaves oil uncovered; enough soap surrounds droplets. Detergents are synthetic cleaning molecules and many work better than soap in hard water.', why: 'The two-ended structure explains why soap cleans greasy surfaces better than water alone.', example: 'In a micelle, soap tails point toward grease and charged heads face the surrounding water.', formula: 'Hydrophilic head → water · hydrophobic tail → oil', question: 'Which part of a soap molecule points toward grease?', choices: ['Oil-attracting tail', 'Water-attracting head', 'Carbon dioxide'], correct: 0 },
    { title: 'Natural polymers build living materials', kind: 'natural-polymers', body: 'A polymer is a large molecule made from repeating smaller units called monomers. Natural polymers include starch, cellulose, proteins, nucleic acids and rubber.', how: 'Choose a natural polymer to see its building block and where it occurs. Different monomers and arrangements give polymers different jobs.', why: 'Natural polymers store food energy, build plant structures, form body tissues and carry hereditary information.', example: 'Proteins are built from amino acids; DNA and RNA are built from nucleotides.', formula: 'Many monomers joined in a repeating pattern → polymer', question: 'What are the building blocks of proteins?', choices: ['Amino acids', 'Ethene molecules', 'Sodium ions'], correct: 0 },
    { title: 'Synthetic polymers are designed for particular uses', kind: 'synthetic-polymers', body: 'Many man-made polymers are produced by joining monomers. Polyethylene, PVC, Teflon, polypropylene and polystyrene form from alkene-like monomers; PET is made from two different monomers.', how: 'Select a material to compare its monomer, repeating unit and everyday use. A polymer made from one kind of monomer is a homopolymer; one made from different monomers is a copolymer.', why: 'Knowing the monomer and structure helps explain why materials differ in flexibility, strength and heat resistance.', example: 'Ethene molecules join to make polyethylene with repeating –CH₂–CH₂– units.', formula: 'Monomer → polymerization → repeating polymer chain', question: 'What is a polymer made from two or more kinds of monomer called?', choices: ['Copolymer', 'Isomer', 'Hydrocarbon'], correct: 0 },
  ]
  const currentPage = pages[page]
  const metrics = getCarbonMetrics(carbonDefaults)
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${currentPage.title}. ${currentPage.body} How it works: ${currentPage.how} Example: ${currentPage.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.84
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = choiceIndex => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === currentPage.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-carbon', JSON.stringify(next))
    }
  }
  const movePage = next => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book carbon-book">
      <div className="visual-top"><span>CHAPTER 09 · CARBON COMPOUNDS LAB {page + 1} · {currentPage.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{currentPage.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><CarbonDiagram kind={currentPage.kind} values={carbonDefaults} metrics={metrics} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Let us investigate!</span>
          <p>{currentPage.body}</p>
          <div className="picture-why"><b>How it works</b><p>{currentPage.how}</p></div>
          <div className="picture-example"><b>Worked example</b><p>{currentPage.example}</p></div>
          <div className="picture-formula"><b>Key relationship</b><code>{currentPage.formula}</code></div>
          <div className="picture-why"><b>Why it matters</b><p>{currentPage.why}</p></div>
        </aside>
      </div>
      <AdvancedCarbonSimulation key={currentPage.kind} kind={currentPage.kind} />
      <section className="mini-check">
        <div className="mini-mascot">🧪</div>
        <div className="mini-question">
          <span>QUICK CHECK · MODEL {page + 1}</span><b>{currentPage.question}</b>
          <div className="mini-options">{currentPage.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === currentPage.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === currentPage.correct ? 'mini-right' : 'mini-wrong'}>{answer === currentPage.correct ? 'Correct! You earned a star.' : `Review the model: ${currentPage.choices[currentPage.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous model</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open model ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next model →</button>
      </div>
    </div>
  )
}

function AdvancedCarbonSimulation({ kind }) {
  const [values, setValues] = useState(carbonDefaults)
  const set = (key, value) => setValues(old => ({ ...old, [key]: Number(value) }))
  const reset = () => setValues(carbonDefaults)
  const metrics = getCarbonMetrics(values)
  const titles = {
    classification: 'Organic or inorganic carbon sorter',
    bonding: 'Covalent bond and shared-pair builder',
    properties: 'Molecular-versus-ionic property model',
    versatility: 'Carbon-chain and skeleton designer',
    hydrocarbons: 'Alkane, alkene and alkyne formula lab',
    skeletons: 'Straight, branched and ring skeletons',
    homologous: 'Homologous-series formula explorer',
    isomers: 'Structural-isomer comparison',
    nomenclature: 'Structure-to-IUPAC naming workbench',
    'functional-groups': 'Functional-group identifier',
    combustion: 'Combustion and oxygen-supply model',
    oxidation: 'Ethanol oxidation progress model',
    addition: 'Addition and unsaturation test',
    catalysis: 'Catalyst and reaction-rate model',
    substitution: 'Stepwise alkane substitution model',
    ethanol: 'Ethanol reaction and use explorer',
    'ethanoic-acid': 'Ethanoic-acid reaction model',
    esterification: 'Esterification equation builder',
    saponification: 'Fat-to-soap saponification model',
    soap: 'Soap micelle and grease-removal model',
    'natural-polymers': 'Natural polymer and monomer explorer',
    'synthetic-polymers': 'Synthetic polymer design lab',
  }
  const range = (label, key, min, max, step = 1, display = value => String(value)) => (
    <label key={key}><span><b>{label}</b><em>{display(values[key])}</em></span><input type="range" min={min} max={max} step={step} value={values[key]} onChange={event => set(key, event.target.value)} /></label>
  )

  return (
    <section className="concept-simulation carbon-simulation">
      <div className="simulation-head"><div><span>ADVANCED INTERACTIVE ORGANIC CHEMISTRY LAB</span><h3>{titles[kind]}</h3></div><span className="simulation-badge">CHAPTER 9</span></div>
      <div className="simulation-stage"><CarbonDiagram kind={kind} values={values} metrics={metrics} /></div>
      <div className="simulation-controls">
        {kind === 'classification' && <>
          {range('Carbon example', 'sample', 0, 5, 1, v => `${carbonExamples[v].name} · ${carbonExamples[v].type}`)}
          <p>{metrics.sample.formula} · {metrics.sample.structure}. Carbon in a formula does not automatically make a compound organic: carbon oxides, carbonate/bicarbonate salts and carbides are common textbook exceptions.</p>
        </>}
        {kind === 'bonding' && <>
          {range('Molecule', 'bondMolecule', 0, 3, 1, v => ['Methane', 'Ethene', 'Ethyne', 'Carbon dioxide'][v])}
          <p>{metrics.bondMolecule.name} ({metrics.bondMolecule.formula}) contains {metrics.bondMolecule.bonds}. Each covalent bond is a shared electron pair; the simplified model shows {metrics.bondMolecule.pairs} bond pairs.</p>
        </>}
        {kind === 'properties' && <>
          <p>Covalent model: neutral molecules, generally poor electrical conduction, and often lower melting/boiling points than ionic solids. Ionic model: ions attract strongly in a crystal; mobile ions conduct when molten or dissolved.</p>
          {range('Compare particle model', 'bondMolecule', 0, 1, 1, v => v ? 'Ionic solid: fixed ions' : 'Covalent molecules')}
        </>}
        {kind === 'versatility' && <>
          {range('Carbon atoms in skeleton', 'carbonCount', 2, 8, 1, v => `${v} carbon atoms`)}
          {range('Skeleton shape', 'skeleton', 0, 2, 1, v => ['Straight chain', 'Branched chain', 'Ring'][v])}
          <p>Each carbon can form four covalent bonds. Carbon–carbon links make the skeleton; remaining bonds are completed by hydrogen or other atoms. The drawing is a framework model, not a unique compound formula.</p>
        </>}
        {kind === 'hydrocarbons' && <>
          {range('Hydrocarbon family', 'hydrocarbonType', 0, 3, 1, v => metrics.familyNames[v])}
          {values.hydrocarbonType !== 3 && range('Carbon atoms', 'carbonCount', values.hydrocarbonType === 0 ? 1 : 2, 8, 1, v => `${Math.max(values.hydrocarbonType === 0 ? 1 : 2, v)} C atoms`)}
          <p>{metrics.formula} · {metrics.hydrocarbonStructure}. Open-chain patterns: alkane CₙH₂ₙ₊₂, alkene CₙH₂ₙ, alkyne CₙH₂ₙ₋₂. Benzene is aromatic.</p>
          <p>For alkenes and alkynes, the model places the multiple bond at the end of the chain; other positions may form additional structural isomers.</p>
        </>}
        {kind === 'skeletons' && <>
          {range('Carbon atoms', 'carbonCount', 3, 8, 1, v => `${v} atoms`)}
          {range('Framework', 'skeleton', 0, 2, 1, v => ['Straight chain', 'Branched chain', 'Closed ring'][v])}
          <p>Carbon skeleton shown: {values.skeleton === 2 ? 'a closed cyclic framework' : values.skeleton === 1 ? 'a branched carbon framework' : 'a continuous straight carbon chain'}. Every carbon still needs a total of four bonds.</p>
        </>}
        {kind === 'homologous' && <>
          {range('Member in alkane family', 'seriesMember', 1, 8, 1, v => `n = ${v}`)}
          <p>Selected formula: {metrics.seriesFormula}. Previous member differs by CH₂; next member is C{values.seriesMember + 1}H{2 * (values.seriesMember + 1) + 2}. Molecular mass rises by about 14 relative-mass units per step.</p>
        </>}
        {kind === 'isomers' && <>
          {range('Formula set', 'isomerFormula', 0, 1, 1, v => v ? 'Pentane isomers · C₅H₁₂' : 'Butane isomers · C₄H₁₀')}
          <p>Same formula {metrics.isomerInfo.formula}; different structures: {metrics.isomerInfo.names.join(' · ')}. These are examples of structural isomerism.</p>
        </>}
        {kind === 'nomenclature' && <>
          {range('Structure', 'nameCompound', 0, 7, 1, v => metrics.namedCompound.name)}
          <p>{metrics.namedCompound.structure} → <b>{metrics.namedCompound.name}</b></p>
          <p>Naming clue: {metrics.namedCompound.rule}. Count the longest suitable carbon chain first, then identify the functional group or substituent.</p>
        </>}
        {kind === 'functional-groups' && <>
          {range('Functional group', 'functionalGroup', 0, 8, 1, v => `${carbonFunctionalGroups[v].group} · ${carbonFunctionalGroups[v].family}`)}
          <p>{metrics.functionalGroup.group} identifies the {metrics.functionalGroup.family} family. Example: {metrics.functionalGroup.example}. The functional group is the reactive “special feature” of the molecule.</p>
        </>}
        {kind === 'combustion' && <>
          {range('Fuel', 'combustionFuel', 0, 3, 1, v => ['Carbon', 'Methane', 'Propane', 'Ethanol'][v])}
          {range('Oxygen supply', 'oxygenSupply', 0, 1, 1, v => v ? 'Enough oxygen · complete' : 'Limited oxygen · incomplete')}
          <p>{values.oxygenSupply ? metrics.combustion.equation : metrics.combustion.limited}</p>
          <p>Complete combustion gives carbon dioxide and water; incomplete combustion can produce poisonous carbon monoxide and/or soot.</p>
        </>}
        {kind === 'oxidation' && <>
          {range('Reaction progress', 'oxidationProgress', 0, 100, 1, v => `${v}%`)}
          <p>Reaction: CH₃CH₂OH + 2[O] → CH₃COOH + H₂O. Estimated products in the model: {values.oxidationProgress}% ethanoic-acid formation.</p>
          <p>Oxidation can mean gaining oxygen or losing hydrogen; reduction can mean losing oxygen or gaining hydrogen. An oxidant causes oxidation and is reduced.</p>
          <p>{metrics.oxidationComplete ? 'Substrate conversion is complete in this idealized model; extra oxidant would remain purple.' : 'Oxidant is being used up while ethanol is converted. This is an explanatory model, not an experiment.'}</p>
        </>}
        {kind === 'addition' && <>
          {range('Addition model', 'additionType', 0, 1, 1, v => v ? 'Hydrogenation · catalyst' : 'Bromine test')}
          <p>{metrics.additionProduct}</p>
          <p>The double bond opens to make new single bonds. Bromine decolourization indicates a reactive multiple bond. Hydrogenation of vegetable oils is used to make vanaspati.</p>
        </>}
        {kind === 'catalysis' && <>
          {range('Catalyst present', 'catalystOn', 0, 1, 1, v => v ? 'Nickel catalyst · faster model' : 'No catalyst · slower model')}
          <p>Hydrogenation of ethene forms ethane whether or not a catalyst is shown. A nickel catalyst changes the reaction rate; it is not consumed overall.</p>
          <p>This speed comparison is conceptual, not a measured rate prediction. Real reaction rates depend on conditions such as temperature, pressure and surface area.</p>
        </>}
        {kind === 'substitution' && <>
          {range('Chlorination step', 'substitutionStep', 0, 3, 1, v => `${v + 1} of 4 hydrogen replacements`)}
          <p>{metrics.substitutionProduct} (sunlight)</p>
          <p>The stepwise model shows successive substitution, producing chloromethane, dichloromethane, chloroform and carbon tetrachloride. Virtual chemistry only.</p>
        </>}
        {kind === 'ethanol' && <>
          {range('Ethanol model', 'ethanolReaction', 0, 2, 1, v => ['Reaction with sodium', 'Dehydration to ethene', 'Combustion and gasohol'][v])}
          <p>{metrics.ethanolReaction}</p>
          <p>Ethanol is a solvent and fuel, but it is not safe to drink as a science lesson. Methanol is poisonous. This model is for learning only; do not perform reactions.</p>
        </>}
        {kind === 'ethanoic-acid' && <>
          {range('Acid reaction', 'acidReaction', 0, 3, 1, v => ['Neutralization with NaOH', 'Reaction with sodium carbonate', 'Reaction with sodium bicarbonate', 'Reaction with sodium · virtual only'][v])}
          {range('Illustrative vinegar concentration', 'acidConcentration', 1, 100, 1, v => `${v}% ethanoic acid`)}
          <p>{metrics.acidReaction}</p>
          <p>Vinegar is dilute ethanoic acid (commonly 5–8%). Blue litmus turns red. Carbonate/bicarbonate reactions release CO₂, which turns limewater milky. The sodium-metal equation is a virtual model only.</p>
        </>}
        {kind === 'esterification' && <>
          {range('Alcohol reactant', 'esterAlcohol', 0, 1, 1, v => v ? 'Methanol' : 'Ethanol')}
          <p>{metrics.esterAlcohol.equation}</p>
          <p>Product ester: {metrics.esterAlcohol.ester}. The reaction is reversible and uses an acid catalyst in the textbook model; many esters have fruity odors.</p>
        </>}
        {kind === 'saponification' && <>
          {range('Virtual reaction progress', 'saponificationProgress', 0, 100, 1, v => `${v}%`)}
          <p>Fat (a triglyceride) + 3NaOH → glycerol + 3 soap molecules (sodium salts of fatty acids).</p>
          <p>Progress shown: {metrics.saponificationProgress}%. Saponification is alkaline ester hydrolysis; this model is educational only, not a soap-making procedure.</p>
        </>}
        {kind === 'soap' && <>
          {range('Soap molecule supply', 'soapAmount', 0, 100, 1, v => `${v}%`)}
          <p>Illustrative grease covered and lifted: {metrics.soapCleaning}%. Water-attracting heads face outward; oil-attracting tails point into each grease droplet.</p>
          <p>This visual is qualitative, not a measured cleaning-efficiency prediction. Soap lowers surface tension and helps oily dirt disperse in water.</p>
        </>}
        {kind === 'natural-polymers' && <>
          {range('Natural polymer', 'polymerFamily', 0, 4, 1, v => naturalPolymers[v].name)}
          <p>{metrics.naturalPolymer.name}: repeating building unit = {metrics.naturalPolymer.monomer}; found in {metrics.naturalPolymer.found}.</p>
          <p>Natural macromolecules include polysaccharides, proteins, nucleic acids and rubber. Their structures and roles differ.</p>
        </>}
        {kind === 'synthetic-polymers' && <>
          {range('Polymer material', 'polymerType', 0, 5, 1, v => carbonPolymers[v].name)}
          {range('Repeating units shown', 'repeatCount', 2, 12, 1, v => `${v} units`)}
          <p>Monomer: {metrics.polymer.monomer} → repeating unit {metrics.polymer.unit} × {values.repeatCount}. Used for {metrics.polymer.use}; polymer type: {metrics.polymer.family}.</p>
          <p>A homopolymer uses one monomer type; a copolymer uses two or more. This model depicts a short segment of a much longer chain.</p>
        </>}
        <button className="simulation-reset" onClick={reset}>Reset model</button>
      </div>
    </section>
  )
}

function CarbonDiagram({ kind, values, metrics }) {
  const displayedCarbonCount = kind === 'hydrocarbons' ? metrics.carbonCount : values.carbonCount || 4
  const atoms = Array.from({ length: Math.min(displayedCarbonCount, 8) }, (_, index) => index)
  const chainStart = 310 - (atoms.length - 1) * 32
  const nodeX = index => chainStart + index * 64
  return (
    <svg viewBox="0 0 620 220" role="img" aria-label={`Interactive ${kind} carbon-compounds model`}>
      <defs>
        <marker id="carbon-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#418b6b"/></marker>
      </defs>
      {(kind === 'classification') && <>
        <circle cx="185" cy="106" r="52" fill="#e0f3e7" stroke="#52a577" strokeWidth="3"/>
        <circle cx="435" cy="106" r="52" fill="#f3e9d8" stroke="#b48b55" strokeWidth="3"/>
        <text x="185" y="101" textAnchor="middle" className="svg-note">organic</text><text x="185" y="124" textAnchor="middle" className="svg-small">carbon compounds</text>
        <text x="435" y="101" textAnchor="middle" className="svg-note">inorganic</text><text x="435" y="124" textAnchor="middle" className="svg-small">carbon exceptions</text>
        <text x="310" y="36" textAnchor="middle" className="svg-formula">{metrics.sample.formula}</text>
        <path d={metrics.sample.type.startsWith('inorganic') ? 'M236 106H370' : 'M370 106H236'} stroke="#418b6b" strokeWidth="4" markerEnd="url(#carbon-arrow)"/>
        <text x="310" y="192" textAnchor="middle" className="svg-small">{metrics.sample.name} is {metrics.sample.type}</text>
      </>}
      {kind === 'bonding' && <>
        {values.bondMolecule === 0 && <>
          <circle cx="310" cy="108" r="27" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/><text x="310" y="115" textAnchor="middle" className="svg-formula">C</text>
          {[[310,49],[369,108],[310,167],[251,108]].map(([x,y],i)=><g key={i}><path d={`M${x} ${y}L${310+(x-310)*0.43} ${108+(y-108)*0.43}`} stroke="#418b6b" strokeWidth="4"/><circle cx={x} cy={y} r="18" fill="#e5edf5" stroke="#8195a9" strokeWidth="2"/><text x={x} y={y+5} textAnchor="middle" className="svg-small">H</text></g>)}
          <text x="310" y="203" textAnchor="middle" className="svg-small">four single C–H bonds</text>
        </>}
        {values.bondMolecule === 1 && <>
          <circle cx="260" cy="100" r="25" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/><circle cx="360" cy="100" r="25" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/>
          <text x="260" y="107" textAnchor="middle" className="svg-formula">C</text><text x="360" y="107" textAnchor="middle" className="svg-formula">C</text>
          <path d="M285 94H335M285 106H335" stroke="#418b6b" strokeWidth="3"/>
          {[0,1,2,3].map(i=><g key={i}><path d={i<2?`M${260+(i?12:-12)} 78L${260+(i?24:-24)} 51`:`M${360+(i===2?-12:12)} 78L${360+(i===2?-24:24)} 51`} stroke="#8195a9" strokeWidth="2"/><text x={i<2?260+(i?24:-24):360+(i===2?-24:24)} y="45" textAnchor="middle" className="svg-small">H</text></g>)}
          <text x="310" y="174" textAnchor="middle" className="svg-note">C=C double bond · ethene</text>
        </>}
        {values.bondMolecule === 2 && <>
          <circle cx="260" cy="103" r="25" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/><circle cx="360" cy="103" r="25" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/>
          <text x="260" y="110" textAnchor="middle" className="svg-formula">C</text><text x="360" y="110" textAnchor="middle" className="svg-formula">C</text>
          <path d="M285 93H335M285 103H335M285 113H335" stroke="#418b6b" strokeWidth="2"/>
          <text x="190" y="108" textAnchor="middle" className="svg-note">H</text><text x="430" y="108" textAnchor="middle" className="svg-note">H</text>
          <text x="310" y="174" textAnchor="middle" className="svg-note">C≡C triple bond · ethyne</text>
        </>}
        {values.bondMolecule === 3 && <>
          <text x="175" y="108" textAnchor="middle" className="svg-formula">O</text><text x="310" y="108" textAnchor="middle" className="svg-formula">C</text><text x="445" y="108" textAnchor="middle" className="svg-formula">O</text>
          <path d="M200 94H282M200 106H282M338 94H420M338 106H420" stroke="#418b6b" strokeWidth="3"/>
          <text x="310" y="174" textAnchor="middle" className="svg-note">O=C=O · two double bonds</text>
        </>}
        <text x="310" y="30" textAnchor="middle" className="svg-note">{metrics.bondMolecule.formula} · shared electron pairs</text>
      </>}
      {kind === 'properties' && <>
        <rect x="83" y="64" width="207" height="112" rx="16" fill="#e7f2e9" stroke="#73a884" strokeWidth="3"/>
        <rect x="330" y="64" width="207" height="112" rx="16" fill="#edf0f7" stroke="#8794ad" strokeWidth="3"/>
        {[0,1,2,3].map(i=><circle key={i} cx={127+i%2*76} cy={99+Math.floor(i/2)*45} r="12" fill="#63a77b"/> )}
        {[0,1,2,3,4,5].map(i=><circle key={`ion-${i}`} cx={365+i%3*54} cy={96+Math.floor(i/3)*45} r="12" fill={i%2?'#8b84ba':'#d18b53'}/> )}
        <text x="186" y="48" textAnchor="middle" className="svg-note">neutral molecules</text><text x="434" y="48" textAnchor="middle" className="svg-note">positive &amp; negative ions</text>
        <text x="310" y="207" textAnchor="middle" className="svg-small">different particle bonding → different bulk properties</text>
      </>}
      {(kind === 'versatility' || kind === 'skeletons') && <>
        {values.skeleton === 2
          ? <><ellipse cx="310" cy="109" rx="145" ry="62" fill="none" stroke="#769b82" strokeWidth="6"/>{atoms.slice(0, Math.min(atoms.length,6)).map((atom,i)=><g key={atom}><circle cx={310+132*Math.cos(i*2*Math.PI/Math.min(atoms.length,6))} cy={109+52*Math.sin(i*2*Math.PI/Math.min(atoms.length,6))} r="19" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/><text x={310+132*Math.cos(i*2*Math.PI/Math.min(atoms.length,6))} y={115+52*Math.sin(i*2*Math.PI/Math.min(atoms.length,6))} textAnchor="middle" className="svg-formula">C</text></g>)}</>
          : <>{atoms.slice(0,6).map((atom,i)=><g key={atom}>{i>0&&<path d={`M${nodeX(i-1)} 108H${nodeX(i)}`} stroke="#67917c" strokeWidth="6"/>}<circle cx={nodeX(i)} cy="108" r="20" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/><text x={nodeX(i)} y="114" textAnchor="middle" className="svg-formula">C</text></g>)}{values.skeleton===1&&<><path d={`M${nodeX(1)} 108L${nodeX(1)-24} 58`} stroke="#67917c" strokeWidth="6"/><circle cx={nodeX(1)-24} cy="58" r="18" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/><text x={nodeX(1)-24} y="64" textAnchor="middle" className="svg-formula">C</text></>}</>}
        <text x="310" y="31" textAnchor="middle" className="svg-note">{values.skeleton===2?'closed ring':values.skeleton===1?'branched chain':'straight carbon chain'} · tetravalent carbon</text>
        <text x="310" y="195" textAnchor="middle" className="svg-small">Hydrogen and other atoms complete the remaining bonds</text>
      </>}
      {kind === 'hydrocarbons' && <>
        {values.hydrocarbonType === 3
          ? <><polygon points="310,52 362,82 362,142 310,172 258,142 258,82" fill="#e5f1e7" stroke="#67917c" strokeWidth="4"/>{[0,1,2,3,4,5].map(i=><circle key={i} cx={310+52*Math.cos(i*Math.PI/3)} cy={112+60*Math.sin(i*Math.PI/3)} r="15" fill="#d9eee1" stroke="#67917c" strokeWidth="2"/>)}<path d="M278 72L340 72M355 98L355 132M340 151L280 151" stroke="#418b6b" strokeWidth="4"/></>
          : <>{atoms.slice(0,6).map((atom,i)=><g key={atom}>{i>0&&<path d={`M${nodeX(i-1)} 110H${nodeX(i)}`} stroke="#67917c" strokeWidth={values.hydrocarbonType===0?5:3}/>}<circle cx={nodeX(i)} cy="110" r="19" fill="#d9eee1" stroke="#67917c" strokeWidth="3"/><text x={nodeX(i)} y="116" textAnchor="middle" className="svg-formula">C</text></g>)}{values.hydrocarbonType>0&&<path d={`M${nodeX(0)} 99H${nodeX(1)}`} stroke="#418b6b" strokeWidth={values.hydrocarbonType===1?4:7}/>}</>}
        <text x="310" y="44" textAnchor="middle" className="svg-formula">{metrics.formula} · {metrics.familyNames[values.hydrocarbonType]}</text>
        <text x="310" y="185" textAnchor="middle" className="svg-note">{metrics.hydrocarbonStructure}</text>
      </>}
      {kind === 'homologous' && <>
        {[0,1,2,3].map(i=><g key={i}><rect x={63+i*125} y="78" width="103" height="65" rx="12" fill={i===values.seriesMember%4?'#d9eee1':'#edf2f6'} stroke="#78a184" strokeWidth="2"/><text x={114+i*125} y="103" textAnchor="middle" className="svg-note">{['CH₄','C₂H₆','C₃H₈','C₄H₁₀'][i]}</text><text x={114+i*125} y="126" textAnchor="middle" className="svg-small">{['methane','ethane','propane','butane'][i]}</text></g>)}
        <path d="M144 158H468" stroke="#418b6b" strokeWidth="3" markerEnd="url(#carbon-arrow)"/>
        <text x="310" y="194" textAnchor="middle" className="svg-note">each step adds CH₂</text>
      </>}
      {kind === 'isomers' && <>
        <text x="310" y="39" textAnchor="middle" className="svg-formula">Both structures: {metrics.isomerInfo.formula}</text>
        {metrics.isomerInfo.structures.map((structure,index)=><g key={structure}><text x="75" y={91+index*42} className="svg-small">{metrics.isomerInfo.names[index]}</text><text x="545" y={91+index*42} textAnchor="end" className="svg-note">{structure}</text></g>)}
        <text x="310" y="197" textAnchor="middle" className="svg-small">same atom count · different carbon framework</text>
      </>}
      {kind === 'nomenclature' && <>
        <rect x="92" y="73" width="436" height="88" rx="15" fill="#eef5ef" stroke="#81a48c" strokeWidth="3"/>
        <text x="310" y="108" textAnchor="middle" className="svg-formula">{metrics.namedCompound.structure}</text>
        <path d="M190 127H430" stroke="#418b6b" strokeWidth="3" markerEnd="url(#carbon-arrow)"/>
        <text x="310" y="153" textAnchor="middle" className="svg-note">{metrics.namedCompound.name}</text>
        <text x="310" y="199" textAnchor="middle" className="svg-small">count chain → find group → apply naming ending</text>
      </>}
      {kind === 'functional-groups' && <>
        <text x="213" y="116" textAnchor="middle" className="svg-formula">carbon chain</text>
        <path d="M289 108H356" stroke="#418b6b" strokeWidth="4" markerEnd="url(#carbon-arrow)"/>
        <rect x="374" y="73" width="145" height="70" rx="15" fill="#e2f1e6" stroke="#72a580" strokeWidth="3"/>
        <text x="446" y="103" textAnchor="middle" className="svg-formula">{metrics.functionalGroup.group}</text>
        <text x="446" y="126" textAnchor="middle" className="svg-small">{metrics.functionalGroup.family}</text>
        <text x="310" y="193" textAnchor="middle" className="svg-note">{metrics.functionalGroup.example}</text>
      </>}
      {kind === 'combustion' && <>
        <circle cx="178" cy="108" r="47" fill="#f6e5c4" stroke="#cb9854" strokeWidth="3"/><text x="178" y="115" textAnchor="middle" className="svg-formula">{metrics.combustion.fuel}</text>
        <path d="M232 108H370" stroke="#418b6b" strokeWidth="4" markerEnd="url(#carbon-arrow)"/>
        <circle cx="431" cy="108" r="47" fill={values.oxygenSupply?'#e1f1e5':'#f1e2d9'} stroke="#8a9e85" strokeWidth="3"/>
        <text x="431" y="101" textAnchor="middle" className="svg-note">{values.oxygenSupply?'CO₂':'CO + soot'}</text><text x="431" y="124" textAnchor="middle" className="svg-small">products</text>
        <text x="310" y="189" textAnchor="middle" className="svg-note">{values.oxygenSupply?'blue / clean model':'incomplete combustion model'}</text>
      </>}
      {kind === 'oxidation' && <>
        <rect x="95" y="78" width="175" height="74" rx="15" fill="#e6f1e7" stroke="#71a080" strokeWidth="3"/><text x="182" y="122" textAnchor="middle" className="svg-formula">ethanol</text>
        <path d="M275 115H344" stroke="#418b6b" strokeWidth="4" markerEnd="url(#carbon-arrow)"/>
        <rect x="353" y="78" width="175" height="74" rx="15" fill="#f2e7d8" stroke="#b58a57" strokeWidth="3"/><text x="440" y="122" textAnchor="middle" className="svg-formula">ethanoic acid</text>
        <rect x="105" y="177" width="410" height="13" rx="6" fill="#eee" /><rect x="105" y="177" width={4.1*values.oxidationProgress} height="13" rx="6" fill={values.oxidationProgress>=100?'#9a70ad':'#8b6baa'}/>
        <text x="310" y="48" textAnchor="middle" className="svg-note">oxidation progress · {values.oxidationProgress}%</text>
      </>}
      {kind === 'addition' && <>
        <text x="163" y="108" textAnchor="middle" className="svg-formula">CH₂=CH₂</text><path d="M235 108H382" stroke="#418b6b" strokeWidth="4" markerEnd="url(#carbon-arrow)"/>
        <text x="456" y="108" textAnchor="middle" className="svg-formula">{values.additionType?'CH₃–CH₃':'CH₂Br–CH₂Br'}</text>
        <circle cx="310" cy="69" r="17" fill={values.additionType?'#e8eef5':'#df89a3'} stroke="#aa7481" strokeWidth="2"/><text x="310" y="74" textAnchor="middle" className="svg-small">{values.additionType?'H₂':'Br₂'}</text>
        <text x="310" y="179" textAnchor="middle" className="svg-note">{values.additionType?'hydrogenation uses catalyst':'bromine colour disappears'}</text>
      </>}
      {kind === 'catalysis' && <>
        <path d="M92 166V64M92 166H528" stroke="#718496" strokeWidth="3"/>
        <path d="M112 154C180 154 196 70 304 70S426 154 508 154" fill="none" stroke="#bd8060" strokeWidth="5"/>
        <path d="M112 154C180 154 196 112 304 112S426 154 508 154" fill="none" stroke="#68a17b" strokeWidth="5"/>
        <text x="310" y="47" textAnchor="middle" className="svg-note">illustrative energy pathway</text>
        <text x="205" y="79" textAnchor="middle" className="svg-small">no catalyst · higher barrier</text>
        <text x="417" y="121" textAnchor="middle" className="svg-small">nickel · lower barrier</text>
        <text x="310" y="197" textAnchor="middle" className="svg-note">{values.catalystOn?'catalyst changes rate, not the overall product':'same product · slower reaction model'}</text>
      </>}
      {kind === 'substitution' && <>
        <circle cx="310" cy="106" r="49" fill="#e3efe5" stroke="#67917c" strokeWidth="3"/><text x="310" y="113" textAnchor="middle" className="svg-formula">{['CH₄','CH₃Cl','CH₂Cl₂','CHCl₃','CCl₄'][values.substitutionStep+1]}</text>
        {[0,1,2,3].map(i=><g key={i}><circle cx={116+i*128} cy="106" r="19" fill={i<values.substitutionStep+1?'#e3d4c2':'#e7edf1'} stroke="#9e8c78" strokeWidth="2"/><text x={116+i*128} y="111" textAnchor="middle" className="svg-small">{i<values.substitutionStep+1?'Cl':'H'}</text></g>)}
        <text x="310" y="187" textAnchor="middle" className="svg-note">one H is replaced at each step</text>
      </>}
      {kind === 'ethanol' && <>
        <circle cx="310" cy="104" r="57" fill="#e2f0e5" stroke="#74a17e" strokeWidth="3"/><text x="310" y="111" textAnchor="middle" className="svg-formula">CH₃CH₂OH</text>
        <path d="M208 162H412" stroke="#418b6b" strokeWidth="3" markerEnd="url(#carbon-arrow)"/>
        <text x="310" y="195" textAnchor="middle" className="svg-note">{['sodium ethoxide + hydrogen','ethene + water','fuel + energy'][values.ethanolReaction]}</text>
      </>}
      {kind === 'ethanoic-acid' && <>
        <rect x="95" y="78" width="180" height="70" rx="15" fill="#f4ead8" stroke="#b58b58" strokeWidth="3"/><text x="185" y="121" textAnchor="middle" className="svg-formula">CH₃COOH</text>
        <path d="M281 112H353" stroke="#418b6b" strokeWidth="4" markerEnd="url(#carbon-arrow)"/>
        <circle cx="424" cy="112" r="39" fill="#e6f1e7" stroke="#76a17f" strokeWidth="3"/><text x="424" y="117" textAnchor="middle" className="svg-note">{values.acidReaction===0?'salt + water':values.acidReaction===3?'H₂ bubbles':'CO₂ bubbles'}</text>
        <text x="310" y="190" textAnchor="middle" className="svg-small">vinegar is dilute ethanoic acid</text>
      </>}
      {kind === 'esterification' && <>
        <rect x="61" y="80" width="195" height="64" rx="14" fill="#f3e7d7" stroke="#b58b58" strokeWidth="3"/><text x="158" y="119" textAnchor="middle" className="svg-note">ethanoic acid</text>
        <text x="310" y="119" textAnchor="middle" className="svg-formula">+</text>
        <rect x="364" y="80" width="195" height="64" rx="14" fill="#e5f0e6" stroke="#76a17f" strokeWidth="3"/><text x="461" y="119" textAnchor="middle" className="svg-note">{metrics.esterAlcohol.name}</text>
        <path d="M154 163H468" stroke="#418b6b" strokeWidth="3" markerEnd="url(#carbon-arrow)"/>
        <text x="310" y="198" textAnchor="middle" className="svg-note">{metrics.esterAlcohol.ester} + water</text>
      </>}
      {kind === 'saponification' && <>
        <rect x="72" y="76" width="160" height="70" rx="14" fill="#f3e7d7" stroke="#b58b58" strokeWidth="3"/><text x="152" y="117" textAnchor="middle" className="svg-note">fat (ester)</text>
        <path d="M239 111H366" stroke="#418b6b" strokeWidth="4" markerEnd="url(#carbon-arrow)"/>
        <rect x="375" y="70" width="173" height="80" rx="14" fill="#e5f0e6" stroke="#76a17f" strokeWidth="3"/><text x="461" y="103" textAnchor="middle" className="svg-note">glycerol + soap</text><text x="461" y="128" textAnchor="middle" className="svg-small">fatty-acid salts</text>
        <rect x="106" y="176" width="408" height="12" rx="6" fill="#eee"/><rect x="106" y="176" width={4.08*values.saponificationProgress} height="12" rx="6" fill="#78a580"/>
        <text x="310" y="42" textAnchor="middle" className="svg-note">alkaline ester hydrolysis · {values.saponificationProgress}%</text>
      </>}
      {kind === 'soap' && <>
        <circle cx="310" cy="111" r="57" fill="#f1dfcb" stroke="#c19865" strokeWidth="3"/>
        {Array.from({length:12},(_,i)=><g key={i}><path d={`M${310+66*Math.cos(i*Math.PI/6)} ${111+66*Math.sin(i*Math.PI/6)}L${310+92*Math.cos(i*Math.PI/6)} ${111+92*Math.sin(i*Math.PI/6)}`} stroke="#678ba3" strokeWidth="4"/><circle cx={310+98*Math.cos(i*Math.PI/6)} cy={111+98*Math.sin(i*Math.PI/6)} r="8" fill="#8fc2db"/></g>)}
        <text x="310" y="107" textAnchor="middle" className="svg-note">grease</text><text x="310" y="128" textAnchor="middle" className="svg-small">micelle</text>
        <text x="310" y="28" textAnchor="middle" className="svg-note">soap tails in oil · heads in water</text>
      </>}
      {kind === 'natural-polymers' && <>
        <text x="310" y="44" textAnchor="middle" className="svg-note">{metrics.naturalPolymer.name} · monomer: {metrics.naturalPolymer.monomer}</text>
        {[0,1,2,3,4,5,6].map(i=><g key={i}>{i>0&&<path d={`M${105+i*59} 108H${145+i*59}`} stroke="#67917c" strokeWidth="5"/>}<circle cx={111+i*59} cy="108" r="20" fill={i%2?'#e6f1e7':'#d8e9dc'} stroke="#67917c" strokeWidth="3"/><text x={111+i*59} y="114" textAnchor="middle" className="svg-small">unit</text></g>)}
        <text x="310" y="184" textAnchor="middle" className="svg-note">repeating units form a long natural molecule</text>
      </>}
      {kind === 'synthetic-polymers' && <>
        <text x="310" y="40" textAnchor="middle" className="svg-note">{metrics.polymer.name} · {metrics.polymer.family}</text>
        {Array.from({length:Math.min(values.repeatCount,8)},(_,i)=><g key={i}>{i>0&&<path d={`M${69+(i-1)*62+54} 107H${69+i*62}`} stroke="#67917c" strokeWidth="5"/>}<rect x={69+i*62} y="77" width="54" height="61" rx="8" fill={i%2?'#e4f0e6':'#d8e8dc'} stroke="#67917c" strokeWidth="2"/><text x={96+i*62} y="113" textAnchor="middle" className="svg-small">unit</text></g>)}
        <text x="310" y="184" textAnchor="middle" className="svg-note">{metrics.polymer.unit} repeated · {metrics.polymer.use}</text>
      </>}
    </svg>
  )
}

function ElectricVisualPages() {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-electric')) || {} } catch { return {} }
  })
  const [answer, setAnswer] = useState(null)
  const pages = [
    { title: 'Build a circuit and measure it', kind: 'circuit', body: 'A cell gives energy to charges. Current is the rate of charge flow, while potential difference tells us how much energy each coulomb transfers.', how: 'Use Ohm’s law V = IR. Current is I = V/R, charge moved is Q = It, and electrical energy transferred is E = VIt.', why: 'These measurements let us predict how a circuit and its components will behave.', example: 'A 6 V cell across 3 Ω gives I = 6 ÷ 3 = 2 A. In 10 s, 20 C flows.', formula: 'V = IR · I = Q/t · E = VIt', question: 'For a fixed voltage, what happens to current when resistance increases?', choices: ['It decreases', 'It increases', 'It stays exactly the same'], correct: 0 },
    { title: 'Power, energy and electricity units', kind: 'power', body: 'Electric power tells us how quickly an appliance transfers energy. A kilowatt-hour (kWh), not a kilowatt, is a unit of energy used on electricity bills.', how: 'Calculate power with P = VI. For a bill, convert watts to kilowatts, then multiply kW × hours to find kWh.', why: 'It helps compare appliance use and estimate electricity cost.', example: 'A 1100 W iron used 2 h daily for 30 days uses 1.1 × 2 × 30 = 66 kWh. At ₹5/unit, that costs ₹330.', formula: 'P = VI · Energy (kWh) = Power (kW) × time (h)', question: 'What does one “unit” on an electricity bill usually mean?', choices: ['1 kWh of energy', '1 kW of power', '1 volt'], correct: 0 },
    { title: 'Joule heating: current becomes heat', kind: 'heating', body: 'When current flows through resistance, electrical energy changes into heat. The amount depends on current, resistance and time.', how: 'Use H = I²Rt. At fixed current and time, greater resistance produces more heat; doubling current makes four times as much heat.', why: 'This effect is useful in heaters and irons, but excess heat in wires can be dangerous.', example: 'With I = 3 A, R = 11 Ω and t = 10 s: H = 3² × 11 × 10 = 990 J.', formula: 'H = I²Rt = VIt = V²t/R', question: 'If current doubles while R and t stay fixed, Joule heat becomes…', choices: ['Twice as large', 'Four times as large', 'Half as large'], correct: 1 },
    { title: 'Short circuits, overloads and fuses', kind: 'safety', body: 'A short circuit or an overloaded circuit can make current dangerously large. A fuse melts and opens the circuit when current exceeds its rating; an MCB switches it off.', how: 'This low-voltage model compares the current drawn with a chosen fuse rating. It demonstrates protection only; it is not a household wiring guide.', why: 'A protective device helps reduce overheating and fire risk when a fault occurs.', example: 'At 12 V, a 6 Ω load draws 2 A. A 0.4 Ω simulated short would draw 30 A before a 5 A fuse interrupts it.', formula: 'I = V/R · fuse trips when current exceeds its rating', question: 'What does a fuse do when too much current flows?', choices: ['Opens the circuit', 'Makes the current larger', 'Stores extra charge'], correct: 0 },
    { title: 'Current creates a magnetic field', kind: 'field', body: 'A current-carrying straight wire has circular magnetic field lines around it. The field gets stronger with more current and weaker farther from the wire.', how: 'Use the right-hand thumb rule: point your right thumb along conventional current; curled fingers show magnetic-field direction.', why: 'This link between electricity and magnetism is used in electromagnets, motors and speakers.', example: 'For a long straight wire, B = μ₀I/(2πr). At 2 A and 2 cm, B is about 20 μT.', formula: 'B = μ₀I/(2πr) · field circles the wire', question: 'What shape are the field lines around a long straight wire?', choices: ['Concentric circles', 'Straight radial lines', 'A single line along the wire'], correct: 0 },
    { title: 'A solenoid behaves like a magnet', kind: 'solenoid', body: 'A solenoid is a coil of wire. When current flows, it produces a magnetic field like a bar magnet; an iron core can make an electromagnet stronger.', how: 'In an ideal long air-core solenoid, B ≈ μ₀NI/L. More turns per metre or more current strengthens its field.', why: 'Electromagnets can be switched on and off and adjusted by changing the current.', example: 'A scrapyard crane uses an electromagnet to pick up iron, then releases it when the current is switched off.', formula: 'B ≈ μ₀NI/L · N = turns · L = coil length', question: 'How can we make a solenoid’s field stronger?', choices: ['Increase current or turns per metre', 'Remove all its turns', 'Turn off the current'], correct: 0 },
    { title: 'Motor effect: force on a wire', kind: 'motor-force', body: 'A current-carrying wire in a magnetic field experiences a force. The force is greatest when current and field are at right angles.', how: 'For a straight wire, F = BIL sin θ. Fleming’s left-hand rule links field, current and force directions.', why: 'This force is the key idea behind electric motors.', example: 'At B = 0.5 T, I = 2 A, L = 0.3 m and θ = 90°, F = 0.30 N.', formula: 'F = BIL sin θ', question: 'When is the magnetic force on the wire greatest?', choices: ['When current is perpendicular to the field', 'When current is parallel to the field', 'When current is zero'], correct: 0 },
    { title: 'How a DC motor keeps turning', kind: 'motor', body: 'A motor changes electrical energy into motion. Opposite forces on the two sides of a current-carrying coil make it turn in a magnetic field.', how: 'A split-ring commutator reverses the coil current every half-turn, keeping the turning effect in the same rotational direction.', why: 'The same principle powers fans, pumps, mixers and many machines.', example: 'A fan motor turns electrical energy into the spinning motion of its blades.', formula: 'Coil torque (ideal model): τ = NIAB sin θ', question: 'What does the split-ring commutator do in a simple DC motor?', choices: ['Reverses coil current every half-turn', 'Stops the magnetic field forever', 'Changes the motor into a battery'], correct: 0 },
    { title: 'Induction: changing flux makes voltage', kind: 'induction', body: 'A changing magnetic flux through a coil can induce a voltage and current. Moving a magnet faster or using more turns can increase the induced voltage.', how: 'Faraday’s law says induced emf ε = −NΔΦ/Δt. The minus sign represents the induced effect opposing the change.', why: 'Generators use induction to convert motion into electrical energy.', example: 'Moving a magnet into a coil deflects a galvanometer; holding it still makes the deflection return to zero.', formula: 'ε = −NΔΦ/Δt · Φ = magnetic flux', question: 'What is needed to induce a voltage in a coil?', choices: ['A changing magnetic flux', 'A magnet held still far away', 'A coil with no changing field'], correct: 0 },
    { title: 'AC and DC are different waveforms', kind: 'waveform', body: 'Direct current (DC) flows in one direction. Alternating current (AC) periodically changes size and reverses direction.', how: 'A graph shows current against time. In India, mains AC is about 50 Hz, so one cycle takes 1/50 s = 0.02 s.', why: 'Knowing the waveform helps explain household supply and generator outputs.', example: 'A cell supplies DC. A power station supplies AC that repeatedly reverses direction.', formula: 'f = 1/T · 50 Hz → period T = 0.020 s', question: 'What does AC do that DC does not?', choices: ['It periodically reverses direction', 'It always flows in one direction', 'It has no current'], correct: 0 },
    { title: 'A generator turns motion into electricity', kind: 'generator', body: 'A generator uses mechanical motion to change magnetic flux through a coil and induce voltage. Slip rings produce AC; a split-ring arrangement can give DC at the output.', how: 'As the coil rotates, its flux changes. More turns, stronger magnetic field or faster rotation can increase the induced emf.', why: 'Power stations use generators to convert turbine motion into electrical energy.', example: 'An AC generator’s current reverses each half-turn as the coil sides swap motion through the magnetic field.', formula: 'ε = −NΔΦ/Δt · mechanical energy → electrical energy', question: 'What energy conversion happens in a generator?', choices: ['Mechanical to electrical', 'Electrical to mechanical', 'Heat to chemical'], correct: 0 },
  ]
  const currentPage = pages[page]
  const currentDefaults = getElectricMetrics(electricDefaults)
  const earned = Object.keys(stars).length
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(`${currentPage.title}. ${currentPage.body} How? ${currentPage.how} Example: ${currentPage.example}`)
    speech.lang = 'en-IN'
    speech.rate = 0.84
    window.speechSynthesis.speak(speech)
  }
  const selectAnswer = (choiceIndex) => {
    if (answer !== null) return
    setAnswer(choiceIndex)
    if (choiceIndex === currentPage.correct) {
      const next = { ...stars, [page]: true }
      setStars(next)
      localStorage.setItem('science-stars-electric', JSON.stringify(next))
    }
  }
  const movePage = (next) => {
    setPage(typeof next === 'function' ? next(page) : next)
    setAnswer(null)
  }

  return (
    <div className="visual-book electric-book">
      <div className="visual-top"><span>CHAPTER 04 · ADVANCED MODEL {page + 1} · {currentPage.title}</span><div>{page + 1} / {pages.length}</div></div>
      <h1>{currentPage.title}</h1>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 Listen</button>
        <span className="star-count">⭐ {earned} stars</span>
      </div>
      <div className="visual-slide">
        <div className="visual-art"><ElectricDiagram kind={currentPage.kind} values={electricDefaults} metrics={currentDefaults} /></div>
        <aside className="visual-caption">
          <span className="hand-note">Explore the model!</span>
          <p>{currentPage.body}</p>
          <div className="picture-why"><b>How it works</b><p>{currentPage.how}</p></div>
          <div className="picture-example"><b>Worked example</b><p>{currentPage.example}</p></div>
          <div className="picture-formula"><b>Key relationship</b><code>{currentPage.formula}</code></div>
          <div className="picture-why"><b>Why it matters</b><p>{currentPage.why}</p></div>
        </aside>
      </div>
      <AdvancedElectricSimulation key={currentPage.kind} kind={currentPage.kind} />
      <section className="mini-check">
        <div className="mini-mascot">⚡</div>
        <div className="mini-question">
          <span>QUICK CHECK · MODEL {page + 1}</span><b>{currentPage.question}</b>
          <div className="mini-options">{currentPage.choices.map((choice, i) => <button key={choice} disabled={answer !== null} className={answer === null ? '' : i === currentPage.correct ? 'correct' : answer === i ? 'dim' : ''} onClick={() => selectAnswer(i)}>{choice}</button>)}</div>
          {answer !== null && <p className={answer === currentPage.correct ? 'mini-right' : 'mini-wrong'}>{answer === currentPage.correct ? 'Correct! You earned a star.' : `Review the model: ${currentPage.choices[currentPage.correct]}.`}</p>}
        </div>
      </section>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous model</button>
        <div className="page-dots">{pages.map((item, i) => <button key={item.kind} aria-label={`Open model ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}</div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next model →</button>
      </div>
    </div>
  )
}

function AdvancedElectricSimulation({ kind }) {
  const [values, setValues] = useState(electricDefaults)
  const set = (key, value) => setValues(old => ({ ...old, [key]: Number(value) }))
  const reset = () => setValues(electricDefaults)
  const metrics = getElectricMetrics(values)
  const titles = {
    circuit: 'Ohm’s law and energy transfer',
    power: 'Appliance energy and bill estimator',
    heating: 'Joule’s law of heating',
    safety: 'Low-voltage fault protection model',
    field: 'Magnetic field around a straight wire',
    solenoid: 'Ideal solenoid field estimator',
    'motor-force': 'Force and Fleming’s left-hand rule',
    motor: 'DC motor torque and commutator',
    induction: 'Faraday induction and flux change',
    waveform: 'Live AC/DC waveform',
    generator: 'Rotating-coil AC/DC generator',
  }
  const range = (label, key, min, max, step = 1, display = value => String(value)) => (
    <ElectricRange key={key} label={label} value={values[key]} min={min} max={max} step={step} onChange={value => set(key, value)} display={display(values[key])} />
  )

  return (
    <section className="concept-simulation electric-simulation">
      <div className="simulation-head"><div><span>ADVANCED INTERACTIVE MODEL</span><h3>{titles[kind]}</h3></div><span className="simulation-badge">CHAPTER 4</span></div>
      <div className="simulation-stage"><ElectricDiagram kind={kind} values={values} metrics={metrics} /></div>
      <div className="simulation-controls">
        {kind === 'circuit' && <>
          {range('Source voltage', 'voltage', 1, 24, 1, v => `${v} V`)}
          {range('Circuit resistance', 'resistance', 1, 24, 1, v => `${v} Ω`)}
          {range('Elapsed time', 'circuitTime', 1, 60, 1, v => `${v} s`)}
          <p>I = {metrics.current.toFixed(2)} A · Q = {metrics.circuitCharge.toFixed(1)} C · P = {metrics.power.toFixed(1)} W · E = {metrics.circuitEnergy.toFixed(1)} J</p>
        </>}
        {kind === 'power' && <>
          {range('Appliance rating', 'appliancePower', 50, 2000, 10, v => `${v} W`)}
          {range('Hours used per day', 'hours', 0.5, 8, 0.5, v => `${v} h`)}
          {range('Days in billing period', 'days', 1, 31, 1, v => `${v} d`)}
          {range('Tariff', 'tariff', 1, 20, 1, v => `₹${v}/unit`)}
          <p>Energy = {metrics.energy.toFixed(2)} kWh ({metrics.energy.toFixed(2)} units) · estimated cost = ₹{metrics.bill.toFixed(2)}</p>
        </>}
        {kind === 'heating' && <>
          {range('Current', 'current', 0.5, 5, 0.5, v => `${v} A`)}
          {range('Resistance', 'heatResistance', 1, 20, 0.5, v => `${v} Ω`)}
          {range('Heating time', 'heatTime', 1, 60, 1, v => `${v} s`)}
          <p>H = I²Rt = {metrics.heatJoules.toFixed(1)} J · power converted to heat = {(metrics.heatJoules / values.heatTime).toFixed(1)} W</p>
        </>}
        {kind === 'safety' && <>
          {range('Circuit condition', 'faultMode', 0, 2, 1, v => ['Normal load', 'Overload', 'Short circuit'][v])}
          {range('Fuse rating', 'fuseRating', 1, 10, 0.5, v => `${v} A`)}
          <p>Simulated source: 12 V only · fault current = {metrics.faultCurrent.toFixed(1)} A · {metrics.fuseBlown ? 'Fuse trips; load current becomes 0 A.' : `Fuse stays closed; load current is ${metrics.safeLoadCurrent.toFixed(1)} A.`}</p>
        </>}
        {kind === 'field' && <>
          {range('Wire current', 'wireCurrent', 0.5, 10, 0.5, v => `${v} A`)}
          {range('Distance from wire', 'wireDistance', 0.5, 10, 0.5, v => `${v} cm`)}
          {range('Conventional current direction', 'wireDirection', 0, 1, 1, v => v ? 'Out of page' : 'Into page')}
          <p>Long-wire estimate B = μ₀I/(2πr) = {metrics.wireFieldMicrotesla.toFixed(2)} μT. Reverse current to reverse the field direction.</p>
        </>}
        {kind === 'solenoid' && <>
          {range('Number of coil turns', 'turns', 50, 500, 10, v => `${v} turns`)}
          {range('Current in coil', 'coilCurrent', 0.1, 2, 0.1, v => `${v.toFixed(1)} A`)}
          {range('Coil length', 'coilLength', 0.1, 0.5, 0.05, v => `${v.toFixed(2)} m`)}
          {range('Core material', 'core', 0, 1, 1, v => v ? 'Iron (illustrative μᵣ=50)' : 'Air')}
          <p>Ideal long-coil estimate B ≈ μ₀NI/L = {metrics.solenoidFieldMilliTesla.toFixed(2)} mT. Iron factor is simplified; real cores can saturate.</p>
        </>}
        {kind === 'motor-force' && <>
          {range('Magnetic field strength', 'fieldStrength', 0.1, 1, 0.1, v => `${v.toFixed(1)} T`)}
          {range('Current through wire', 'motorCurrent', 0.2, 5, 0.2, v => `${v.toFixed(1)} A`)}
          {range('Wire length in field', 'wireLength', 0.1, 1, 0.1, v => `${v.toFixed(1)} m`)}
          {range('Angle between current and field', 'motorAngle', 0, 90, 15, v => `${v}°`)}
          {range('Current direction', 'motorDirection', 0, 1, 1, v => v ? 'Forward' : 'Reversed')}
          <p>F = BIL sin θ = {metrics.motorForce.toFixed(3)} N. Reversing current reverses force; θ = 0° gives zero force.</p>
        </>}
        {kind === 'motor' && <>
          {range('Coil turns', 'motorTurns', 10, 100, 5, v => `${v} turns`)}
          {range('Magnetic field', 'motorField', 0.1, 1, 0.1, v => `${v.toFixed(1)} T`)}
          {range('Coil current', 'motorCurrent', 0.1, 2, 0.1, v => `${v.toFixed(1)} A`)}
          {range('Coil area', 'motorArea', 0.001, 0.02, 0.001, v => `${(v * 10000).toFixed(0)} cm²`)}
          {range('Rotor angle', 'motorPosition', 0, 360, 15, v => `${v}°`)}
          {range('Split-ring commutator', 'commutator', 0, 1, 1, v => v ? 'Working' : 'Not working')}
          <p>Model torque = NIAB sin θ. With commutation: {metrics.workingTorque.toFixed(3)} N·m; {values.commutator ? 'torque keeps turning the rotor forward.' : 'torque reverses after half a turn.'}</p>
        </>}
        {kind === 'induction' && <>
          {range('Coil turns', 'inductionTurns', 10, 200, 10, v => `${v} turns`)}
          {range('Magnetic field', 'inductionField', 0.05, 0.8, 0.05, v => `${v.toFixed(2)} T`)}
          {range('Coil area', 'inductionArea', 0.001, 0.02, 0.001, v => `${(v * 10000).toFixed(0)} cm²`)}
          {range('Fraction of maximum flux changed per second', 'fluxRate', 0, 5, 0.1, v => `${v.toFixed(1)} s⁻¹`)}
          {range('Magnet movement', 'inductionDirection', 0, 1, 1, v => v ? 'Into coil' : 'Out of coil')}
          <p>|ε| ≈ N B A × flux-change rate = {Math.abs(metrics.inductionVoltage).toFixed(3)} V. Direction: {metrics.inductionVoltage < 0 ? 'reversed' : 'forward'} in this chosen reference.</p>
        </>}
        {kind === 'waveform' && <>
          {range('Current type', 'waveMode', 0, 1, 1, v => v ? 'AC · sinusoidal' : 'DC · one direction')}
          {range('Peak current', 'amplitude', 1, 10, 0.5, v => `${v.toFixed(1)} A`)}
          {range('AC frequency', 'frequency', 1, 100, 1, v => `${v} Hz`)}
          {range('Phase in cycle', 'phase', 0, 360, 5, v => `${v}°`)}
          <p>Instantaneous current = {metrics.waveCurrent.toFixed(2)} A · reference AC: {values.frequency} Hz (period {(1000 / values.frequency).toFixed(2)} ms) · {values.waveMode ? 'AC reverses direction.' : 'DC keeps one direction.'}</p>
        </>}
        {kind === 'generator' && <>
          {range('Generator output', 'generatorMode', 0, 1, 1, v => v ? 'DC · split ring' : 'AC · slip rings')}
          {range('Coil turns', 'generatorTurns', 10, 200, 10, v => `${v} turns`)}
          {range('Magnetic field', 'generatorField', 0.1, 0.8, 0.1, v => `${v.toFixed(1)} T`)}
          {range('Coil area', 'generatorArea', 0.001, 0.02, 0.001, v => `${(v * 10000).toFixed(0)} cm²`)}
          {range('Rotation frequency', 'generatorFrequency', 1, 20, 1, v => `${v} Hz`)}
          {range('Coil angle', 'generatorAngle', 0, 360, 15, v => `${v}°`)}
          <p>Maximum emf = NBAω = {metrics.maxGeneratorVoltage.toFixed(2)} V · output now {metrics.outputGeneratorVoltage.toFixed(2)} V. Split rings rectify direction in this simplified model.</p>
        </>}
        <button className="simulation-reset" onClick={reset}>Reset model</button>
      </div>
    </section>
  )
}

function ElectricRange({ label, value, min, max, step, onChange, display }) {
  return <label><span><b>{label}</b><em>{display}</em></span><input type="range" min={min} max={max} step={step} value={value} onChange={event => onChange(Number(event.target.value))} /></label>
}

function ElectricDiagram({ kind, values = electricDefaults, metrics = getElectricMetrics(electricDefaults) }) {
  const wavePath = (generator = false) => Array.from({ length: 61 }, (_, i) => {
    const x = generator ? 200 + i * 4 : 70 + i * 8
    const phase = i * 2 * Math.PI / 60
    const raw = generator
      ? metrics.maxGeneratorVoltage * Math.sin(phase)
      : values.amplitude * (values.waveMode ? Math.sin(phase) : 1)
    const yValue = generator && values.generatorMode ? Math.abs(raw) : raw
    const maximum = generator ? Math.max(metrics.maxGeneratorVoltage, 0.01) : values.amplitude
    const y = generator ? 176 - (yValue / maximum) * 22 : 110 - (yValue / maximum) * 62
    return `${x},${y}`
  }).join(' ')

  return (
    <svg viewBox="0 0 620 220" role="img" aria-label={`Advanced ${kind} electrical simulation diagram`}>
      {kind === 'circuit' && <>
        <rect x="95" y="58" width="430" height="115" rx="14" fill="#fbfcff" stroke="#97a3b8" strokeWidth="3"/>
        <path d="M140 85H262M298 85H460V98M460 145V160H140V122M140 100V85" fill="none" stroke="#475569" strokeWidth="4"/>
        <path d="M140 85V100M130 100H150M135 113H145M140 113V122" stroke="#d19a3e" strokeWidth="3"/>
        <circle cx="280" cy="85" r="18" fill="#eef6ff" stroke="#7193ba" strokeWidth="2"/><text x="280" y="90" textAnchor="middle" className="svg-small">A</text>
        <path d="M460 98l-10 7 20 7-20 7 20 7-10 7" fill="none" stroke="#d66d59" strokeWidth="4"/>
        <path d="M460 98H415V105M460 145H415V137" fill="none" stroke="#6958bd" strokeWidth="3"/>
        <circle cx="415" cy="121" r="15" fill="#fff" stroke="#6958bd" strokeWidth="2"/><text x="415" y="126" textAnchor="middle" className="svg-small">V</text>
        <text x="494" y="127" textAnchor="middle" className="svg-small">{values.resistance} Ω</text><text x="310" y="205" textAnchor="middle" className="svg-formula">V = {values.voltage} V · I = {metrics.current.toFixed(2)} A</text>
      </>}
      {kind === 'power' && <>
        <rect x="90" y="56" width="440" height="110" rx="15" fill="#fbfcff" stroke="#97a3b8" strokeWidth="3"/>
        <rect x="130" y={140-Math.min(65, values.appliancePower/30)} width="82" height={Math.min(65, values.appliancePower/30)} rx="8" fill="#e0b84c"/><rect x="270" y="88" width="82" height="52" rx="8" fill="#80a8cf"/><rect x="410" y="105" width="82" height="35" rx="8" fill="#83b58e"/>
        <text x="171" y="160" textAnchor="middle" className="svg-small">{values.appliancePower} W</text><text x="311" y="160" textAnchor="middle" className="svg-small">{metrics.energy.toFixed(1)} kWh</text><text x="451" y="160" textAnchor="middle" className="svg-small">₹{metrics.bill.toFixed(0)}</text>
        <text x="310" y="198" textAnchor="middle" className="svg-formula">{values.hours} h/day × {values.days} days at ₹{values.tariff}/unit</text>
      </>}
      {kind === 'heating' && <>
        <rect x="170" y="50" width="280" height="118" rx="18" fill="#fff8eb" stroke="#d7a84e" strokeWidth="3"/>
        <path d="M215 115l18-24 18 48 18-48 18 48 18-48 18 48 18-24" fill="none" stroke="#d86145" strokeWidth="6"/>
        {[0,1,2,3,4].map(i=><path key={i} d={`M${235+i*38} 72q-10-10 0-20`} fill="none" stroke="#ed9b52" strokeWidth="3"/>)}
        <text x="310" y="150" textAnchor="middle" className="svg-small">{values.current} A · {values.heatResistance} Ω · {values.heatTime} s</text>
        <text x="310" y="200" textAnchor="middle" className="svg-formula">H = {metrics.heatJoules.toFixed(0)} J</text>
      </>}
      {kind === 'safety' && <>
        <rect x="78" y="52" width="464" height="118" rx="15" fill={metrics.fuseBlown?'#fff0ed':'#eff8f1'} stroke={metrics.fuseBlown?'#d7685b':'#7da88b'} strokeWidth="3"/>
        <path d="M120 111H220M400 111H500" stroke="#475569" strokeWidth="5"/>
        <circle cx="232" cy="111" r="10" fill="#d2a046"/><circle cx="388" cy="111" r="10" fill="#d2a046"/>
        <path d={metrics.fuseBlown?'M250 96l120 30':'M250 111h120'} stroke={metrics.fuseBlown?'#d7685b':'#d2a046'} strokeWidth="5"/>
        <text x="310" y="80" textAnchor="middle" className="svg-small">12 V EDUCATIONAL MODEL</text>
        <text x="310" y="150" textAnchor="middle" className="svg-formula">{metrics.fuseBlown?'FUSE OPEN · CURRENT STOPPED':'FUSE CLOSED · CIRCUIT PROTECTED'}</text>
        <text x="310" y="202" textAnchor="middle" className="svg-small">{metrics.faultCurrent.toFixed(1)} A fault current · {values.fuseRating} A fuse rating</text>
      </>}
      {kind === 'field' && <>
        <circle cx="310" cy="110" r="13" fill={values.wireDirection?'#d65d4d':'#fff'} stroke="#a7493d" strokeWidth="3"/>
        <text x="310" y="115" textAnchor="middle" className="svg-small">{values.wireDirection?'•':'×'}</text>
        {[28,50,73,98].map((r,i)=><circle key={r} cx="310" cy="110" r={r} fill="none" stroke="#7798c3" strokeWidth="2" strokeDasharray={i%2?'6 5':'none'}/>)}
        <path d={values.wireDirection?'M310 12a98 98 0 0 0 97 85':'M310 12a98 98 0 0 1 97 85'} fill="none" stroke="#6958bd" strokeWidth="4" markerEnd="url(#electric-arrow)"/>
        <text x="310" y="205" textAnchor="middle" className="svg-formula">{values.wireDirection?'Current out of page · field anticlockwise':'Current into page · field clockwise'} · {metrics.wireFieldMicrotesla.toFixed(1)} μT</text>
      </>}
      {kind === 'solenoid' && <>
        <rect x="125" y="91" width="370" height="40" rx="18" fill={values.core?'#8491a4':'#e8edf5'} stroke="#69758a" strokeWidth="2"/>
        {Array.from({length:11},(_,i)=><ellipse key={i} cx={155+i*31} cy="111" rx="11" ry="40" fill="none" stroke="#cf784e" strokeWidth="3"/>)}
        <path d="M155 65H465" stroke="#5d82b0" strokeWidth="3" markerEnd="url(#electric-arrow)"/><path d="M465 157H155" stroke="#5d82b0" strokeWidth="3" markerEnd="url(#electric-arrow)"/>
        <text x="155" y="49" textAnchor="middle" className="svg-formula">S</text><text x="465" y="49" textAnchor="middle" className="svg-formula">N</text>
        <text x="310" y="205" textAnchor="middle" className="svg-small">{values.turns} turns · {values.coilCurrent.toFixed(1)} A · {values.core?'iron core':'air core'} · B ≈ {metrics.solenoidFieldMilliTesla.toFixed(2)} mT</text>
      </>}
      {kind === 'motor-force' && <>
        <rect x="62" y="52" width="105" height="110" rx="12" fill="#fff0ed" stroke="#d47568" strokeWidth="3"/><rect x="453" y="52" width="105" height="110" rx="12" fill="#eef4ff" stroke="#7796bf" strokeWidth="3"/>
        <text x="114" y="114" textAnchor="middle" className="svg-formula">N</text><text x="505" y="114" textAnchor="middle" className="svg-formula">S</text>
        <path d="M180 104H430" stroke="#7492bd" strokeWidth="4" markerEnd="url(#electric-arrow)"/>
        <path d="M285 65V150" stroke="#cf754f" strokeWidth="8" markerEnd={values.motorDirection?'url(#electric-arrow)':'url(#electric-arrow-reverse)'}/>
        <path d="M265 166H305" stroke={metrics.motorForce>0?'#62a178':'#aaa'} strokeWidth="5" markerEnd="url(#electric-arrow)"/>
        <text x="310" y="204" textAnchor="middle" className="svg-formula">F = {metrics.motorForce.toFixed(3)} N at θ = {values.motorAngle}°</text>
      </>}
      {kind === 'motor' && <>
        <rect x="77" y="54" width="90" height="120" rx="10" fill="#fff0ed" stroke="#d47568" strokeWidth="3"/><rect x="453" y="54" width="90" height="120" rx="10" fill="#eef4ff" stroke="#7796bf" strokeWidth="3"/>
        <text x="122" y="118" textAnchor="middle" className="svg-formula">N</text><text x="498" y="118" textAnchor="middle" className="svg-formula">S</text>
        <rect x="245" y="68" width="130" height="93" rx="8" fill="#fff" stroke="#cf754f" strokeWidth="5" transform={`rotate(${values.motorPosition} 310 114)`}/>
        <circle cx="310" cy="114" r="10" fill="#6958bd"/><path d="M265 167v19h20M355 167v19h-20" fill="none" stroke="#667085" strokeWidth="4"/>
        <path d="M220 112a90 65 0 0 1 180 0" fill="none" stroke="#6b78be" strokeWidth="3" markerEnd="url(#electric-arrow)"/>
        <text x="310" y="210" textAnchor="middle" className="svg-small">{values.commutator?'split ring reverses current each half-turn':'no commutation: torque reverses'} · τ={metrics.workingTorque.toFixed(3)} N·m</text>
      </>}
      {kind === 'induction' && <>
        <rect x="95" y="77" width="100" height="65" rx="10" fill="#e98676" stroke="#aa5548" strokeWidth="3"/><rect x="195" y="77" width="42" height="65" fill="#8298c2" stroke="#5b6e96" strokeWidth="2"/>
        <text x="145" y="117" textAnchor="middle" className="svg-formula">N</text>
        {Array.from({length:7},(_,i)=><ellipse key={i} cx={300+i*13} cy="110" rx="7" ry="46" fill="none" stroke="#cb8552" strokeWidth="3"/>)}
        <path d={values.inductionDirection?'M240 110h42':'M282 110h-42'} stroke="#6958bd" strokeWidth="4" markerEnd="url(#electric-arrow)"/>
        <path d="M390 110h80" stroke="#667085" strokeWidth="4"/><circle cx="485" cy="110" r="34" fill="#fff" stroke="#8995aa" strokeWidth="3"/>
        <path d={`M485 110l${Math.sign(metrics.inductionVoltage)*Math.min(20,Math.abs(metrics.inductionVoltage)*10)} -18`} stroke="#d65d4d" strokeWidth="4"/>
        <text x="310" y="204" textAnchor="middle" className="svg-formula">Induced emf ε ≈ {metrics.inductionVoltage.toFixed(3)} V</text>
      </>}
      {kind === 'waveform' && <>
        <path d="M70 110H555M80 42V180" stroke="#aab4c6" strokeWidth="2"/>
        <polyline points={wavePath()} fill="none" stroke={values.waveMode?'#6658bf':'#d27a4d'} strokeWidth="5"/>
        <circle cx={80+(values.phase/360)*460} cy={110-(metrics.waveCurrent/values.amplitude)*62} r="7" fill="#df665d"/>
        <text x="310" y="206" textAnchor="middle" className="svg-formula">{values.waveMode?'AC reverses direction each cycle':'DC stays on one side of zero'}</text>
        <text x="560" y="132" className="svg-small">time →</text><text x="48" y="53" className="svg-small">I</text>
      </>}
      {kind === 'generator' && <>
        <rect x="72" y="57" width="75" height="112" rx="10" fill="#fff0ed" stroke="#d47568" strokeWidth="3"/><rect x="473" y="57" width="75" height="112" rx="10" fill="#eef4ff" stroke="#7796bf" strokeWidth="3"/>
        <text x="110" y="119" textAnchor="middle" className="svg-formula">N</text><text x="510" y="119" textAnchor="middle" className="svg-formula">S</text>
        <rect x="235" y="75" width="150" height="72" rx="8" fill="#fff" stroke="#cf754f" strokeWidth="5" transform={`rotate(${values.generatorAngle} 310 111)`}/>
        <circle cx="310" cy="111" r="9" fill="#667085"/>
        <path d="M183 65a130 75 0 0 1 256 0" fill="none" stroke="#6958bd" strokeWidth="3" markerEnd="url(#electric-arrow)"/>
        <polyline points={wavePath(true)} fill="none" stroke="#65a17a" strokeWidth="3"/>
        <text x="310" y="209" textAnchor="middle" className="svg-small">{values.generatorMode?'DC · split ring':'AC · slip rings'} · ε={metrics.outputGeneratorVoltage.toFixed(2)} V</text>
      </>}
      <defs>
        <marker id="electric-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6958bd"/></marker>
        <marker id="electric-arrow-reverse" markerWidth="10" markerHeight="10" refX="1" refY="3" orient="auto"><path d="M9,0 L9,6 L0,3 z" fill="#6958bd"/></marker>
      </defs>
    </svg>
  )
}

function LearningHint({ as: Element = 'span', language, explanation, children, className = '' }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [pinned, setPinned] = useState(false)
  const visible = hovered || focused || pinned

  function togglePinned(event) {
    if (event.type === 'keydown') {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
    }
    setPinned(value => !value)
  }

  return <Element
    className={`learning-hint ${className}`.trim()}
    role="button"
    tabIndex={0}
    aria-expanded={visible}
    onMouseEnter={() => setHovered(true)}
    onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)}
    onBlur={() => setFocused(false)}
    onClick={togglePinned}
    onKeyDown={togglePinned}
  >
    {children}
    {visible && <span className="learning-hint-popover" role="tooltip">
      {language === 'Hindi' ? 'समझें: ' : 'Learn: '}{explanation}
    </span>}
  </Element>
}

function GravitationVisualPages({ language, setLanguage }) {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem('science-stars-gravitation')) || {} } catch { return {} }
  })
  const [miniAnswered, setMiniAnswered] = useState(false)
  const pages = [
    {
      title: 'What is gravitation?',
      label: 'Concept 1 · Universal attraction',
      body: 'Gravitation is the invisible pull between every pair of objects. Earth pulls us down, and we also pull Earth.',
      kind: 'apple',
      points: ['Every object attracts every other object.', 'More mass creates a stronger pull.', 'Greater distance creates a weaker pull.', 'Example: an apple falls toward Earth.'],
      explanation: 'Every object with mass attracts other objects. Earth’s large mass makes its pull easy to notice.',
      formula: 'F = Gm₁m₂/r²',
    },
    {
      title: 'How do force and motion connect?',
      label: 'Concept 2 · Force changes motion',
      body: 'A force can start motion, stop motion, speed it up or change its direction.',
      kind: 'motion',
      points: ['A moving object continues unless a force acts.', 'A force can change speed.', 'A force can also change direction.', 'Example: brakes slow a bicycle.'],
      explanation: 'A net force changes motion. For the same mass, a stronger force creates more acceleration.',
      formula: 'F = ma',
    },
    {
      title: 'Why does an object move in a circle?',
      label: 'Concept 3 · Centripetal force',
      body: 'An inward force keeps an object moving along a circular path. It is called centripetal force.',
      kind: 'orbit',
      points: ['The force always points toward the centre.', 'Release the string and the stone travels straight.', 'Earth’s gravity acts as centripetal force for the Moon.', 'Example: a stone tied to a string.'],
      explanation: 'An object naturally moves forward, but a continuous inward force bends its path into a circle.',
      formula: 'F = mv²/r',
    },
    {
      title: 'How do planets move around the Sun?',
      label: 'Concept 4 · Kepler’s laws',
      body: 'Johannes Kepler found three patterns that describe every planet’s journey around the Sun.',
      kind: 'kepler',
      points: ['1st law: planet orbits are ellipses.', '2nd law: equal areas are swept in equal times.', '3rd law: T² is proportional to r³.', 'Example: Earth follows an almost circular ellipse.'],
      explanation: 'Kepler’s laws connect a planet’s orbit and speed with its distance from the Sun.',
      formula: 'T²/r³ = constant',
    },
    {
      title: 'How strong is the gravitational force?',
      label: 'Concept 5 · Newton’s universal law',
      body: 'Gravity depends on both masses and the square of the distance between their centres.',
      kind: 'formula',
      points: ['Double one mass → force doubles.', 'Double the distance → force becomes one-fourth.', 'G is the universal gravitational constant.', 'Example: Mahendra and Virat attract each other.'],
      explanation: 'The force grows with either mass, but drops quickly as the distance between objects increases.',
      formula: 'F = Gm₁m₂/r²',
    },
    {
      title: 'Why do falling objects accelerate?',
      label: 'Concept 6 · Acceleration due to gravity',
      body: 'Near Earth, gravity gives every falling object the same downward acceleration.',
      kind: 'acceleration',
      points: ['The value near Earth is about g = 9.8 m/s².', 'Speed increases by about 9.8 m/s each second.', 'Air resistance can make real objects fall differently.', 'Example: a stone dropped from a tower.'],
      explanation: 'Ignoring air resistance, gravity changes a falling object’s speed by about 9.8 m/s every second near Earth.',
      formula: 'F = mg',
    },
    {
      title: 'What happens during free fall?',
      label: 'Concept 7 · Free fall',
      body: 'Free fall is motion where gravity alone controls the object.',
      kind: 'freefall',
      points: ['Initial velocity may be zero.', 'Weightlessness occurs in free-falling spacecraft.', 'Height alone does not explain weightlessness.', 'Example: v = u + gt.'],
      explanation: 'In free fall, gravity is the only force controlling the motion; air resistance is ignored.',
      formula: 'v = u + gt',
    },
    {
      title: 'How does an object escape Earth?',
      label: 'Concept 8 · Escape velocity',
      body: 'Escape velocity is the minimum starting speed needed to leave Earth without falling back.',
      kind: 'escape',
      points: ['Earth’s gravity pulls at all heights.', 'A rocket needs enough upward energy.', 'Earth’s escape velocity is about 11.2 km/s.', 'Example: a spacecraft leaving Earth.'],
      explanation: 'An object launched at escape velocity has enough energy to keep moving away instead of returning to Earth.',
      formula: 'vₑ = √(2GM/R)',
    },
    {
      title: 'Why do spacecraft appear weightless?',
      label: 'Concept 9 · Weightlessness',
      body: 'Astronauts and spacecraft fall together around Earth. This shared free fall makes them appear weightless.',
      kind: 'weightless',
      points: ['Gravity is not zero in a spacecraft.', 'At space-station height, g is only slightly less.', 'Objects and spacecraft fall together.', 'Everything appears to float because there is no support force.'],
      explanation: 'Weightlessness is the feeling of having no support force while you and your spacecraft fall together.',
      formula: 'Apparent weight = 0 in continuous free fall',
    },
    {
      title: 'How does the Moon create tides?',
      label: 'Concept 10 · Tides',
      body: 'The Moon’s gravity pulls sea water. The Sun also contributes; coastlines and Earth’s rotation shape the observed pattern.',
      kind: 'tides',
      points: ['Water beneath the Moon bulges upward.', 'A high tide occurs near the Moon-facing coast.', 'Low tides occur at roughly right angles.', 'Coastlines make exact tide times and heights differ.'],
      explanation: 'The Moon’s and Sun’s gravity shift ocean water. Earth’s rotation and coastline shape when local tides occur.',
      formula: 'Moon position + Sun position + rotation',
    },
  ]
  const current = pages[page]
  const localized = language === 'Hindi'
    ? { ...current, ...gravitationHindiPages[current.kind] }
    : current
  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(`${localized.title}. ${localized.body}`)
    utterance.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN'
    utterance.rate = 0.82
    window.speechSynthesis.speak(utterance)
  }
  const earnStar = () => {
    if (!miniAnswered) {
      const nextStars = { ...stars, [page]: true }
      setStars(nextStars)
      localStorage.setItem('science-stars-gravitation', JSON.stringify(nextStars))
    }
    setMiniAnswered(true)
  }

  return (
    <div className="visual-book">
      <div className="visual-top">
        <span>{localized.label}</span>
        <div>{page + 1} / {pages.length}</div>
      </div>
      <LearningHint as="h1" language={language} explanation={localized.explanation || current.explanation}>{localized.title}</LearningHint>
      <div className="kid-tools">
        <button onClick={speak} className="listen-button">🔊 {gravitationText('Listen', language)}</button>
        <div className="language-toggle" aria-label={language === 'Hindi' ? 'भाषा' : 'Language'}>
          {['English', 'Hindi'].map(l => <button key={l} className={language === l ? 'active' : ''} onClick={() => setLanguage(l)}>{gravitationText(l, language)}</button>)}
        </div>
        <div className="star-count">⭐ {Object.keys(stars).length} {gravitationText('stars', language)}</div>
      </div>
      <div className="visual-slide">
        <LearningHint as="div" className="visual-art" language={language} explanation={localized.explanation || current.explanation}>
          {current.kind === 'apple' && <AppleDiagram language={language} />}
          {current.kind === 'motion' && <MotionDiagram language={language} />}
          {current.kind === 'orbit' && <OrbitDiagram language={language} />}
          {current.kind === 'kepler' && <KeplerDiagram language={language} />}
          {current.kind === 'formula' && <FormulaDiagram language={language} />}
          {current.kind === 'derivation' && <DerivationDiagram language={language} />}
          {current.kind === 'acceleration' && <AccelerationDiagram language={language} />}
          {current.kind === 'freefall' && <FreeFallDiagram language={language} />}
          {current.kind === 'escape' && <EscapeDiagram language={language} />}
          {current.kind === 'weightless' && <WeightlessDiagram language={language} />}
          {current.kind === 'tides' && <TidesDiagram language={language} />}
        </LearningHint>
        <aside className="visual-caption">
          <span className="hand-note">{gravitationText('Let us understand!', language)}</span>
          <LearningHint as="p" language={language} explanation={localized.explanation || current.explanation}>{localized.body}</LearningHint>
          <ul>{localized.points.map(point => <LearningHint as="li" language={language} explanation={localized.explanation || current.explanation} key={point}>{point}</LearningHint>)}</ul>
          <LearningHint as="div" className="picture-formula" language={language} explanation={localized.explanation || current.explanation}>
            <b>{localized.formulaLabel || gravitationText('Formula / rule', language)}</b><code>{localized.formula}</code>
          </LearningHint>
        </aside>
      </div>
      <GravitationConceptSimulation kind={current.kind} language={language} />
      <div className="mini-check">
        <div className="mini-mascot">🧑‍🔬</div>
        <div className="mini-question">
          <span>{gravitationText('QUICK CHECK · GRAVITATION PAGE', language)} {page + 1}</span>
          <b>{gravitationText('Can you explain this main idea in your own words?', language)}</b>
          <button className="mini-self-check" onClick={earnStar}>{miniAnswered ? gravitationText('⭐ Star earned — great work!', language) : gravitationText('I explained it — give me a star', language)}</button>
        </div>
      </div>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => { setMiniAnswered(false); setPage(v => v - 1) }}>{gravitationText('← Previous page', language)}</button>
        <div className="page-dots">
          {pages.map((_, i) => <button key={i} aria-label={`${language === 'Hindi' ? 'पृष्ठ खोलें' : 'Open page'} ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => setPage(i)} />)}
        </div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => { setMiniAnswered(false); setPage(v => v + 1) }}>{gravitationText('Next page →', language)}</button>
      </div>
    </div>
  )
}

function GravitationConceptSimulation({ kind, language }) {
  const [params, setParams] = useState({
    mass1: 75, mass2: 80, distance: 1,
    force: 10, mass: 2, speed: 7.8, radius: 7,
    orbitRadius: 1, height: 20, fallTime: 2,
    escapeSpeed: 11.2, altitude: 400, moonAngle: 0,
  })

  useEffect(() => {
    setParams({
      mass1: 75, mass2: 80, distance: 1,
      force: 10, mass: 2, speed: 7.8, radius: 7,
      orbitRadius: 1, height: 20, fallTime: 2,
      escapeSpeed: 11.2, altitude: 400, moonAngle: 0,
    })
  }, [kind])

  const set = (name, value) => setParams(p => ({ ...p, [name]: Number(value) }))
  const localize = text => gravitationText(text, language)
  const G = 6.67e-11
  const acceleration = params.force / params.mass
  const gravitationalForce = G * params.mass1 * params.mass2 / (params.distance * params.distance)
  const fallVelocity = 9.8 * params.fallTime
  const fallDistance = 0.5 * 9.8 * params.fallTime * params.fallTime
  const fallHeightTime = Math.sqrt((2 * params.height) / 9.8)
  const earthRadiusKm = 6371
  const orbitRadiusKm = earthRadiusKm + params.altitude
  const gAtAltitude = 9.8 / ((orbitRadiusKm / earthRadiusKm) ** 2)
  const orbitalSpeed = 7.9 * Math.sqrt(6371 / orbitRadiusKm)
  const keplerYear = params.orbitRadius ** 1.5
  const appleHeightKm = params.height / 1000
  const appleDistanceKm = earthRadiusKm + appleHeightKm
  const gAtAppleHeight = 9.8 / ((appleDistanceKm / earthRadiusKm) ** 2)
  const objectWeight = params.mass * gAtAppleHeight

  const configs = {
    apple: { title: 'Gravitation and weight model', reset: 'Earth gravity' },
    motion: { title: 'Newton’s second law model', reset: 'Force and motion' },
    orbit: { title: 'Circular orbit model', reset: 'Centripetal motion' },
    kepler: { title: 'Kepler’s third law model', reset: 'Planetary orbit' },
    formula: { title: 'Universal law calculator', reset: 'Gravitational force' },
    acceleration: { title: 'Acceleration due to gravity', reset: 'Free-fall speed' },
    freefall: { title: 'Free-fall position model', reset: 'Free fall' },
    escape: { title: 'Escape velocity model', reset: 'Escape Earth' },
    weightless: { title: 'Weightlessness model', reset: 'Orbit at altitude' },
    tides: { title: 'Moon-position tide model', reset: 'Moon tides' },
  }
  const config = configs[kind] || configs.apple

  return (
    <section className="concept-simulation">
      <div className="simulation-head">
        <div><span>{localize('TRY THIS CONCEPT')}</span><h3>{localize(config.title)}</h3></div>
        <button className="simulation-badge" onClick={() => setParams(p => ({ ...p }))}>{localize('CHAPTER 1')}</button>
      </div>
      <div className="simulation-stage">
        {kind === 'motion' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Force and acceleration model')}>
            <rect x="80" y="115" width={80 + params.mass * 18} height="55" rx="10" fill="#86b6dc" stroke="#4d719e" strokeWidth="4" />
            <path d={`M${170 + params.mass * 18} 142H${260 + params.force * 10}`} fill="none" stroke="#6758c9" strokeWidth="7" markerEnd="url(#gravity-arrow)" />
            <text x="310" y="45" textAnchor="middle" className="svg-formula">F = ma → a = F/m</text>
            <text x="310" y="205" textAnchor="middle" className="svg-small">{localize('Force')} {params.force} N · {localize('mass')} {params.mass} kg · {localize('acceleration')} {acceleration.toFixed(2)} m/s²</text>
            <defs><marker id="gravity-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6758c9" /></marker></defs>
          </svg>
        ) : kind === 'orbit' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Centripetal orbit model')}>
            <circle cx="310" cy="110" r="76" fill="none" stroke="#9aa2bc" strokeWidth="3" strokeDasharray="8 7" />
            <circle cx="310" cy="110" r="28" fill="#75a9db" stroke="#4b719d" strokeWidth="4" />
            <circle cx={310 + 76 * Math.cos(params.speed / 12)} cy={110 + 76 * Math.sin(params.speed / 12)} r="16" fill="#e2b45a" stroke="#9d7a31" strokeWidth="3" />
            <path d={`M${310 + 76 * Math.cos(params.speed / 12)} ${110 + 76 * Math.sin(params.speed / 12)}L310 110`} stroke="#6758c9" strokeWidth="4" markerEnd="url(#gravity-arrow)" />
            <text x="310" y="205" textAnchor="middle" className="svg-small">{localize('speed')} {params.speed} km/s · {localize('radius')} {params.radius} {language === 'Hindi' ? 'पृथ्वी की त्रिज्या' : 'Earth radii'}</text>
            <defs><marker id="gravity-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6758c9" /></marker></defs>
          </svg>
        ) : kind === 'kepler' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Kepler third law model')}>
            <ellipse cx="310" cy="110" rx={75 + params.orbitRadius * 28} ry={55 + params.orbitRadius * 8} fill="#f7f4e8" stroke="#6c78a3" strokeWidth="4" />
            <circle cx="230" cy="110" r="16" fill="#f2c94c" />
            <circle cx={310 + 75 + params.orbitRadius * 28} cy="110" r="12" fill="#75a9db" />
            <text x="310" y="205" textAnchor="middle" className="svg-small">r = {params.orbitRadius.toFixed(1)} AU · T = {keplerYear.toFixed(2)} {language === 'Hindi' ? 'पृथ्वी वर्ष' : 'Earth years'}</text>
          </svg>
        ) : kind === 'apple' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Gravitation and weight model')}>
            <circle cx="310" cy="175" r="48" fill="#75a9db" stroke="#4b719d" strokeWidth="4" />
            <circle cx="310" cy={45 + params.height / 100} r="16" fill="#df6262" stroke="#9c4141" strokeWidth="3" />
            <path d={`M310 ${65 + params.height / 100}V145`} stroke="#6758c9" strokeWidth="5" markerEnd="url(#gravity-arrow)" />
            <text x="310" y="205" textAnchor="middle" className="svg-small">{localize('height')} {params.height} m · g {gAtAppleHeight.toFixed(3)} m/s² · {localize('weight')} {objectWeight.toFixed(2)} N</text>
            <defs><marker id="gravity-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6758c9" /></marker></defs>
          </svg>
        ) : kind === 'formula' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Universal gravitation force calculator')}>
            <circle cx="145" cy="110" r={28 + params.mass1 / 8} fill="#77a3d1" stroke="#4d719e" strokeWidth="4" />
            <circle cx="475" cy="110" r={28 + params.mass2 / 8} fill="#86bd98" stroke="#558c66" strokeWidth="4" />
            <path d="M185 110H435" stroke="#6758c9" strokeWidth="5" strokeDasharray="8 6" />
            <text x="310" y="44" textAnchor="middle" className="svg-formula">F = Gm₁m₂/r²</text>
            <text x="310" y="92" textAnchor="middle" className="svg-small">{localize('distance')} {params.distance} m</text>
            <text x="310" y="205" textAnchor="middle" className="svg-small">{localize('Force')} = {gravitationalForce.toExponential(3)} N</text>
          </svg>
        ) : kind === 'acceleration' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={language === 'Hindi' ? 'गुरुत्वजनित त्वरण का मॉडल' : 'Acceleration due to gravity model'}>
            <circle cx="310" cy={55 + params.fallTime * 20} r="22" fill="#df6262" stroke="#9c4141" strokeWidth="4" />
            <path d="M310 75V180" stroke="#6758c9" strokeWidth="5" markerEnd="url(#gravity-arrow)" />
            <text x="310" y="205" textAnchor="middle" className="svg-small">t = {params.fallTime} s · v = {(9.8 * params.fallTime).toFixed(1)} m/s · g = 9.8 m/s²</text>
            <defs><marker id="gravity-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6758c9" /></marker></defs>
          </svg>
        ) : kind === 'freefall' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Free-fall model')}>
            <line x1="310" y1="30" x2="310" y2="180" stroke="#b7becd" strokeWidth="3" strokeDasharray="8 7" />
            {[0,1,2,3,4].map(n => <circle key={n} cx="310" cy={35 + n * 28} r="10" fill={n <= params.fallTime * 2 ? '#df6262' : '#dde2ea'} />)}
            <text x="310" y="205" textAnchor="middle" className="svg-small">{localize('time')} {params.fallTime} s · {localize('distance')} {fallDistance.toFixed(1)} m · {localize('speed')} {fallVelocity.toFixed(1)} m/s</text>
          </svg>
        ) : kind === 'escape' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Escape velocity model')}>
            <circle cx="310" cy="175" r="70" fill="#75a9db" stroke="#4b719d" strokeWidth="4" />
            <path d="M310 105Q310 45 450 35" fill="none" stroke={params.escapeSpeed >= 11.2 ? '#4b9e70' : '#dc665d'} strokeWidth="6" markerEnd="url(#gravity-arrow)" />
            <text x="310" y="205" textAnchor="middle" className="svg-small">{localize(params.escapeSpeed >= 11.2 ? 'Escapes Earth' : 'Falls back')} · {localize('speed')} {params.escapeSpeed} km/s · {language === 'Hindi' ? 'सीमा' : 'threshold'} 11.2 km/s</text>
            <defs><marker id="gravity-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6758c9" /></marker></defs>
          </svg>
        ) : kind === 'weightless' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Weightlessness at orbital altitude')}>
            <circle cx="310" cy="155" r="55" fill="#75a9db" stroke="#4b719d" strokeWidth="4" />
            <circle cx="310" cy="155" r="92" fill="none" stroke="#9aa2bc" strokeWidth="3" strokeDasharray="8 7" />
            <circle cx={310 + 92 * Math.cos(params.altitude / 150)} cy={155 + 92 * Math.sin(params.altitude / 150)} r="12" fill="#edf0f6" />
            <text x="310" y="205" textAnchor="middle" className="svg-small">{language === 'Hindi' ? 'ऊँचाई' : 'altitude'} {params.altitude} km · g ≈ {gAtAltitude.toFixed(2)} m/s² · {language === 'Hindi' ? 'कक्षीय वेग' : 'orbital speed'} ≈ {orbitalSpeed.toFixed(2)} km/s</text>
          </svg>
        ) : kind === 'tides' ? (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Moon tide model')}>
            <circle cx="310" cy="110" r="68" fill="#75b4dd" stroke="#4b719d" strokeWidth="4" />
            <ellipse cx="310" cy="110" rx="82" ry="56" fill="none" stroke="#b8dbea" strokeWidth="14" />
            <circle cx={310 + 125 * Math.cos(params.moonAngle * Math.PI / 180)} cy={110 + 125 * Math.sin(params.moonAngle * Math.PI / 180)} r="18" fill="#e3e6ec" stroke="#7d8799" strokeWidth="3" />
            <text x="310" y="205" textAnchor="middle" className="svg-small">{language === 'Hindi' ? 'चंद्रमा का कोण' : 'Moon angle'} {params.moonAngle}° · {language === 'Hindi' ? 'चंद्रमा के पास उच्च ज्वार · 90° के पास निम्न ज्वार' : 'high tide near Moon · low tide near 90°'}</text>
          </svg>
        ) : (
          <svg viewBox="0 0 620 220" role="img" aria-label={localize('Universal gravitation pull model')}>
            <circle cx="310" cy="110" r="55" fill="#75a9db" stroke="#4b719d" strokeWidth="4" />
            <circle cx="310" cy="42" r="18" fill="#df6262" stroke="#9c4141" strokeWidth="3" />
            <path d="M310 65V92" stroke="#6758c9" strokeWidth="6" markerEnd="url(#gravity-arrow)" />
            <text x="310" y="205" textAnchor="middle" className="svg-small">{localize('Earth pulls the object toward its centre')}</text>
            <defs><marker id="gravity-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6758c9" /></marker></defs>
          </svg>
        )}
      </div>
      <div className="simulation-controls">
        {kind === 'apple' && <>
          <label><span><b>{localize('Object mass')}</b><em>{params.mass} kg</em></span><input type="range" min="1" max="10" value={params.mass} onChange={e => set('mass', e.target.value)} /></label>
          <label><span><b>{localize('Height above Earth')}</b><em>{params.height} m</em></span><input type="range" min="0" max="1000" step="10" value={params.height} onChange={e => set('height', e.target.value)} /></label>
          <p>{localize('Weight W = mg. The pull changes little over short heights.')}</p>
        </>}
        {kind === 'formula' && <>
          <label><span><b>{localize('Mass 1')}</b><em>{params.mass1} kg</em></span><input type="range" min="10" max="150" value={params.mass1} onChange={e => set('mass1', e.target.value)} /></label>
          <label><span><b>{localize('Mass 2')}</b><em>{params.mass2} kg</em></span><input type="range" min="10" max="150" value={params.mass2} onChange={e => set('mass2', e.target.value)} /></label>
          <label><span><b>{localize('Distance')}</b><em>{params.distance} m</em></span><input type="range" min="1" max="10" value={params.distance} onChange={e => set('distance', e.target.value)} /></label>
        </>}
        {kind === 'motion' && <>
          <label><span><b>{localize('Applied force')}</b><em>{params.force} N</em></span><input type="range" min="0" max="50" value={params.force} onChange={e => set('force', e.target.value)} /></label>
          <label><span><b>{localize('Object mass')}</b><em>{params.mass} kg</em></span><input type="range" min="1" max="10" value={params.mass} onChange={e => set('mass', e.target.value)} /></label>
        </>}
        {kind === 'orbit' && <label><span><b>{localize('Orbital speed')}</b><em>{params.speed} km/s</em></span><input type="range" min="1" max="12" value={params.speed} onChange={e => set('speed', e.target.value)} /></label>}
        {kind === 'kepler' && <label><span><b>{localize('Mean orbital radius')}</b><em>{params.orbitRadius.toFixed(1)} AU</em></span><input type="range" min="1" max="10" step="0.1" value={params.orbitRadius} onChange={e => set('orbitRadius', e.target.value)} /></label>}
        {kind === 'acceleration' && <label><span><b>{localize('Fall time')}</b><em>{params.fallTime} s</em></span><input type="range" min="1" max="5" value={params.fallTime} onChange={e => set('fallTime', e.target.value)} /></label>}
        {kind === 'freefall' && <><label><span><b>{localize('Fall time')}</b><em>{params.fallTime} s</em></span><input type="range" min="1" max="6" value={params.fallTime} onChange={e => set('fallTime', e.target.value)} /></label><p>{localize('Using u = 0: v = gt and s = ½gt²')}</p></>}
        {kind === 'escape' && <><label><span><b>{localize('Starting speed')}</b><em>{params.escapeSpeed} km/s</em></span><input type="range" min="5" max="15" step="0.1" value={params.escapeSpeed} onChange={e => set('escapeSpeed', e.target.value)} /></label><p>{localize(params.escapeSpeed >= 11.2 ? 'This is enough to escape Earth.' : 'This is below Earth’s escape velocity.')}</p></>}
        {kind === 'weightless' && <><label><span><b>{localize('Orbital altitude')}</b><em>{params.altitude} km</em></span><input type="range" min="200" max="2000" step="50" value={params.altitude} onChange={e => set('altitude', e.target.value)} /></label><p>{localize('Gravity is not zero; altitude changes g and orbital speed.')}</p></>}
        {kind === 'tides' && <><label><span><b>{localize('Moon angle')}</b><em>{params.moonAngle}°</em></span><input type="range" min="0" max="360" step="15" value={params.moonAngle} onChange={e => set('moonAngle', e.target.value)} /></label><p>{localize('High tide follows the Moon-facing side; low tide occurs about 90° away.')}</p></>}
        {kind === 'apple' && <><label><span><b>{localize('Earth’s surface gravity')}</b><em>{9.8} m/s²</em></span><input type="range" min="1" max="1" value="1" readOnly /></label><p>{localize('Earth pulls toward its centre. In the formula G is 6.67 × 10⁻¹¹.')}</p></>}
        <button className="simulation-reset" onClick={() => setParams(p => ({
          ...p,
          mass1:75,mass2:80,distance:1,force:10,mass:2,speed:7.8,radius:7,
          orbitRadius:1,height:20,fallTime:2,escapeSpeed:11.2,altitude:400,moonAngle:0
        }))}>{localize('Reset')}</button>
      </div>
    </section>
  )
}

function MotionDiagram({ language }) {
  return <svg viewBox="0 0 620 360" role="img" aria-label={gravitationText('Force changes motion', language)}><circle cx="130" cy="180" r="38" fill="#df8b55"/><path d="M170 180H430" stroke="#6758c9" strokeWidth="8" markerEnd="url(#arrow)"/><path d="M280 180q80-110 170 0" fill="none" stroke="#56a092" strokeWidth="5" markerEnd="url(#arrow)"/><text x="300" y="70" textAnchor="middle" className="svg-formula">{gravitationText('Force changes speed or direction', language)}</text><text x="310" y="300" textAnchor="middle" className="svg-small">{gravitationText('F = ma · pushes and pulls are forces', language)}</text></svg>
}

function AccelerationDiagram({ language }) {
  return <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'गुरुत्वजनित त्वरण' : 'Acceleration due to gravity'}><circle cx="310" cy="70" r="24" fill="#df6262"/><path d="M310 94V280" stroke="#6758c9" strokeWidth="6" markerEnd="url(#arrow)"/><text x="330" y="130" className="svg-small">{gravitationText('9.8 m/s each second', language)}</text><text x="310" y="320" textAnchor="middle" className="svg-formula">g ≈ 9.8 m/s²</text></svg>
}

function FreeFallDiagram({ language }) {
  return <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'मुक्त पतन की गति' : 'Free fall motion'}><circle cx="310" cy="55" r="20" fill="#df6262"/><circle cx="310" cy="145" r="20" fill="#df6262"/><circle cx="310" cy="235" r="20" fill="#df6262"/><path d="M310 75V125M310 165V215M310 255V300" stroke="#6758c9" strokeWidth="5" markerEnd="url(#arrow)"/><text x="340" y="120" className="svg-small">{gravitationText('speed = 9.8 m/s', language)}</text><text x="340" y="210" className="svg-small">{gravitationText('speed = 19.6 m/s', language)}</text><text x="310" y="335" textAnchor="middle" className="svg-formula">{gravitationText('Free fall: gravity alone', language)}</text></svg>
}

function EscapeDiagram({ language }) {
  return <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'पृथ्वी से पलायन वेग' : 'Escape velocity from Earth'}><circle cx="310" cy="275" r="95" fill="#75a9db"/><path d="M310 180Q310 70 440 38" fill="none" stroke="#6758c9" strokeWidth="6" markerEnd="url(#arrow)"/><path d="M310 180Q310 105 370 70" fill="none" stroke="#df6262" strokeWidth="4" markerEnd="url(#arrow)"/><text x="330" y="70" className="svg-small">{gravitationText('escape path', language)}</text><text x="310" y="335" textAnchor="middle" className="svg-formula">{gravitationText('Earth escape velocity ≈ 11.2 km/s', language)}</text></svg>
}

function WeightlessDiagram({ language }) {
  return <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'मुक्त पतन करते अंतरिक्षयान में भारहीनता' : 'Weightlessness in a free-falling spacecraft'}><circle cx="310" cy="210" r="115" fill="#75a9db" stroke="#4b719d" strokeWidth="4"/><rect x="240" y="70" width="140" height="68" rx="12" fill="#edf0f6" stroke="#69768d" strokeWidth="4"/><circle cx="286" cy="104" r="16" fill="#e5a95b"/><circle cx="334" cy="104" r="16" fill="#82bda0"/><path d="M310 138Q310 175 310 205" stroke="#6758c9" strokeWidth="5" strokeDasharray="8 7" markerEnd="url(#arrow)"/><text x="310" y="320" textAnchor="middle" className="svg-formula">{gravitationText('Shared free fall → apparent weightlessness', language)}</text></svg>
}

function TidesDiagram({ language }) {
  return <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'चंद्रमा और ज्वार-भाटा' : 'Moon and tides'}><circle cx="310" cy="215" r="125" fill="#75b4dd" stroke="#4b719d" strokeWidth="4"/><ellipse cx="310" cy="215" rx="145" ry="105" fill="none" stroke="#a9d6ea" strokeWidth="20"/><circle cx="510" cy="95" r="38" fill="#e3e6ec" stroke="#7d8799" strokeWidth="4"/><path d="M470 125Q400 160 354 192" stroke="#6758c9" strokeWidth="5" markerEnd="url(#arrow)"/><text x="310" y="345" textAnchor="middle" className="svg-formula">{gravitationText('Moon pull → high tide and low tide', language)}</text></svg>
}

function AppleDiagram({ language }) {
  return (
    <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'पृथ्वी सेब और चंद्रमा को खींचती है' : 'Earth pulls an apple and the Moon'}>
      <defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="3" orient="auto"><path d="M0,0 L0,6 L9,3 z" fill="#6758cf" /></marker></defs>
      <circle cx="310" cy="330" r="132" fill="#75a9db" stroke="#3d6699" strokeWidth="4" />
      <path d="M205 275c34-18 63-8 82-31M339 264c35-22 67-20 92-2M285 320c20-18 46-18 68-4" fill="none" stroke="#b8d18c" strokeWidth="14" strokeLinecap="round" />
      <path d="M310 198c-18-19-40-16-49 2-10 21 11 43 49 48 38-5 59-27 49-48-9-18-31-21-49-2z" fill="#dd6260" stroke="#a94343" strokeWidth="4" />
      <path d="M310 198c-1-18 8-30 22-37" fill="none" stroke="#6b7844" strokeWidth="6" strokeLinecap="round" />
      <path d="M310 198 L310 278" stroke="#6758cf" strokeWidth="5" strokeDasharray="8 7" markerEnd="url(#arrow)" />
      <text x="286" y="232" className="svg-note">{gravitationText('apple', language)}</text>
      <text x="322" y="258" className="svg-small">{gravitationText('pull', language)}</text>
      <circle cx="310" cy="330" r="7" fill="#3d6699" />
      <text x="324" y="344" className="svg-small">{gravitationText('Earth’s centre', language)}</text>
      <circle cx="540" cy="76" r="28" fill="#e5e8ef" stroke="#8590a3" strokeWidth="3" />
      <path d="M478 130 Q510 112 536 92" fill="none" stroke="#6758cf" strokeWidth="4" markerEnd="url(#arrow)" />
      <text x="442" y="154" className="svg-small">{gravitationText('Earth pulls Moon', language)}</text>
      <path d="M90 72c35-16 69-16 104 0M72 92c44-20 88-20 132 0" fill="none" stroke="#70a867" strokeWidth="10" strokeLinecap="round" />
    </svg>
  )
}

function OrbitDiagram({ language }) {
  return (
    <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'अंदर की ओर बल के साथ वृत्त में चलता पत्थर' : 'A stone moving in a circle with inward force'}>
      <circle cx="310" cy="180" r="116" fill="none" stroke="#7c83a8" strokeWidth="3" strokeDasharray="9 8" />
      <circle cx="310" cy="180" r="9" fill="#5a50b5" />
      <text x="298" y="204" className="svg-small">{gravitationText('centre', language)}</text>
      <circle cx="426" cy="180" r="22" fill="#df8b55" stroke="#a85e36" strokeWidth="4" />
      <text x="410" y="225" className="svg-small">{gravitationText('stone', language)}</text>
      <path d="M403 180 L329 180" stroke="#6758cf" strokeWidth="5" markerEnd="url(#arrow)" />
      <text x="332" y="166" className="svg-note">{gravitationText('centre-seeking force', language)}</text>
      <path d="M426 158 Q480 112 520 62" fill="none" stroke="#ea7166" strokeWidth="4" markerEnd="url(#arrow)" />
      <text x="477" y="53" className="svg-small">{gravitationText('release', language)}</text>
      <text x="512" y="70" className="svg-small">{gravitationText('stone goes straight', language)}</text>
      <path d="M170 78 Q210 45 260 64" fill="none" stroke="#56a092" strokeWidth="4" markerEnd="url(#arrow)" />
      <text x="95" y="72" className="svg-small">{gravitationText('hold string', language)}</text>
    </svg>
  )
}

function KeplerDiagram({ language }) {
  return (
    <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'दीर्घवृत्त और केप्लर के नियम' : 'Ellipse and Kepler laws'}>
      <ellipse cx="310" cy="175" rx="190" ry="120" fill="#f7f4e8" stroke="#6c78a3" strokeWidth="4" />
      <circle cx="232" cy="175" r="18" fill="#f2c94c" stroke="#c29a26" strokeWidth="3" />
      <text x="214" y="220" className="svg-small">{gravitationText('Sun', language)}</text>
      <circle cx="450" cy="122" r="12" fill="#6d8eaf" />
      <circle cx="190" cy="244" r="12" fill="#6d8eaf" />
      <path d="M232 175 L450 122 L190 244 Z" fill="#b5d7ef" fillOpacity=".32" stroke="#508ab2" strokeWidth="2" />
      <text x="358" y="126" className="svg-note">{gravitationText('area A', language)}</text>
      <text x="174" y="275" className="svg-note">{gravitationText('area B', language)}</text>
      <path d="M90 300 Q310 290 530 300" fill="none" stroke="#6758cf" strokeWidth="3" markerEnd="url(#arrow)" />
      <text x="60" y="330" className="svg-small">{gravitationText('1 Ellipse  •  2 Equal areas  •  3 T² ∝ r³', language)}</text>
    </svg>
  )
}

function FormulaDiagram({ language }) {
  return (
    <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'सार्वत्रिक गुरुत्वाकर्षण सूत्र और द्रव्यमान-दूरी का प्रभाव' : 'Universal gravitation formula and mass distance effects'}>
      <circle cx="140" cy="180" r="62" fill="#7ba7d9" stroke="#4b719d" strokeWidth="4" />
      <circle cx="480" cy="180" r="62" fill="#85c09b" stroke="#558c66" strokeWidth="4" />
      <text x="118" y="186" className="svg-note">m₁</text>
      <text x="458" y="186" className="svg-note">m₂</text>
      <path d="M202 180 L418 180" stroke="#6758cf" strokeWidth="5" markerEnd="url(#arrow)" />
      <path d="M418 180 L202 180" stroke="#6758cf" strokeWidth="5" markerEnd="url(#arrow)" />
      <text x="300" y="158" textAnchor="middle" className="svg-small">{gravitationText('distance r', language)}</text>
      <rect x="180" y="42" width="260" height="78" rx="16" fill="#f4f2ff" stroke="#d8d3f4" strokeWidth="2" />
      <text x="310" y="78" textAnchor="middle" className="svg-formula">F = Gm₁m₂/r²</text>
      <text x="310" y="105" textAnchor="middle" className="svg-small">G = 6.67 × 10⁻¹¹</text>
      <path d="M140 260 Q310 330 480 260" fill="none" stroke="#70a867" strokeWidth="3" />
      <text x="310" y="326" textAnchor="middle" className="svg-small">{gravitationText('bigger mass = bigger force • bigger distance = smaller force', language)}</text>
    </svg>
  )
}

function DerivationDiagram({ language }) {
  return (
    <svg viewBox="0 0 620 360" role="img" aria-label={language === 'Hindi' ? 'अभिकेन्द्रीय बल की व्युत्पत्ति और व्युत्क्रम-वर्ग संबंध' : 'Centripetal force derivation and inverse square relation'}>
      <rect x="48" y="44" width="246" height="88" rx="16" fill="#edf7ff" stroke="#bdd1e3" />
      <text x="171" y="80" textAnchor="middle" className="svg-small">{gravitationText('Circle speed', language)}</text>
      <text x="171" y="112" textAnchor="middle" className="svg-formula">v = 2πr/T</text>
      <rect x="326" y="44" width="246" height="88" rx="16" fill="#fff4ee" stroke="#eccdbb" />
      <text x="449" y="80" textAnchor="middle" className="svg-small">{gravitationText('Centripetal force', language)}</text>
      <text x="449" y="112" textAnchor="middle" className="svg-formula">F = mv²/r</text>
      <path d="M294 88 L326 88" stroke="#6758cf" strokeWidth="4" markerEnd="url(#arrow)" />
      <rect x="128" y="188" width="364" height="88" rx="16" fill="#f3f1ff" stroke="#dad5f5" />
      <text x="310" y="220" textAnchor="middle" className="svg-small">{gravitationText('Kepler gives T²/r³ = constant', language)}</text>
      <text x="310" y="254" textAnchor="middle" className="svg-formula">{gravitationText('Therefore: F ∝ 1/r²', language)}</text>
      <path d="M449 132 L310 188" stroke="#6758cf" strokeWidth="4" markerEnd="url(#arrow)" />
      <text x="310" y="318" textAnchor="middle" className="svg-note">{gravitationText('Gravity is identified as the centripetal force!', language)}</text>
    </svg>
  )
}

function ChapterVisualPages({ chapter, language, setLanguage }) {
  const [page, setPage] = useState(0)
  const [stars, setStars] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`science-stars-${chapter.id}`)) || {} } catch { return {} }
  })
  const [answered, setAnswered] = useState(false)
  const [miniCorrect, setMiniCorrect] = useState(null)

  const pages = (chapter.pages || []).map((source, i) => {
    const topic = (chapter.topicObjects || [])[Math.min(i % Math.max((chapter.topicObjects || []).length, 1), (chapter.topicObjects || []).length - 1)]
    const text = source.text.replace(/\n/g, ' ').replace(/\s+/g, ' ').trim()
    const sentences = text.split(/(?<=[.!?])\s+/).filter(s => s.length > 35)
    const headingMatch = text.match(/(?:^|\.\s)([A-Z][^.!?]{4,72})(?=\s)/)
    const title = topic?.title && i < (chapter.topicObjects || []).length
      ? topic.title
      : headingMatch?.[1]?.trim() || `Continue learning: ${topic?.title || chapter.title}`
    const body = sentences.slice(0, 2).join(' ').slice(0, 420) || topic?.what || chapter.subtitle
    return {
      title,
      body,
      kind: chapter.id,
      question: topic?.why,
      example: topic?.example,
      formula: topic?.formula,
      number: i + 1,
    }
  })
  if (!pages.length) return null
  const current = pages[Math.min(page, pages.length - 1)]
  const topic = (chapter.topicObjects || [])[page % Math.max((chapter.topicObjects || []).length, 1)]
  const miniOptions = topic ? [
    topic.title,
    'A table of numbers only',
    'A picture without a meaning',
  ] : ['The main idea', 'An unrelated fact', 'A spelling mistake']

  const speak = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const voiceText = `${current.title}. ${current.body}${current.example ? `. Example: ${current.example}` : ''}`
    const utterance = new SpeechSynthesisUtterance(voiceText)
    utterance.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN'
    utterance.rate = 0.82
    window.speechSynthesis.speak(utterance)
  }

  const answerMini = (option) => {
    if (answered) return
    setAnswered(true)
    const correct = option === miniOptions[0]
    setMiniCorrect(correct)
    if (correct) {
      const nextStars = { ...stars, [page]: true }
      setStars(nextStars)
      localStorage.setItem(`science-stars-${chapter.id}`, JSON.stringify(nextStars))
    }
  }

  const movePage = (next) => {
    const nextPage = typeof next === 'function' ? next(page) : next
    setPage(nextPage)
    setAnswered(false)
    setMiniCorrect(null)
  }

  return (
    <div className="visual-book">
      <div className="visual-top">
        <span>{chapter.number}. {chapter.title}</span>
        <div>{page + 1} / {pages.length}</div>
      </div>
      <h1>{current.title}</h1>
      <div className="visual-slide">
        <div className="visual-art">
          <ChapterDiagram chapter={chapter} kind={current.kind} page={page + 1} />
        </div>
        <aside className="visual-caption">
          <span className="hand-note">Let us understand!</span>
          <p>{current.body}</p>
          {current.question && <div className="picture-why"><b>Why important?</b><p>{current.question}</p></div>}
          {current.example && <div className="picture-example"><b>Example</b><p>{current.example}</p></div>}
          {current.formula && <div className="picture-formula"><b>Formula / rule</b><code>{current.formula}</code></div>}
          {chapter.id === 'periodic' && <PeriodicMemoryList kind={current.kind} />}
        </aside>
      </div>
      <div className="mini-check">
        <div className="mini-mascot">🧑‍🔬</div>
        <div className="mini-question">
          <span>QUICK CHECK · BOOK PAGE {chapter.pages[page]?.bookPage}</span>
          <b>What is the main learning point on this page?</b>
          <div className="mini-options">
            {miniOptions.map(option => (
              <button
                key={option}
                className={answered ? (option === miniOptions[0] ? 'correct' : 'dim') : ''}
                onClick={() => answerMini(option)}
              >
                {option}
              </button>
            ))}
          </div>
          {miniCorrect !== null && <p className={miniCorrect ? 'mini-right' : 'mini-wrong'}>{miniCorrect ? 'Excellent! You earned 1 star.' : 'Good try. Read the picture and try again by choosing the main idea.'}</p>}
        </div>
      </div>
      <div className="visual-nav">
        <button className="secondary" disabled={page === 0} onClick={() => movePage(v => v - 1)}>← Previous page</button>
        <div className="page-dots">
          {pages.map((_, i) => <button key={i} aria-label={`Open page ${i + 1}`} className={i === page ? 'active' : ''} onClick={() => movePage(i)} />)}
        </div>
        <button className="primary" disabled={page === pages.length - 1} onClick={() => movePage(v => v + 1)}>Next page →</button>
      </div>
    </div>
  )
}

function PeriodicMemoryList({ kind }) {
  const lists = {
    matter: ['Matter has mass', 'Matter occupies space', 'Everything around us is matter'],
    states: ['Solid: fixed shape', 'Liquid: fixed volume', 'Gas: fills its space'],
    elements: ['Metals: usually shiny', 'Non-metals: often poor conductors', 'Metalloids: a mix'],
    molecule: ['Atom = building block', 'Molecule = joined atoms', 'H₂O is a molecule'],
    lego: ['O₂: same atoms', 'H₂O: different atoms', 'Same atoms → element molecule'],
    triad: ['Li = 7', 'Na = 23', 'K = 39', '(7 + 39)/2 = 23'],
    octaves: ['Sa Re Ga Ma', 'Pa Dha Ni Sa', 'Every eighth pattern repeats'],
    mendeleev: ['Arrange by atomic mass', 'Similar properties together', 'Leave gaps for discovery'],
    table: ['Atomic number increases', '7 periods', '18 groups'],
  }
  return <ul>{(lists[kind] || ['Look at the picture', 'Explain in your own words', 'Give one example']).map(item => <li key={item}>{item}</li>)}</ul>
}

function ChapterDiagram({ chapter, kind }) {
  const diagrams = {
    matter: (
      <><circle cx="110" cy="180" r="55" fill="#8eb8de" /><rect x="240" y="125" width="110" height="110" rx="12" fill="#8ec4a4" /><circle cx="430" cy="180" r="70" fill="#f0b66c" opacity=".75" /><text x="110" y="188" textAnchor="middle" className="svg-small">solid</text><text x="295" y="188" textAnchor="middle" className="svg-small">liquid</text><text x="430" y="188" textAnchor="middle" className="svg-small">gas</text></>
    ),
    states: (
      <><rect x="40" y="95" width="150" height="150" rx="18" fill="#e9f2ff" stroke="#6d91b4" /><circle cx="115" cy="170" r="24" fill="#6d91b4" /><rect x="235" y="95" width="150" height="150" rx="18" fill="#ecf7ef" stroke="#67a47c" /><path d="M260 190q35-55 100 0v35H260z" fill="#67a47c" /><rect x="430" y="95" width="150" height="150" rx="18" fill="#fff4e6" stroke="#d49a55" /><circle cx="475" cy="145" r="14" fill="#d49a55" /><circle cx="525" cy="205" r="16" fill="#d49a55" /><text x="115" y="270" textAnchor="middle" className="svg-small">fixed shape</text><text x="310" y="270" textAnchor="middle" className="svg-small">takes container shape</text><text x="505" y="270" textAnchor="middle" className="svg-small">spreads out</text></>
    ),
    elements: (
      <><circle cx="310" cy="170" r="74" fill="#eef2ff" stroke="#6c62cc" /><circle cx="310" cy="170" r="18" fill="#f1c66b" /><path d="M310 96v148M236 170h148" stroke="#7d89b1" /><text x="310" y="278" textAnchor="middle" className="svg-formula">Element: one type of atom</text><text x="310" y="315" textAnchor="middle" className="svg-small">metals • non-metals • metalloids</text></>
    ),
    molecule: (
      <><circle cx="220" cy="170" r="48" fill="#89b7e0" /><circle cx="400" cy="170" r="48" fill="#89b7e0" /><path d="M268 170h84" stroke="#5d6a82" strokeWidth="8" /><text x="310" y="260" textAnchor="middle" className="svg-formula">Molecule = atoms joined</text><text x="220" y="224" textAnchor="middle" className="svg-small">atom</text><text x="400" y="224" textAnchor="middle" className="svg-small">atom</text></>
    ),
    lego: (
      <><rect x="70" y="100" width="190" height="140" rx="16" fill="#edf6ff" /><circle cx="135" cy="170" r="32" fill="#77a3ce" /><circle cx="195" cy="170" r="32" fill="#77a3ce" /><text x="165" y="265" textAnchor="middle" className="svg-small">O₂ — element molecule</text><rect x="360" y="100" width="190" height="140" rx="16" fill="#fff1ec" /><circle cx="415" cy="170" r="32" fill="#77a3ce" /><circle cx="475" cy="170" r="32" fill="#dd7668" /><text x="455" y="265" textAnchor="middle" className="svg-small">H₂O — compound</text></>
    ),
    triad: (
      <><rect x="65" y="135" width="140" height="90" rx="18" fill="#edf6ff" /><rect x="240" y="135" width="140" height="90" rx="18" fill="#fff1bd" /><rect x="415" y="135" width="140" height="90" rx="18" fill="#edf6ff" /><text x="135" y="180" textAnchor="middle" className="svg-formula">Li</text><text x="310" y="180" textAnchor="middle" className="svg-formula">Na</text><text x="485" y="180" textAnchor="middle" className="svg-formula">K</text><text x="310" y="250" textAnchor="middle" className="svg-small">(7 + 39) ÷ 2 = 23</text><text x="310" y="275" textAnchor="middle" className="svg-small">middle mass is the average</text></>
    ),
    octaves: (
      <><path d="M70 220q80-170 160 0t160 0t160 0" fill="none" stroke="#665bd1" strokeWidth="5" /><text x="310" y="70" textAnchor="middle" className="svg-formula">Sa Re Ga Ma Pa Dha Ni Sa</text><circle cx="520" cy="220" r="22" fill="#efce76" /><text x="310" y="300" textAnchor="middle" className="svg-small">The eighth step starts a repeating pattern</text></>
    ),
    mendeleev: (
      <><rect x="70" y="75" width="480" height="210" rx="18" fill="#f7f7fd" stroke="#d7d8e7" /><path d="M70 145h480M70 215h480M230 75v210M390 75v210" stroke="#d7d8e7" /><text x="150" y="115" textAnchor="middle" className="svg-small">atomic mass</text><text x="310" y="115" textAnchor="middle" className="svg-small">similar properties</text><text x="470" y="115" textAnchor="middle" className="svg-small">similar properties</text><rect x="400" y="222" width="65" height="48" rx="8" fill="#fff1bd" stroke="#deb95c" strokeDasharray="6 5" /><text x="432" y="252" textAnchor="middle" className="svg-small">gap</text></>
    ),
    table: (
      <><rect x="80" y="70" width="460" height="230" rx="15" fill="#eef1ff" stroke="#7d86b2" /><path d="M80 140h460M80 210h460M130 70v230M210 70v230M290 70v230M370 70v230M450 70v230" stroke="#bbc2dc" /><text x="310" y="185" textAnchor="middle" className="svg-formula">Atomic number</text><text x="310" y="330" textAnchor="middle" className="svg-small">7 periods downwards • 18 groups across</text></>
    ),
  }

  if (diagrams[kind]) return <svg viewBox="0 0 620 360" role="img">{diagrams[kind]}</svg>

  const generic = (
    <svg viewBox="0 0 620 360" role="img" aria-label={`${chapter.title} visual explanation`}>
      <circle cx="310" cy="180" r="112" fill="#f1f0ff" stroke="#7369ca" strokeWidth="5" />
      <circle cx="310" cy="180" r="48" fill="#fff" stroke="#7369ca" strokeWidth="4" />
      <text x="310" y="188" textAnchor="middle" className="svg-formula">{chapter.number}</text>
      <path d="M310 68L310 132M310 228v64M198 180h64M358 180h64" stroke="#7369ca" strokeWidth="5" />
      <text x="310" y="330" textAnchor="middle" className="svg-small">{chapter.title}</text>
    </svg>
  )
  return generic
}

function ConceptGuide({ chapter, language = 'English' }) {
  const topics = chapter.topicObjects || []
  return (
    <div className="concept-guide">
      <div className="lesson-meta"><span>{language === 'Hindi' ? 'सरल व्याख्या' : 'SIMPLE EXPLANATIONS'}</span><span>{topics.length} {language === 'Hindi' ? 'मुख्य अवधारणाएँ' : 'key concepts'}</span></div>
      <h1>{localized(language, chapter.title, chapter.titleHindi)}</h1>
      <p className="concept-intro">
        {language === 'Hindi'
          ? <>प्रत्येक अवधारणा को चार चरणों में समझें: <b>क्या है</b>, <b>क्यों महत्वपूर्ण है</b>, <b>कैसे कार्य करता है</b>, और एक <b>उदाहरण</b>।</>
          : <>Read each concept as four small steps: <b>What</b> is it, <b>Why</b> it matters, <b>How</b> it works, and an everyday <b>example</b>.</>}
      </p>
      {topics.map((topic, index) => (
        <article className="concept-card" key={topic.title}>
          <div className="concept-number">{String(index + 1).padStart(2, '0')}</div>
          <div className="concept-body">
            <h2>{localized(language, topic.title, topic.titleHindi)}</h2>
            <div className="concept-grid">
              <section><span>{language === 'Hindi' ? 'क्या है' : 'WHAT'}</span><p>{localized(language, topic.what, topic.whatHindi)}</p></section>
              <section><span>{language === 'Hindi' ? 'क्यों महत्वपूर्ण' : 'WHY'}</span><p>{localized(language, topic.why, topic.whyHindi)}</p></section>
              <section><span>{language === 'Hindi' ? 'कैसे कार्य करता है' : 'HOW'}</span><p>{localized(language, topic.how, topic.howHindi)}</p></section>
              <section><span>{language === 'Hindi' ? 'उदाहरण' : 'EXAMPLE'}</span><p>{localized(language, topic.example, topic.exampleHindi)}</p></section>
            </div>
            {topic.formula && <div className="formula"><b>Useful formula:</b> <code>{topic.formula}</code></div>}
            {topic.workedExamples?.length > 0 && (
              <div className="worked-lessons">
                {topic.workedExamples.map((worked, workedIndex) => (
                  <article className="worked-example" key={worked.title}>
                    <div className="worked-head">
                      <span>WORKED EXAMPLE {workedIndex + 1}</span>
                      <h3>{worked.title}</h3>
                    </div>
                    <div className="worked-given"><b>Given:</b> {worked.given}</div>
                    <div className="worked-formula"><b>Formula:</b> <code>{worked.formula}</code></div>
                    <ol className="worked-steps">
                      {worked.steps.map(step => <li key={step}>{step}</li>)}
                    </ol>
                    <div className="worked-answer"><span>ANSWER</span><p>{worked.answer}</p></div>
                    <div className="worked-why"><b>Why this happens:</b> {worked.why}</div>
                    <div className="worked-check"><b>Check and understand:</b> {worked.check}</div>
                  </article>
                ))}
              </div>
            )}
          </div>
        </article>
      ))}
    </div>
  )
}

function SourceText({ text }) {
  return <div className="source-text uploaded-source-text">{text.trim()}</div>
}

function Overview({ chapter, openSection, language = 'English' }) {
  return <>
    <div className="lesson-meta"><span>{language === 'Hindi' ? 'अध्याय अवलोकन' : 'CHAPTER OVERVIEW'}</span></div>
    <h1>{localized(language, chapter.title, chapter.titleHindi)}</h1>
    <p className="overview-intro">{localized(language, chapter.subtitle, chapter.subtitleHindi)}. {language === 'Hindi' ? 'नीचे दिए गए उद्देश्यों को अध्ययन सूची के रूप में इस्तेमाल करें।' : 'Use the objectives below as a study checklist.'}</p>
    <h3>{language === 'Hindi' ? 'आप क्या सीखेंगे' : 'What you will learn'}</h3>
    <div className="objective-list">{(language === 'Hindi' ? chapter.objectivesHindi || chapter.objectives : chapter.objectives).map((o, i) => <div key={o}><span>{i + 1}</span><p>{o}</p></div>)}</div>
    <h3>{language === 'Hindi' ? 'इस अध्याय का अभ्यास करें' : 'Practice this chapter'}</h3>
    <div className="overview-actions">
      <button className="secondary" onClick={() => openSection('quiz')}><Trophy size={17} /> Take a quiz</button>
      <button className="secondary" onClick={() => openSection('teacher')}><Sparkles size={17} /> Ask AI teacher</button>
    </div>
  </>
}

function DashboardPage({ chapters, openChapter, openQuizChapter, progress, completed, quizHistory }) {
  const [dailyGoal, setDailyGoal] = useState(() => {
    try {
      const storedGoal = Number(localStorage.getItem(DAILY_PRACTICE_GOAL_KEY))
      return [1, 2, 3].includes(storedGoal) ? storedGoal : 1
    } catch {
      return 1
    }
  })
  const [goalStorageWarning, setGoalStorageWarning] = useState('')
  const courseQuizHistory = Object.fromEntries(chapters
    .filter(chapter => quizHistory[chapter.id])
    .map(chapter => [chapter.id, quizHistory[chapter.id]]))
  const dueReviews = getDueReviews(courseQuizHistory)
  const dueReviewItems = dueReviews
    .map(review => ({ ...review, chapter: chapters.find(chapter => chapter.id === review.chapterId) }))
    .filter(review => review.chapter)
  const recommendation = getRecommendedChapter(chapters, courseQuizHistory, progress)
  const attemptCount = getQuizAttemptCount(courseQuizHistory)
  const averageMastery = attemptCount ? getAverageMastery(courseQuizHistory) : null
  const dailyPractice = getDailyPracticeSummary(quizHistory, dailyGoal)
  const updateDailyGoal = goal => {
    setDailyGoal(goal)
    try {
      localStorage.setItem(DAILY_PRACTICE_GOAL_KEY, String(goal))
      setGoalStorageWarning('')
    } catch {
      setGoalStorageWarning('Your goal could not be saved in this browser.')
    }
  }
  return <div className="content">
    <PageHeading eyebrow="YOUR LEARNING" title="Dashboard" text="Keep building momentum, one concept at a time." />
    <div className="stats-grid">
      <Stat label="Chapters completed" value={completed} total={`/ ${chapters.length}`} />
      <Stat label="Book progress" value={Math.round(completed / chapters.length * 100)} total="%" />
      <Stat label="Reviews due" value={dueReviews.length} total="" />
      <Stat label="Average mastery" value={averageMastery ?? '—'} total={averageMastery === null ? '' : '%'} />
    </div>
    <section className="panel daily-practice" aria-labelledby="daily-practice-title">
      <div className="daily-practice-top">
        <div>
          <span className="eyebrow">YOUR ROUTINE</span>
          <h3 id="daily-practice-title">Daily practice goal</h3>
          <p>{dailyPractice.remaining
            ? `${dailyPractice.remaining} more ${dailyPractice.remaining === 1 ? 'quiz' : 'quizzes'} to reach today's goal.`
            : 'Goal reached today. Nice work building your knowledge.'}</p>
          <small className="daily-practice-scope">Counts quizzes across all courses on this device.</small>
        </div>
        <div className="daily-practice-streak" aria-label={`${dailyPractice.streak} practice day streak`}>
          <Trophy size={17} aria-hidden="true" />
          <b>{dailyPractice.streak}</b>
          <small>day streak</small>
        </div>
      </div>
      <div className="daily-practice-progress" role="progressbar" aria-label="Daily quiz goal progress" aria-valuemin="0" aria-valuemax={dailyGoal} aria-valuenow={Math.min(dailyPractice.completed, dailyGoal)}>
        <div style={{ width: `${Math.min(dailyPractice.completed / dailyGoal, 1) * 100}%` }} />
      </div>
      <div className="daily-practice-controls">
        <span>{Math.min(dailyPractice.completed, dailyGoal)} of {dailyGoal} quizzes today</span>
        <div role="group" aria-label="Set daily quiz goal" className="daily-practice-options">
          {[1, 2, 3].map(goal => <button
            key={goal}
            type="button"
            className={dailyGoal === goal ? 'selected' : ''}
            aria-pressed={dailyGoal === goal}
            onClick={() => updateDailyGoal(goal)}
          >{goal} / day</button>)}
        </div>
      </div>
      {goalStorageWarning && <p className="daily-practice-warning" role="status">{goalStorageWarning}</p>}
    </section>
    <section className="panel next-step-card">
      <div>
        <span className="eyebrow">PERSONALIZED NEXT STEP</span>
        <h2>{recommendation?.title || 'You’re all caught up'}</h2>
        <p>{recommendation?.reason === 'review-due'
          ? `This chapter is due for spaced review. Your latest quiz mastery was ${recommendation.mastery}%.`
          : recommendation?.reason === 'needs-practice'
          ? `Your best quiz result is ${getChapterMastery(courseQuizHistory[recommendation.id])}%. Review this chapter, then try its quiz again.`
          : recommendation?.reason === 'not-started'
            ? 'Start this chapter to keep moving through your course.'
            : recommendation
              ? 'Revisit this chapter to keep your knowledge fresh.'
              : 'Complete a chapter quiz to get personalized practice recommendations.'}</p>
      </div>
      <div className="next-step-actions">
        {recommendation && <button
          className="primary"
          onClick={() => recommendation.reason === 'not-started'
            ? openChapter(recommendation.id)
            : openQuizChapter(recommendation.id)}
        >
          {recommendation.reason === 'not-started' ? 'Open chapter' : 'Review now'} <ChevronRight size={16} />
        </button>}
        <button className="secondary" onClick={() => downloadLearningReport(chapters, progress, courseQuizHistory)}>Export report</button>
      </div>
    </section>
    <section className="panel review-queue" aria-labelledby="review-queue-title">
      <div className="review-queue-heading">
        <div><span className="eyebrow">SPACED REVIEW</span><h3 id="review-queue-title">Reviews to do</h3></div>
        <span className="review-queue-count">{dueReviewItems.length} due</span>
      </div>
      {dueReviewItems.length
        ? <div className="review-queue-list">{dueReviewItems.map(review => (
          <button
            key={review.chapterId}
            className="review-queue-item"
            onClick={() => openQuizChapter(review.chapterId)}
          >
            <span><b>{review.chapter.title}</b><small>Latest quiz mastery: {review.mastery}%</small></span>
            <small className="review-queue-date">Due {new Date(review.dueAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</small>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        ))}</div>
        : <p className="review-queue-empty">No reviews are due. Take a chapter quiz to schedule your next review.</p>}
    </section>
    <section className="dashboard-grid">
      <div className="panel progress-panel">
        <div className="panel-head"><div><span className="eyebrow">COURSE</span><h3>Learning progress</h3></div></div>
        {chapters.map(chapter => {
          const mastery = getChapterMastery(courseQuizHistory[chapter.id])
          const isComplete = Boolean(progress[chapter.id])
          return (
            <button key={chapter.id} className="progress-row" onClick={() => openChapter(chapter.id)}>
              <span>{String(chapter.number).padStart(2, '0')}</span><b>{chapter.title}</b>
              <div className="track" role="progressbar" aria-label={`${chapter.title} ${isComplete ? 'completion' : 'quiz mastery'}`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={isComplete ? 100 : mastery}>
                <div style={{ width: `${isComplete ? 100 : mastery}%` }} />
              </div>
              <small>{isComplete ? 'Completed' : mastery ? `Mastery ${mastery}%` : 'Not tested'}</small>
            </button>
          )
        })}
      </div>
      <div className="panel streak-panel">
        <span className="eyebrow">COURSE MASTERY</span><h3>Keep improving</h3>
        <div className="progress-ring" style={{ '--pct': `${averageMastery ?? 0}%` }}><span>{averageMastery ?? 0}<small>%</small></span></div>
        <p>{attemptCount ? `${attemptCount} quiz ${attemptCount === 1 ? 'attempt' : 'attempts'} recorded on this device.` : 'Take a chapter quiz to start tracking mastery and get tailored practice.'}</p>
      </div>
    </section>
  </div>
}

function downloadLearningReport(chapters, progress, quizHistory) {
  const cell = value => {
    const text = String(value ?? '')
    const safeText = /^[=+\-@]/.test(text) ? `'${text}` : text
    return `"${safeText.replace(/"/g, '""')}"`
  }
  const rows = [
    ['Chapter', 'Completed', 'Best quiz score', 'Questions', 'Best mastery', 'Attempts', 'Last attempt', 'Next review due'],
    ...chapters.map(chapter => {
      const history = quizHistory[chapter.id]
      const attempts = history?.attempts || []
      const best = history?.bestScore
      return [
        chapter.title,
        progress[chapter.id] ? 'Yes' : 'No',
        best ?? '',
        history?.total ?? '',
        history ? `${getChapterMastery(history)}%` : '',
        attempts.length,
        attempts.at(-1)?.at || '',
        attempts.at(-1)?.dueAt || '',
      ]
    }),
  ]
  const blob = new Blob([`\uFEFF${rows.map(row => row.map(cell).join(',')).join('\r\n')}`], {
    type: 'text/csv;charset=utf-8',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `science-x-learning-report-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}

function Stat({ label, value, total }) {
  return <div className="stat"><span>{label}</span><strong>{value}<small>{total}</small></strong></div>
}

function TeacherPage() {
  const welcomeText = 'Hi! I’m your AI Teacher. Ask about any subject. I search all available question banks, assessments, and published course materials automatically.'
  const [messages, setMessages] = useState([
    { role: 'assistant', text: welcomeText }
  ])
  const [input, setInput] = useState('')
  const [mode, setMode] = useState('Beginner')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [materials, setMaterials] = useState([])
  const [materialsStatus, setMaterialsStatus] = useState('loading')
  const [materialsError, setMaterialsError] = useState('')
  const messagesEndRef = useRef(null)

  useEffect(() => {
    let active = true
    setMaterials([])
    setMaterialsStatus('loading')
    setMaterialsError('')
    const params = new URLSearchParams({ section: 'all' })
    fetch(`/api/content/items?${params}`, { credentials: 'same-origin' })
      .then(async response => {
        const result = await readApiJson(response)
        if (!response.ok) throw new Error(result.error || 'Could not load published course material.')
        return result.items
      })
      .then(items => {
        if (!active) return
        setMaterials(items)
        setMaterialsStatus('ready')
      })
      .catch(error => {
        if (active) {
          setMaterialsError(error.message)
          setMaterialsStatus('error')
        }
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages])

  const ask = () => {
    const question = input.trim()
    if (!question || materialsStatus === 'loading') return
    const selectedSubject = subjects.find(item => item.id === subjectFilter)
    const { text: answer, source } = getTeacherAnswer({
      question,
      subjectId: subjectFilter === 'all' ? undefined : subjectFilter,
      subjectName: selectedSubject?.name,
      materials: [...materials, ...builtInTeacherMaterials],
      chapters: [...curriculum.chapters, ...science2Chapters],
      mode,
    })
    const reference = {
      'saved course material': 'Published course material',
      'Science 1 textbook': 'Textbook chapter and page',
      'curated explanation': 'Study guide',
    }[source]
    setMessages(m => [...m, { role: 'user', text: question }, { role: 'assistant', text: answer, source: reference }])
    setInput('')
  }

  const guideName = subjectFilter === 'all'
    ? 'All Subjects Guide'
    : `${subjects.find(item => item.id === subjectFilter)?.name || 'Subject'} Guide`

  return <div className="content teacher-layout">
    <PageHeading eyebrow="PERSONAL AI TEACHER" title="Ask your teacher" text="Ask without choosing a subject. The teacher searches every local question bank, assessment, and published course MCQ, then matches the subject automatically." />
    <div className="chat-panel">
      <div className="chat-header">
        <span className="teacher-avatar"><Sparkles size={20} /></span>
        <div><strong>{guideName}</strong><small><i /> Automatic subject matching · local materials only</small></div>
        <Languages size={18} />
        <button className="icon-button" type="button" aria-label="Clear conversation" title="Clear conversation" onClick={() => setMessages([{ role: 'assistant', text: welcomeText }])}>
          <RotateCcw size={16} />
        </button>
      </div>
      <label className="teacher-subject-select">
        <span>Subject filter (optional)</span>
        <select value={subjectFilter} onChange={event => setSubjectFilter(event.target.value)}>
          <option value="all">Auto-detect across all subjects</option>
          {subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <div className="chat-modes">
        {['Beginner', 'Detailed', 'Quick revision'].map(m => <button key={m} className={mode === m ? 'active' : ''} onClick={() => setMode(m)}>{m}</button>)}
      </div>
      <div className="teacher-prompts" aria-label="Suggested questions">
        {['Explain a key idea', 'Help me solve a problem', 'Give me a quick revision'].map(prompt => (
          <button key={prompt} type="button" onClick={() => setInput(prompt)}>{prompt}</button>
        ))}
      </div>
      {materialsStatus === 'loading' && <p className="teacher-material-status" role="status">Loading published questions from every subject…</p>}
      {materialsStatus === 'error' && <p className="teacher-material-status error" role="status">Published course materials could not be loaded: {materialsError} Built-in banks and assessments remain available.</p>}
      <div className="messages" role="log" aria-label="Conversation">
        {messages.map((m, i) => <div key={i} className={`message ${m.role}`}>
          {m.role === 'assistant' && <span className="message-avatar"><Sparkles size={15} /></span>}
          <div className="message-body">
            <p>{m.text}</p>
            {m.source && <small className="message-source">Reference: {m.source}</small>}
          </div>
        </div>)}
        <div ref={messagesEndRef} className="messages-end" aria-hidden="true" />
      </div>
      <div className="chat-input">
        <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && ask()} placeholder="Ask a question from any subject..." />
        <button onClick={ask} aria-label="Send question" disabled={!input.trim() || materialsStatus === 'loading'}><Send size={18} /></button>
      </div>
    </div>
  </div>
}

function LabPage() {
  const [lab, setLab] = useState('orbit')
  const [zoom, setZoom] = useState(1)
  const [speed, setSpeed] = useState(1)
  const [distance, setDistance] = useState(65)
  const [gravityMass1, setGravityMass1] = useState(75)
  const [gravityMass2, setGravityMass2] = useState(80)
  const [gravityDistance, setGravityDistance] = useState(1)
  const [guided, setGuided] = useState(true)

  return <div className="content">
    <PageHeading eyebrow="INTERACTIVE LAB" title="Simulation Laboratory" text="Explore scientific ideas through visual, guided models." />
    <div className="lab-layout">
      <aside className="lab-tabs">
        {[
          ['gravity', 'Universal gravitation', Atom],
          ['orbit', 'Satellite orbit', Atom],
          ['lens', 'Convex lens', SunIcon],
          ['heat', 'Heat transfer', ThermometerIcon],
        ].map(([id, label, Icon]) => <button key={id} className={lab === id ? 'active' : ''} onClick={() => setLab(id)}><Icon size={19} /><span>{label}</span></button>)}
      </aside>
      <section className="lab-stage">
        <div className="lab-toolbar">
          <span>{lab === 'gravity' ? 'Universal Gravitation Model' : lab === 'orbit' ? 'Satellite Orbit Model' : lab === 'lens' ? 'Convex Lens Ray Diagram' : 'Heat Transfer Model'}</span>
          <div><button onClick={() => setZoom(v => Math.max(.8, v - .1))}><ZoomOut size={16} /></button><b>{Math.round(zoom * 100)}%</b><button onClick={() => setZoom(v => Math.min(1.6, v + .1))}><ZoomIn size={16} /></button></div>
        </div>
        {lab === 'gravity' && <GravityModel zoom={zoom} mass1={gravityMass1} mass2={gravityMass2} distance={gravityDistance} />}
        {lab === 'orbit' && <OrbitModel zoom={zoom} speed={speed} distance={distance} />}
        {lab === 'lens' && <LensModel zoom={zoom} distance={distance} />}
        {lab === 'heat' && <HeatModel zoom={zoom} />}
        <button className="reset" onClick={() => { setZoom(1); setSpeed(1); setDistance(65); setGravityMass1(75); setGravityMass2(80); setGravityDistance(1) }}><RotateCcw size={15} /> Reset</button>
      </section>
      <aside className="lab-controls">
        <label className="toggle-row"><span><b>Guided learning</b><small>Step-by-step hints</small></span><input type="checkbox" checked={guided} onChange={e => setGuided(e.target.checked)} /></label>
        {lab === 'gravity' && <>
          <Control label="Mahendra's mass (kg)" value={gravityMass1} min={20} max={150} onChange={setGravityMass1} />
          <Control label="Virat's mass (kg)" value={gravityMass2} min={20} max={150} onChange={setGravityMass2} />
          <Control label="Distance (m)" value={gravityDistance} min={1} max={10} onChange={setGravityDistance} />
        </>}
        {lab === 'orbit' && <>
          <Control label="Orbit speed" value={speed} min={.5} max={2} step={.1} onChange={setSpeed} />
          <Control label="Orbital height" value={distance} min={45} max={85} onChange={setDistance} />
        </>}
        {lab !== 'orbit' && lab !== 'gravity' && <Control label="Object distance" value={distance} min={45} max={85} onChange={setDistance} />}
        {guided && <div className="guided-card"><span>GUIDED STEP</span><p>{lab === 'gravity' ? 'Increase either mass to increase the force. Increase the distance and watch the force decrease rapidly because distance is squared.' : lab === 'orbit' ? 'Observe how tangential velocity and gravity together keep a satellite moving around Earth.' : lab === 'lens' ? 'Change the object distance and observe how a convex lens forms an image.' : 'Heat moves from the hotter object to the colder object until thermal equilibrium.'}</p></div>}
      </aside>
    </div>
  </div>
}

function GravityModel({ zoom, mass1, mass2, distance }) {
  const G = 6.67e-11
  const force = G * mass1 * mass2 / (distance * distance)
  const acceleration = force / mass1
  const velocityAfterOneSecond = acceleration
  const forceText = force.toExponential(3)
  const accelerationText = acceleration.toExponential(3)
  const spacing = 170 - distance * 8

  return (
    <div className="model-wrap gravity-model" style={{ transform: `scale(${zoom})` }}>
      <div className="gravity-stage">
        <div className="gravity-person person-a" style={{ left: `${spacing}px` }}>
          <span>MAHENDRA</span><b>{mass1} kg</b>
        </div>
        <div className="gravity-force-line">
          <span>← F</span><span>F →</span>
        </div>
        <div className="gravity-person person-b" style={{ right: `${spacing}px` }}>
          <span>VIRAT</span><b>{mass2} kg</b>
        </div>
      </div>
      <div className="gravity-results">
        <div><span>FORCE F</span><b>{forceText} N</b></div>
        <div><span>ACCELERATION</span><b>{accelerationText} m/s²</b></div>
        <div><span>SPEED AFTER 1 s</span><b>{velocityAfterOneSecond.toExponential(3)} m/s</b></div>
      </div>
      <p className="gravity-equation">F = Gm₁m₂/r² &nbsp; = &nbsp; {(G).toString()} × {mass1} × {mass2} ÷ {distance}²</p>
    </div>
  )
}

function OrbitModel({ zoom, speed, distance }) {
  return <div className="model-wrap" style={{ transform: `scale(${zoom})` }}>
    <div className="orbit-model" style={{ '--orbit': `${distance}%`, '--speed': `${12 / speed}s` }}>
      <div className="planet"><span>EARTH</span></div>
      <div className="orbit-ring"><div className="satellite"><span /></div></div>
    </div>
  </div>
}

function LensModel({ zoom, distance }) {
  return <div className="model-wrap lens-model" style={{ transform: `scale(${zoom})` }}>
    <div className="axis" />
    <div className="lens-shape" />
    <div className="object-arrow" style={{ left: `${100 - distance * .25}px` }} />
    <div className="ray ray-a" /><div className="ray ray-b" />
  </div>
}

function HeatModel({ zoom }) {
  return <div className="model-wrap heat-model" style={{ transform: `scale(${zoom})` }}>
    <div className="hot-object"><span>HOT</span><b>80°C</b></div>
    <div className="heat-arrows">→ → →</div>
    <div className="cold-object"><span>COLD</span><b>20°C</b></div>
  </div>
}

function Control({ label, value, min, max, step = 1, onChange }) {
  return <label className="control"><span><b>{label}</b><em>{value}</em></span><input type="range" value={value} min={min} max={max} step={step} onChange={e => onChange(Number(e.target.value))} /></label>
}

function QuizPage({ chapter, language, onQuizComplete }) {
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)
  const [responses, setResponses] = useState([])
  const [saveWarning, setSaveWarning] = useState('')
  const hasHindiQuiz = Boolean(chapter.quizHindi?.length)
  const hasMarathiQuiz = Boolean(chapter.questions?.length)
  const quizLanguage = language === 'Hindi' && hasHindiQuiz
    ? 'Hindi'
    : language === 'Marathi' && hasMarathiQuiz
      ? 'Marathi'
      : 'English'
  const sourceQuestions = quizLanguage === 'Hindi'
    ? chapter.quizHindi
    : quizLanguage === 'Marathi'
      ? chapter.questions.map((question, questionIndex, allQuestions) => [
        question.question,
        question.answer,
        ...allQuestions.filter((_, index) => index !== questionIndex).map(item => item.answer).slice(0, 3),
      ])
      : quizData[chapter.id] || quizData.gravitation
  const questions = useMemo(
    () => sourceQuestions.map(question => [question[0], ...shuffleAnswers(question.slice(1))]),
    [chapter.id, quizLanguage],
  )
  const q = questions[index]
  const nextReviewDays = getReviewIntervalDays(score, questions.length)

  const choose = (option) => {
    if (answer !== null) return
    setAnswer(option)
    setResponses(current => [...current.slice(0, index), option, ...current.slice(index + 1)])
    if (option === q[1]) setScore(v => v + 1)
  }
  const reset = () => {
    setIndex(0)
    setAnswer(null)
    setScore(0)
    setDone(false)
    setResponses([])
    setSaveWarning('')
  }
  const next = () => {
    if (index === questions.length - 1) {
      if (onQuizComplete?.(chapter.id, score, questions.length) === false) {
        setSaveWarning('Your result is available now, but could not be saved on this device.')
      }
      setDone(true)
    }
    else { setIndex(v => v + 1); setAnswer(null) }
  }

  return <div className="content">
    <PageHeading eyebrow={language === 'Hindi' ? 'मूल्यांकन' : 'ASSESSMENT'} title={language === 'Hindi' ? 'अध्याय अभ्यास' : 'Chapter Practice'} text={`${language === 'Hindi' ? 'अध्याय' : 'Chapter'} ${chapter.number}: ${localized(language, chapter.title, chapter.titleHindi)}`} />
    {language !== 'English' && quizLanguage === 'English' && <p className="language-availability-note" role="status">This chapter’s quiz is currently available in English. Your lesson language is unchanged.</p>}
    <div className="quiz-layout">
      <aside className="quiz-info"><span className="eyebrow">CURRENT TEST</span><h3>{chapter.title}</h3><div className="quiz-progress" role="progressbar" aria-label="Quiz progress" aria-valuemin="0" aria-valuemax={questions.length} aria-valuenow={done ? questions.length : index}>{questions.map((_, i) => <span key={i} className={i < index || done ? 'done' : i === index ? 'current' : ''} />)}</div><p>{done ? `${questions.length} of ${questions.length}` : `${index + 1} of ${questions.length}`} questions</p></aside>
      <section className="quiz-card">
        {done ? <>
          <div className="quiz-result">
            <span><Trophy size={32} /></span>
            <h2>{score === questions.length ? 'Excellent!' : 'Practice complete!'}</h2>
            <p>You scored <b>{score} / {questions.length}</b> · This attempt: <b>{Math.round(score / questions.length * 100)}%</b></p>
            <p>Next spaced review: <b>{nextReviewDays} {nextReviewDays === 1 ? 'day' : 'days'}</b>.</p>
            {saveWarning && <p className="quiz-save-warning" role="status">{saveWarning}</p>}
            <button className="primary" onClick={reset}>Try again <RotateCcw size={16} /></button>
          </div>
          <section className="quiz-review" aria-label="Answer review">
            <h3>Review your answers</h3>
            {questions.map((question, questionIndex) => {
              const isCorrect = responses[questionIndex] === question[1]
              return <article className={isCorrect ? 'correct' : 'incorrect'} key={`${questionIndex}-${question[0]}`}>
                <b>{questionIndex + 1}. {question[0]}</b>
                <span>Your answer: {responses[questionIndex] || 'Not answered'}</span>
                {!isCorrect && <span>Correct answer: {question[1]}</span>}
              </article>
            })}
          </section>
        </> :
          <>
            <span className="question-count">QUESTION {index + 1}</span>
            <h2>{q[0]}</h2>
            <div className="answers">{q.slice(1).map(option => {
              const selected = answer === option
              const correct = answer !== null && option === q[1]
              return <button key={option} className={`${selected ? 'selected' : ''} ${correct ? 'correct' : ''}`} onClick={() => choose(option)}><span>{option}</span>{correct && <Check size={17} />}</button>
            })}</div>
            {answer !== null && <div className={`answer-note ${answer === q[1] ? 'right' : 'wrong'}`}><b>{answer === q[1] ? 'Correct!' : 'Not quite.'}</b> The answer is <strong>{q[1]}</strong>.</div>}
            <div className="quiz-footer"><span>Score: {score}</span><button className="primary" disabled={answer === null} onClick={next}>{index === questions.length - 1 ? 'Finish quiz' : 'Next question'} <ChevronRight size={16} /></button></div>
          </>}
      </section>
    </div>
  </div>
}

function QuestionBankPage({ chapter, openChapter, language }) {
  const [filter, setFilter] = useState('All')
  const [search, setSearch] = useState('')
  const englishOrMarathiQuestions = chapter.id === 'gravitation'
    ? gravitationQuestions
    : chapter.questions || []
  const questions = language === 'Hindi' && chapter.questionsHindi?.length
    ? chapter.questionsHindi
    : englishOrMarathiQuestions
  const query = search.trim().toLowerCase()
  const visibleQuestions = questions.filter(question =>
    (filter === 'All' || question.type === filter) &&
    (!query || `${question.section} ${question.question} ${question.answer}`.toLowerCase().includes(query))
  )

  return <div className="content question-bank">
    <PageHeading
      eyebrow="WORKED PRACTICE"
      title={`${localized(language, chapter.title, chapter.titleHindi)} ${language === 'Hindi' ? 'प्रश्न बैंक' : 'Question Bank'}`}
      text={language === 'Hindi'
        ? 'अध्याय की मुख्य अवधारणाओं पर चरणबद्ध उत्तर और व्याख्या।'
        : 'Original practice covering the chapter’s core ideas, with step-by-step answers and explanations.'}
    />
    {language === 'Hindi' && <p className="language-availability-note" role="status">This chapter’s worked question bank is currently available in English.</p>}
    {questions.length > 0 ? <>
      <div className="question-bank-tools">
        <label className="inline-search">
          <Search size={18} />
          <input
            aria-label="Search question bank"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Search questions and answers..."
          />
        </label>
        <div className="question-filters" aria-label="Filter questions">
          {['All', 'Concepts', 'Calculation', 'Project'].map(type => (
            <button key={type} className={filter === type ? 'active' : ''} onClick={() => setFilter(type)}>
              {type}
            </button>
          ))}
        </div>
        <span className="question-bank-count">{visibleQuestions.length} of {questions.length} questions</span>
      </div>
      <div className="question-bank-list">
        {visibleQuestions.map((question, index) => (
          <details className="bank-question" key={question.id || `${chapter.id}-${index}`}>
            <summary>
              <span className="bank-question-number">{String(index + 1).padStart(2, '0')}</span>
              <span className="bank-question-heading">
                <small>{question.practiceSet ? `Original Practice ${question.practiceSet} · ` : ''}{question.section} · {question.type}</small>
                <strong>{question.question}</strong>
              </span>
              <ChevronRight className="bank-question-chevron" size={18} />
            </summary>
            <div className="bank-solution">
              <h3>Worked solution</h3>
              <ol>{question.steps.map(step => <li key={step}>{step}</li>)}</ol>
              <div className="bank-answer"><b>Answer</b><p>{question.answer}</p></div>
              <p className="bank-explanation"><b>Why:</b> {question.explanation}</p>
            </div>
          </details>
        ))}
        {visibleQuestions.length === 0 && <p className="question-bank-empty">No questions match this search. Try another word or choose a different filter.</p>}
      </div>
    </> : <section className="question-bank-coming">
      <h2>This chapter’s worked bank is coming next.</h2>
      <p>The first completed bank is for Gravitation. Choose it to practise its exercise topics with worked solutions.</p>
      <button className="primary" onClick={() => openChapter('gravitation')}>Open Gravitation <ChevronRight size={16} /></button>
    </section>}
  </div>
}

function readCommunityImage(file) {
  if (!file) return Promise.resolve(null)
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || !file.size || file.size > 2 * 1024 * 1024) {
    return Promise.reject(new Error('Choose a JPEG, PNG, or WebP image under 2 MB.'))
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('The image could not be read.'))
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('The image could not be read.'))
        return
      }
      const separator = reader.result.indexOf(',')
      resolve({
        contentType: file.type,
        data: reader.result.slice(separator + 1),
        name: file.name,
      })
    }
    reader.readAsDataURL(file)
  })
}

function CommunityAnswerComposer({ onSubmit, busy }) {
  const [text, setText] = useState('')
  const [videoUrl, setVideoUrl] = useState('')
  const [image, setImage] = useState(null)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      await onSubmit({ text, videoUrl, image })
      setText('')
      setVideoUrl('')
      setImage(null)
    } catch (submitError) {
      setError(submitError.message)
    }
  }
  async function selectImage(event) {
    try {
      setImage(await readCommunityImage(event.target.files?.[0]))
      setError('')
    } catch (imageError) {
      setError(imageError.message)
    }
  }
  return <form className="community-compose community-answer-compose" onSubmit={submit}>
    <label>Solution text <textarea value={text} onChange={event => setText(event.target.value)} maxLength={5000} rows={3} placeholder="Explain the steps or key idea..." /></label>
    <label>Video solution link <input type="url" value={videoUrl} onChange={event => setVideoUrl(event.target.value)} maxLength={2048} placeholder="https://youtu.be/... (YouTube or Vimeo)" /></label>
    <label className="community-file-field">Solution image <input key={image?.name || 'empty'} type="file" accept="image/jpeg,image/png,image/webp" onChange={selectImage} /></label>
    {image && <div className="community-selected-file"><span>{image.name}</span><button type="button" className="secondary" onClick={() => setImage(null)}>Remove image</button></div>}
    {error && <p className="community-error" role="alert">{error}</p>}
    <button className="primary" type="submit" disabled={busy || (!text.trim() && !videoUrl.trim() && !image)}>
      {busy ? 'Posting solution…' : 'Post solution'} <Send size={15} />
    </button>
  </form>
}

function CommunityQuestionCard({ question, account, canModerate, verifiedBank, onAnswer, onVerify, onDelete, busyAnswerId }) {
  const [showAnswerForm, setShowAnswerForm] = useState(false)
  const isOwner = account.id === question.authorId
  const canDeleteQuestion = isOwner || canModerate
  return <article className="community-question-card">
    <div className="community-question-meta">
      <span className="community-subject-pill">{question.subjectName}</span>
      <span>Asked by {question.authorName} ({question.authorRole}) · {new Date(question.createdAt).toLocaleString()}</span>
      {question.verified
        ? <span className="community-verified">Verified by {question.verifiedByName || 'educator'}</span>
        : <span className="community-pending">Not yet verified</span>}
      {canDeleteQuestion && <button className="community-delete" type="button" onClick={() => onDelete('question', question.id)}>Remove</button>}
    </div>
    <div className="community-question-body">
      {question.text ? <p>{question.text}</p> : <p className="community-image-caption">Question shared as an image</p>}
      {question.imageUrl && <img className="community-attachment" src={question.imageUrl} alt={`Question attachment shared by ${question.authorName}`} loading="lazy" />}
    </div>
    <div className="community-answers">
      <h3>{verifiedBank ? 'Verified solution' : `Solutions (${question.answers.length})`}</h3>
      {question.answers.map(answer => {
        const canDeleteAnswer = account.id === answer.authorId || canModerate
        return <article className="community-answer" key={answer.id}>
          <div className="community-answer-meta">
            <b>{answer.authorName}</b><span>{answer.authorRole}</span>
            <time dateTime={new Date(answer.createdAt).toISOString()}>{new Date(answer.createdAt).toLocaleString()}</time>
            {answer.verified
              ? <span className="community-verified">Verified by {answer.verifiedByName || 'educator'}</span>
              : <span className="community-pending">Unverified solution</span>}
            {canDeleteAnswer && <button className="community-delete" type="button" onClick={() => onDelete('answer', answer.id)}>Remove</button>}
          </div>
          {answer.text && <p>{answer.text}</p>}
          {answer.imageUrl && <img className="community-attachment" src={answer.imageUrl} alt={`Solution image shared by ${answer.authorName}`} loading="lazy" />}
          {answer.videoUrl && <a className="community-video-link" href={answer.videoUrl} target="_blank" rel="noopener noreferrer">Watch video solution <ChevronRight size={15} /></a>}
          {canModerate && !answer.verified && <button className="secondary community-verify" type="button" onClick={() => onVerify(answer.id)}>Verify question and solution for bank</button>}
        </article>
      })}
      {!verifiedBank && <div className="community-answer-actions">
        <button className="secondary" type="button" onClick={() => setShowAnswerForm(value => !value)}>
          {showAnswerForm ? 'Cancel solution' : 'Share a solution'}
        </button>
      </div>}
      {showAnswerForm && !verifiedBank && <CommunityAnswerComposer
        onSubmit={details => onAnswer(question.id, details)}
        busy={busyAnswerId === question.id}
      />}
    </div>
  </article>
}

function CommunityPage({ account }) {
  const [tab, setTab] = useState('questions')
  const [questions, setQuestions] = useState([])
  const [verifiedQuestions, setVerifiedQuestions] = useState([])
  const [loadingByTab, setLoadingByTab] = useState({ questions: true, bank: false })
  const [loadingMoreByTab, setLoadingMoreByTab] = useState({ questions: false, bank: false })
  const [pageByTab, setPageByTab] = useState({ questions: 1, bank: 1 })
  const [hasMoreByTab, setHasMoreByTab] = useState({ questions: false, bank: false })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [loadErrors, setLoadErrors] = useState({ questions: '', bank: '' })
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [questionSubject, setQuestionSubject] = useState('science1')
  const [questionText, setQuestionText] = useState('')
  const [questionImage, setQuestionImage] = useState(null)
  const [questionImageError, setQuestionImageError] = useState('')
  const canModerate = ['teacher', 'admin'].includes(account.role)
  const loadVersions = useRef({ questions: 0, bank: 0 })

  const load = useCallback(async (target, requestedPage = 1, append = false) => {
    const requestVersion = ++loadVersions.current[target]
    if (append) {
      setLoadingMoreByTab(current => ({ ...current, [target]: true }))
    } else {
      setLoadingByTab(current => ({ ...current, [target]: true }))
      setLoadingMoreByTab(current => ({ ...current, [target]: false }))
    }
    setLoadErrors(current => ({ ...current, [target]: '' }))
    try {
      const view = target === 'bank' ? '&view=bank' : ''
      const response = await fetch(`/api/course-content?action=community${view}&page=${requestedPage}`, { credentials: 'same-origin' })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not load community questions.')
      if (requestVersion !== loadVersions.current[target]) return
      const update = target === 'bank' ? setVerifiedQuestions : setQuestions
      update(current => append ? [...current, ...(result.questions || []).filter(question => !current.some(item => item.id === question.id))] : result.questions || [])
      setPageByTab(current => ({ ...current, [target]: requestedPage }))
      setHasMoreByTab(current => ({ ...current, [target]: Boolean(result.hasMore) }))
    } catch (loadError) {
      if (requestVersion === loadVersions.current[target]) {
        setLoadErrors(current => ({ ...current, [target]: loadError.message }))
      }
    } finally {
      if (requestVersion === loadVersions.current[target]) {
        if (append) setLoadingMoreByTab(current => ({ ...current, [target]: false }))
        else setLoadingByTab(current => ({ ...current, [target]: false }))
      }
    }
  }, [])

  useEffect(() => {
    setPageByTab(current => ({ ...current, [tab]: 1 }))
    setHasMoreByTab(current => ({ ...current, [tab]: false }))
    void load(tab, 1)
  }, [load, tab])

  async function postQuestion(event) {
    event.preventDefault()
    setBusy('question')
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/course-content?action=community', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'question',
          subjectId: questionSubject,
          text: questionText,
          image: questionImage ? { contentType: questionImage.contentType, data: questionImage.data } : null,
        }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not post your question.')
      setQuestionText('')
      setQuestionImage(null)
      setNotice('Your question is live. Everyone has been notified. A teacher or administrator must verify a solution before it enters the Question Bank.')
      await load('questions', 1)
    } catch (postError) {
      setError(postError.message)
    } finally {
      setBusy('')
    }
  }

  async function postAnswer(questionId, details) {
    setBusy(questionId)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/course-content?action=community', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'answer',
          questionId,
          text: details.text,
          videoUrl: details.videoUrl,
          image: details.image ? { contentType: details.image.contentType, data: details.image.data } : null,
        }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not post your solution.')
      setNotice('Solution posted. A teacher or administrator can verify it for the Question Bank.')
      await load('questions', 1)
    } finally {
      setBusy('')
    }
  }

  async function verifyAnswer(answerId) {
    setBusy(answerId)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/course-content?action=community', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answerId }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || 'Could not verify this solution.')
      setNotice('Question and solution verified and added to the all-subject Question Bank.')
      await load(tab, 1)
    } catch (verifyError) {
      setError(verifyError.message)
    } finally {
      setBusy('')
    }
  }

  async function removeItem(kind, id) {
    if (!window.confirm(`Remove this ${kind} and its attached content?`)) return
    setBusy(id)
    setError('')
    try {
      const response = await fetch('/api/course-content?action=community', {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, id }),
      })
      const result = await readApiJson(response)
      if (!response.ok) throw new Error(result.error || `Could not remove this ${kind}.`)
      setNotice(`${kind === 'question' ? 'Question and its solutions' : 'Solution'} removed.`)
      await load(tab, 1)
    } catch (removeError) {
      setError(removeError.message)
    } finally {
      setBusy('')
    }
  }

  async function selectQuestionImage(event) {
    try {
      setQuestionImage(await readCommunityImage(event.target.files?.[0]))
      setQuestionImageError('')
    } catch (imageError) {
      setQuestionImageError(imageError.message)
    }
  }

  const source = tab === 'bank' ? verifiedQuestions : questions
  const loading = loadingByTab[tab]
  const loadingMore = loadingMoreByTab[tab]
  const hasMore = hasMoreByTab[tab]
  const page = pageByTab[tab]
  const query = search.trim().toLowerCase()
  const visibleQuestions = source.filter(question =>
    (subjectFilter === 'all' || question.subjectId === subjectFilter) &&
    (!query || `${question.subjectName} ${question.text} ${question.answers.map(answer => answer.text).join(' ')}`.toLowerCase().includes(query))
  )

  return <div className="content community-page">
    <PageHeading eyebrow="LEARN TOGETHER" title="Community Q&A" text="Ask questions across subjects and learn from other students and educators." />
    <div className="community-tabs" role="group" aria-label="Community sections">
      <button type="button" aria-pressed={tab === 'questions'} className={tab === 'questions' ? 'active' : ''} onClick={() => setTab('questions')}>Questions & solutions</button>
      <button type="button" aria-pressed={tab === 'bank'} className={tab === 'bank' ? 'active' : ''} onClick={() => setTab('bank')}>Verified all-subject bank</button>
    </div>
    {notice && <p className="community-notice" role="status">{notice}</p>}
    {(error || loadErrors[tab]) && <p className="community-error" role="alert">{error || loadErrors[tab]}</p>}
    {tab === 'questions' && <section className="panel community-question-form">
      <div><span className="eyebrow">ASK THE COMMUNITY</span><h2>Post a question</h2><p>Questions appear immediately. Use text, an image, or both. Please don’t include personal or sensitive information.</p></div>
      <form className="community-compose" onSubmit={postQuestion}>
        <label>Subject
          <select value={questionSubject} onChange={event => setQuestionSubject(event.target.value)}>
            {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
        </label>
        <label>Your question
          <textarea value={questionText} onChange={event => setQuestionText(event.target.value)} maxLength={3000} rows={4} required={!questionImage} placeholder="Describe what you’re trying to understand..." />
        </label>
        <label className="community-file-field">Question image
          <input key={questionImage?.name || 'empty'} type="file" accept="image/jpeg,image/png,image/webp" onChange={selectQuestionImage} />
          <small>JPEG, PNG or WebP · up to 2 MB</small>
        </label>
        {questionImage && <div className="community-selected-file"><span>{questionImage.name}</span><button type="button" className="secondary" onClick={() => setQuestionImage(null)}>Remove image</button></div>}
        {questionImageError && <p className="community-error" role="alert">{questionImageError}</p>}
        <button className="primary" type="submit" disabled={busy === 'question' || (!questionText.trim() && !questionImage)}>
          {busy === 'question' ? 'Posting…' : 'Post question and notify everyone'} <Send size={15} />
        </button>
      </form>
    </section>}
    <div className="community-tools">
      <label>Filter by subject
        <select value={subjectFilter} onChange={event => setSubjectFilter(event.target.value)}>
          <option value="all">All subjects</option>
          {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
      </label>
      <label>Search questions and solutions
        <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search..." />
      </label>
    </div>
    {loading && <p className="community-empty" role="status">Loading questions…</p>}
    {!loading && visibleQuestions.length > 0 && <div className="community-list">
      {visibleQuestions.map(question => <CommunityQuestionCard
        key={question.id}
        question={question}
        account={account}
        canModerate={canModerate}
        verifiedBank={tab === 'bank'}
        onAnswer={postAnswer}
        onVerify={verifyAnswer}
        onDelete={removeItem}
        busyAnswerId={busy}
      />)}
    </div>}
    {!loading && hasMore && <button className="secondary community-load-more" type="button" disabled={loadingMore} onClick={() => void load(tab, page + 1, true)}>
      {loadingMore ? 'Loading more…' : 'Load more'}
    </button>}
    {!loading && !visibleQuestions.length && <p className="community-empty">
      {tab === 'bank' ? 'No verified solutions yet. Educators can verify community solutions to add them here.' : 'No questions match this filter yet. Be the first to ask.'}
    </p>}
  </div>
}

function RevisionPage({ chapters, openChapter, language, setLanguage }) {
  const hasHindiNotes = chapters.some(chapter => chapter.objectivesHindi?.length)
  const marathiRevision = chapters.some(chapter => chapter.id?.startsWith('marathi-'))
  return <div className="content">
    <PageHeading
      eyebrow={language === 'Hindi' ? 'त्वरित पुनरावृत्ति' : 'QUICK REVISION'}
      title={language === 'Hindi' ? 'पुनरावृत्ति नोट्स' : 'Revision Notes'}
      text={language === 'Hindi' ? 'सभी अध्यायों के मुख्य उद्देश्यों को दोहराएँ।' : 'Review the key objectives for all ten chapters.'}
    />
    <label className="science2-quiz-language">
      <Languages size={16} />
      <span>{language === 'Hindi' ? 'पुनरावृत्ति की भाषा' : 'Revision language'}</span>
      <select value={language} onChange={event => setLanguage(event.target.value)} aria-label="Revision language">
        <option>{marathiRevision ? 'Marathi' : 'English'}</option>
        <option>Hindi</option>
      </select>
    </label>
    {language === 'Hindi' && !hasHindiNotes && <p className="language-availability-note" role="status">Hindi revision notes are not available for this subject yet.</p>}
    <div className="revision-grid">
      {chapters.map(c => <article key={c.id} className="revision-card">
        <span style={{ color: c.accent }}>{language === 'Hindi' ? 'अध्याय' : 'CHAPTER'} {String(c.number).padStart(2, '0')}</span>
        <h3>{language === 'Hindi' ? c.titleHindi || c.title : c.title}</h3>
        <ul>{(language === 'Hindi' ? c.objectivesHindi || c.objectives : c.objectives).slice(0, 3).map(o => <li key={o}><Check size={14} /> {o}</li>)}</ul>
        <button onClick={() => openChapter(c.id)}>{language === 'Hindi' ? 'अध्याय खोलें' : 'Open revision'} <ChevronRight size={15} /></button>
      </article>)}
    </div>
  </div>
}

export default App
