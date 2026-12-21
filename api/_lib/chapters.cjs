const curriculum = require('../../src/curriculum.json')
const marathiCurriculum = require('../../src/marathiCurriculum.json')

const chapters = new Map([
  ...curriculum.chapters.map(chapter => [chapter.id, chapter]),
  ...marathiCurriculum.chapters.map(chapter => [chapter.id, chapter]),
])

function getChapter(chapterId) {
  return chapters.get(chapterId) || null
}

module.exports = { getChapter }
