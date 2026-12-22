import { useEffect, useMemo, useState } from 'react'
import { BookOpen, Check, ChevronRight, Languages, Volume2 } from 'lucide-react'
import { getReviewIntervalDays } from './learningInsights.mjs'
import { shuffleAnswers } from './quizUtils.mjs'

const text = (language, english, hindi) => language === 'Hindi' ? hindi : english

export default function Science2ChapterPage({
  chapter,
  chapters,
  complete,
  canSaveProgress,
  onComplete,
  openChapter,
  openSection,
  navigate,
  language,
  setLanguage,
  initialPageIndex = 0,
  onPageChange,
}) {
  const [tab, setTab] = useState('visual')
  const [pageIndex, setPageIndex] = useState(initialPageIndex)
  const [topicIndex, setTopicIndex] = useState(0)
  const [answerVisible, setAnswerVisible] = useState(false)
  const source = chapter.pages[pageIndex]
  const topic = chapter.topics[topicIndex]
  const sourcePdf = language === 'Hindi' ? '/resource/science2hindi.pdf' : '/resource/science2.pdf'
  const nextChapter = chapters[chapter.number]

  useEffect(() => {
    setTopicIndex(0)
    setAnswerVisible(false)
    setTab('visual')
  }, [chapter.id])

  useEffect(() => onPageChange(chapter.id, pageIndex), [chapter.id, pageIndex, onPageChange])

  const selectTopic = (nextIndex) => {
    setTopicIndex(nextIndex)
    setAnswerVisible(false)
  }

  const speakTopic = () => {
    if (!('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(
      `${text(language, topic.title, topic.titleHindi)}. ${text(language, topic.explanation, topic.explanationHindi)}`
    )
    utterance.lang = language === 'Hindi' ? 'hi-IN' : 'en-IN'
    utterance.rate = 0.85
    window.speechSynthesis.speak(utterance)
  }

  return (
    <div className="content chapter-layout science2-chapter">
      <aside className="chapter-sidebar">
        <button className="back-library" onClick={() => navigate('library')}>
          {text(language, '← All subjects', '← सभी विषय')}
        </button>
        <span className="chapter-kicker">
          {text(language, 'CHAPTER', 'अध्याय')} {String(chapter.number).padStart(2, '0')}
        </span>
        <h2>{text(language, chapter.title, chapter.titleHindi)}</h2>
        <label className="science2-language">
          <Languages size={16} />
          <span>{text(language, 'Lesson language', 'पाठ की भाषा')}</span>
          <select value={language} onChange={event => setLanguage(event.target.value)} aria-label="Lesson language">
            <option>English</option>
            <option>Hindi</option>
          </select>
        </label>
        <div className="chapter-tabs">
          {['visual', 'concepts', 'learn', 'overview', 'source'].map(item => (
            <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>
              {text(language, {
                visual: 'Picture Pages',
                concepts: 'Concepts',
                learn: 'Learn',
                overview: 'Overview',
                source: 'PDF Source',
              }[item], {
                visual: 'चित्र पृष्ठ',
                concepts: 'अवधारणाएँ',
                learn: 'अध्ययन',
                overview: 'अवलोकन',
                source: 'PDF पुस्तक',
              }[item])}
            </button>
          ))}
        </div>
        <div className="chapter-pages">
          {chapter.pages.map((page, index) => (
            <button
              key={page.pdfPage}
              className={pageIndex === index ? 'active' : ''}
              onClick={() => {
                setPageIndex(index)
                setTab('source')
              }}
            >
              <span>{index + 1}</span>
              <b>{text(language, `Book page ${page.bookPage}`, `पुस्तक पृष्ठ ${page.bookPage}`)}</b>
            </button>
          ))}
        </div>
      </aside>

      <article className="lesson">
        {tab === 'visual' && (
          <div className="science2-visual">
            <div className="visual-top">
              <span>{chapter.number}. {text(language, chapter.title, chapter.titleHindi)}</span>
              <div>{topicIndex + 1} / {chapter.topics.length}</div>
            </div>
            <h1>{text(language, topic.title, topic.titleHindi)}</h1>
            <p className="science2-visual-intro">
              {text(language, chapter.subtitle, chapter.subtitleHindi)}
            </p>
            <div className="science2-flow" aria-label={text(language, 'Concept flow', 'अवधारणा क्रम')}>
              {(language === 'Hindi' ? topic.flowHindi : topic.flow).map((step, index) => (
                <div className="science2-flow-item" key={step}>
                  <span className="science2-flow-step" title={text(language, topic.explanation, topic.explanationHindi)}>
                    <small>{index + 1}</small>{step}
                  </span>
                  {index < topic.flow.length - 1 && <ChevronRight className="science2-flow-arrow" size={22} aria-hidden="true" />}
                </div>
              ))}
            </div>
            <section className="science2-explanation">
              <span className="hand-note">{text(language, 'Let us understand!', 'आइए समझें!')}</span>
              <p>{text(language, topic.explanation, topic.explanationHindi)}</p>
              <button className="secondary" onClick={speakTopic}>
                <Volume2 size={16} /> {text(language, 'Listen', 'सुनें')}
              </button>
            </section>
            <section className="science2-check">
              <b>{text(language, 'Quick check', 'त्वरित जाँच')}</b>
              <p>{text(language, topic.question, topic.questionHindi)}</p>
              {answerVisible
                ? <p className="science2-answer"><Check size={16} /> {text(language, topic.answer, topic.answerHindi)}</p>
                : <button className="text-button" onClick={() => setAnswerVisible(true)}>
                  {text(language, 'Show answer', 'उत्तर देखें')} <ChevronRight size={15} />
                </button>}
            </section>
            <div className="visual-nav">
              <button className="secondary" disabled={topicIndex === 0} onClick={() => selectTopic(topicIndex - 1)}>
                {text(language, '← Previous concept', '← पिछली अवधारणा')}
              </button>
              <div className="page-dots">
                {chapter.topics.map((item, index) => (
                  <button
                    key={item.title}
                    aria-label={`${text(language, 'Open concept', 'अवधारणा खोलें')} ${index + 1}`}
                    className={index === topicIndex ? 'active' : ''}
                    onClick={() => selectTopic(index)}
                  />
                ))}
              </div>
              <button className="primary" disabled={topicIndex === chapter.topics.length - 1} onClick={() => selectTopic(topicIndex + 1)}>
                {text(language, 'Next concept →', 'अगली अवधारणा →')}
              </button>
            </div>
          </div>
        )}

        {tab === 'concepts' && (
          <section className="science2-concepts">
            <div className="lesson-meta"><span>{text(language, 'CHAPTER CONCEPTS', 'अध्याय की अवधारणाएँ')}</span></div>
            <h1>{text(language, chapter.title, chapter.titleHindi)}</h1>
            <p className="overview-intro">{text(language, 'Hover over a concept or open it to read an explanation.', 'अवधारणा पर संकेत रखें या उसे खोलकर व्याख्या पढ़ें।')}</p>
            {chapter.topics.map((item, index) => (
              <details className="science2-concept-card" key={item.title} title={text(language, item.explanation, item.explanationHindi)}>
                <summary><span>{String(index + 1).padStart(2, '0')}</span>{text(language, item.title, item.titleHindi)}</summary>
                <p>{text(language, item.explanation, item.explanationHindi)}</p>
              </details>
            ))}
          </section>
        )}

        {tab === 'learn' && (
          <section className="science2-learn">
            <div className="lesson-meta">
              <span>{text(language, `STANDARD X SCIENCE · CHAPTER ${String(chapter.number).padStart(2, '0')}`, `कक्षा 10 विज्ञान · अध्याय ${chapter.number}`)}</span>
              <span>{complete ? text(language, 'CHAPTER COMPLETED', 'अध्याय पूरा') : text(language, 'ORIGINAL BILINGUAL TEXTBOOK', 'मूल द्विभाषी पाठ्यपुस्तक')}</span>
            </div>
            <h1>{text(language, chapter.title, chapter.titleHindi)}</h1>
            <section className="reader-progress-card">
              <div className="reader-progress-heading">
                <span>{text(language, 'SOURCE BOOK PAGE', 'पुस्तक का पृष्ठ')}</span>
                <strong>{source.bookPage} / 120</strong>
              </div>
              <div className="reader-progress-track" role="progressbar" aria-valuemin={1} aria-valuemax={120} aria-valuenow={source.bookPage}>
                <span style={{ width: `${(source.bookPage / 120) * 100}%` }} />
              </div>
            </section>
            <div className="lead-note">
              <BookOpen size={18} />
              <div>
                <b>{text(language, 'Chapter summary', 'अध्याय सारांश')}</b>
                <p>{text(language, chapter.summary, chapter.summaryHindi)}</p>
              </div>
            </div>
            <div className="science2-pdf-inline">
              <h2>{text(language, `Read the textbook · page ${source.bookPage}`, `पाठ्यपुस्तक पढ़ें · पृष्ठ ${source.bookPage}`)}</h2>
              <iframe
                src={`${sourcePdf}#page=${source.pdfPage}`}
                title={text(language, `Science 2 textbook page ${source.bookPage}`, `विज्ञान 2 पाठ्यपुस्तक पृष्ठ ${source.bookPage}`)}
              />
            </div>
            <div className="lesson-footer">
              <button className="secondary" disabled={pageIndex === 0} onClick={() => setPageIndex(index => index - 1)}>
                {text(language, '← Previous book page', '← पिछला पुस्तक पृष्ठ')}
              </button>
              {pageIndex < chapter.pages.length - 1
                ? <button className="primary" onClick={() => setPageIndex(index => index + 1)}>
                  {text(language, 'Next book page', 'अगला पुस्तक पृष्ठ')} <ChevronRight size={16} />
                </button>
                : <button className="primary" onClick={onComplete}>
                  {complete
                    ? <><Check size={16} /> {text(language, 'Completed', 'पूरा')}</>
                    : canSaveProgress
                      ? text(language, 'Mark chapter complete', 'अध्याय पूरा करें')
                      : text(language, 'Sign in to save progress', 'प्रगति सहेजने के लिए साइन इन करें')}
                </button>}
            </div>
          </section>
        )}

        {tab === 'overview' && (
          <section className="science2-overview">
            <div className="lesson-meta"><span>{text(language, 'CHAPTER OVERVIEW', 'अध्याय का अवलोकन')}</span></div>
            <h1>{text(language, chapter.title, chapter.titleHindi)}</h1>
            <p className="overview-intro">{text(language, chapter.summary, chapter.summaryHindi)}</p>
            <h3>{text(language, 'What you will learn', 'आप क्या सीखेंगे')}</h3>
            <div className="objective-list">
              {(language === 'Hindi' ? chapter.objectivesHindi : chapter.objectives).map((objective, index) => (
                <div key={objective}><span>{index + 1}</span><p>{objective}</p></div>
              ))}
            </div>
            <h3>{text(language, 'Practice this chapter', 'इस अध्याय का अभ्यास करें')}</h3>
            <div className="overview-actions">
              <button className="secondary" onClick={() => openSection('quiz')}>{text(language, 'Take a quiz', 'प्रश्नोत्तरी दें')} <ChevronRight size={16} /></button>
              <button className="secondary" onClick={() => openSection('teacher')}>{text(language, 'Ask AI teacher', 'AI शिक्षक से पूछें')} <ChevronRight size={16} /></button>
            </div>
          </section>
        )}

        {tab === 'source' && (
          <div className="pdf-panel">
            <h1>{text(language, `Science 2 · Book page ${source.bookPage}`, `विज्ञान 2 · पुस्तक पृष्ठ ${source.bookPage}`)}</h1>
            <iframe src={`${sourcePdf}#page=${source.pdfPage}`} title={text(language, 'Science 2 original textbook PDF', 'विज्ञान 2 की मूल पाठ्यपुस्तक PDF')} />
          </div>
        )}

        {nextChapter && (
          <button className="next-chapter" onClick={() => openChapter(nextChapter.id)}>
            {text(language, 'Next chapter', 'अगला अध्याय')}: {text(language, nextChapter.title, nextChapter.titleHindi)} <ChevronRight size={16} />
          </button>
        )}
      </article>
    </div>
  )
}

export function Science2QuizPage({ chapter, language, setLanguage, onQuizComplete }) {
  const [index, setIndex] = useState(0)
  const [answer, setAnswer] = useState(null)
  const [score, setScore] = useState(0)
  const [done, setDone] = useState(false)
  const [responses, setResponses] = useState([])
  const [saveWarning, setSaveWarning] = useState('')
  const optionsByQuestion = useMemo(() => chapter.topics.map(topic => ({
    English: shuffleAnswers([topic.answer, ...topic.distractors]),
    Hindi: shuffleAnswers([topic.answerHindi, ...topic.distractorsHindi]),
  })), [chapter.id])
  const question = chapter.topics[index]
  const options = optionsByQuestion[index][language === 'Hindi' ? 'Hindi' : 'English']
  const correct = language === 'Hindi' ? question.answerHindi : question.answer
  const nextReviewDays = getReviewIntervalDays(score, chapter.topics.length)

  const choose = option => {
    if (answer !== null) return
    setAnswer(option)
    setResponses(current => [...current.slice(0, index), option, ...current.slice(index + 1)])
    if (option === correct) setScore(value => value + 1)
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
    if (index === chapter.topics.length - 1) {
      if (onQuizComplete?.(chapter.id, score, chapter.topics.length) === false) {
        setSaveWarning(text(language, 'Your result is available now, but could not be saved on this device.', 'आपका परिणाम उपलब्ध है, लेकिन इस उपकरण पर सहेजा नहीं जा सका।'))
      }
      setDone(true)
    }
    else {
      setIndex(value => value + 1)
      setAnswer(null)
    }
  }

  return (
    <div className="content">
      <PageHeading
        eyebrow={text(language, 'ASSESSMENT', 'मूल्यांकन')}
        title={text(language, 'Chapter Practice', 'अध्याय अभ्यास')}
        text={`${text(language, `Chapter ${chapter.number}: ${chapter.title}`, `अध्याय ${chapter.number}: ${chapter.titleHindi}`)}`}
      />
      <label className="science2-quiz-language">
        <Languages size={16} />
        <span>{text(language, 'Language', 'भाषा')}</span>
        <select value={language} onChange={event => {
          setLanguage(event.target.value)
          setIndex(0)
          setAnswer(null)
          setScore(0)
          setDone(false)
          setResponses([])
          setSaveWarning('')
        }} aria-label="Quiz language">
          <option>English</option>
          <option>Hindi</option>
        </select>
      </label>
      <div className="quiz-layout">
        <aside className="quiz-info">
          <span className="eyebrow">{text(language, 'CURRENT TEST', 'वर्तमान प्रश्नोत्तरी')}</span>
          <h3>{text(language, chapter.title, chapter.titleHindi)}</h3>
          <div className="quiz-progress" role="progressbar" aria-label={text(language, 'Quiz progress', 'प्रश्नोत्तरी की प्रगति')} aria-valuemin="0" aria-valuemax={chapter.topics.length} aria-valuenow={done ? chapter.topics.length : index}>{chapter.topics.map((item, itemIndex) => <span key={item.title} className={itemIndex < index || done ? 'done' : itemIndex === index ? 'current' : ''} />)}</div>
          <p>{done ? text(language, 'Practice complete', 'अभ्यास पूरा') : `${index + 1} ${text(language, 'of', 'में से')} ${chapter.topics.length} ${text(language, 'questions', 'प्रश्न')}`}</p>
        </aside>
        <section className="quiz-card">
          {done
            ? <>
                <div className="quiz-result">
                  <span><Check size={32} /></span>
                  <h2>{text(language, 'Practice complete!', 'अभ्यास पूरा!')}</h2>
                  <p>{text(language, 'You scored', 'आपका अंक')}: <b>{score} / {chapter.topics.length}</b></p>
                  <p>{text(language, 'This attempt', 'इस प्रयास में')}: <b>{Math.round(score / chapter.topics.length * 100)}%</b></p>
                  <p>{text(language, `Next spaced review: ${nextReviewDays} ${nextReviewDays === 1 ? 'day' : 'days'}.`, `अगली पुनरावृत्ति ${nextReviewDays} दिन में।`)}</p>
                  {saveWarning && <p className="quiz-save-warning" role="status">{saveWarning}</p>}
                  <button className="primary" onClick={reset}>{text(language, 'Try again', 'फिर से प्रयास करें')}</button>
                </div>
                <section className="quiz-review" aria-label={text(language, 'Answer review', 'उत्तर की समीक्षा')}>
                  <h3>{text(language, 'Review your answers', 'अपने उत्तर देखें')}</h3>
                  {chapter.topics.map((item, itemIndex) => {
                    const correctAnswer = language === 'Hindi' ? item.answerHindi : item.answer
                    const selectedAnswer = responses[itemIndex]
                    const isCorrect = selectedAnswer === correctAnswer
                    return <article className={isCorrect ? 'correct' : 'incorrect'} key={item.title}>
                      <b>{itemIndex + 1}. {text(language, item.question, item.questionHindi)}</b>
                      <span>{text(language, 'Your answer', 'आपका उत्तर')}: {selectedAnswer || text(language, 'Not answered', 'उत्तर नहीं दिया')}</span>
                      {!isCorrect && <span>{text(language, 'Correct answer', 'सही उत्तर')}: {correctAnswer}</span>}
                    </article>
                  })}
                </section>
              </>
            : <>
              <span className="question-count">{text(language, 'QUESTION', 'प्रश्न')} {index + 1}</span>
              <h2>{text(language, question.question, question.questionHindi)}</h2>
              <div className="answers">
                {options.map(option => {
                  const selected = answer === option
                  const isCorrect = answer !== null && option === correct
                  return (
                    <button key={option} className={`${selected ? 'selected' : ''} ${isCorrect ? 'correct' : ''}`} onClick={() => choose(option)}>
                      <span>{option}</span>{isCorrect && <Check size={17} />}
                    </button>
                  )
                })}
              </div>
              {answer !== null && <div className={`answer-note ${answer === correct ? 'right' : 'wrong'}`}>
                <b>{text(language, answer === correct ? 'Correct!' : 'Not quite.', answer === correct ? 'सही!' : 'फिर प्रयास करें।')}</b>
                {' '}{text(language, question.explanation || question.answer, question.explanationHindi || question.answerHindi)}
              </div>}
              <div className="quiz-footer">
                <span>{text(language, 'Score', 'अंक')}: {score}</span>
                <button className="primary" disabled={answer === null} onClick={next}>
                  {index === chapter.topics.length - 1 ? text(language, 'Finish quiz', 'प्रश्नोत्तरी समाप्त') : text(language, 'Next question', 'अगला प्रश्न')} <ChevronRight size={16} />
                </button>
              </div>
            </>}
        </section>
      </div>
    </div>
  )
}

export function Science2QuestionBankPage({ chapter, language, setLanguage }) {
  return (
    <div className="content question-bank">
      <PageHeading
        eyebrow={text(language, 'CHAPTER PRACTICE', 'अध्याय अभ्यास')}
        title={`${text(language, chapter.title, chapter.titleHindi)} ${text(language, 'Question Bank', 'प्रश्न बैंक')}`}
        text={text(language, 'Open each question to review its answer and an original explanation.', 'उत्तर और मौलिक व्याख्या देखने के लिए प्रत्येक प्रश्न खोलें।')}
      />
      <label className="science2-quiz-language">
        <Languages size={16} />
        <span>{text(language, 'Language', 'भाषा')}</span>
        <select value={language} onChange={event => setLanguage(event.target.value)} aria-label="Question bank language">
          <option>English</option>
          <option>Hindi</option>
        </select>
      </label>
      <div className="question-bank-list">
        {chapter.topics.map((topic, index) => (
          <details className="bank-question" key={topic.title}>
            <summary>
              <span className="bank-question-number">{String(index + 1).padStart(2, '0')}</span>
              <span className="bank-question-heading">
                <small>{text(language, 'Concept check', 'अवधारणा जाँच')}</small>
                <strong>{text(language, topic.question, topic.questionHindi)}</strong>
              </span>
              <ChevronRight className="bank-question-chevron" size={18} />
            </summary>
            <div className="bank-solution">
              <h3>{text(language, 'Answer', 'उत्तर')}</h3>
              <div className="bank-answer"><p>{text(language, topic.answer, topic.answerHindi)}</p></div>
              <p className="bank-explanation">{text(language, topic.explanation, topic.explanationHindi)}</p>
            </div>
          </details>
        ))}
      </div>
    </div>
  )
}

export function Science2ActivityPage({ chapters, openChapter, language, setLanguage }) {
  return (
    <div className="content">
      <PageHeading
        eyebrow={text(language, 'SCIENCE 2 LEARNING LAB', 'विज्ञान 2 अध्ययन प्रयोगशाला')}
        title={text(language, 'Explore a concept', 'अवधारणा का अन्वेषण करें')}
        text={text(language, 'Open a concept card for an explanation, then continue with its chapter lesson and source book.', 'व्याख्या के लिए अवधारणा कार्ड खोलें, फिर अध्याय के पाठ और मूल पुस्तक से आगे पढ़ें।')}
      />
      <label className="science2-quiz-language">
        <Languages size={16} />
        <span>{text(language, 'Language', 'भाषा')}</span>
        <select value={language} onChange={event => setLanguage(event.target.value)} aria-label="Learning lab language">
          <option>English</option>
          <option>Hindi</option>
        </select>
      </label>
      <div className="science2-activity-grid">
        {chapters.map(chapter => (
          <article className="panel science2-activity-card" key={chapter.id}>
            <span className="chapter-kicker">{text(language, `CHAPTER ${String(chapter.number).padStart(2, '0')}`, `अध्याय ${chapter.number}`)}</span>
            <h2>{text(language, chapter.title, chapter.titleHindi)}</h2>
            {chapter.topics.map(topic => (
              <details key={topic.title} title={text(language, topic.explanation, topic.explanationHindi)}>
                <summary>{text(language, topic.title, topic.titleHindi)}</summary>
                <p>{text(language, topic.explanation, topic.explanationHindi)}</p>
              </details>
            ))}
            <button className="secondary" onClick={() => openChapter(chapter.id)}>
              {text(language, 'Open chapter', 'अध्याय खोलें')} <ChevronRight size={16} />
            </button>
          </article>
        ))}
      </div>
    </div>
  )
}

function PageHeading({ eyebrow, title, text: description }) {
  return <div className="page-heading"><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>
}
