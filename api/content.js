const { getChapter } = require('./_lib/chapters.cjs')
const { getDatabase } = require('./_lib/database.cjs')
const { getCurrentAccount } = require('./_lib/auth.cjs')
const { HttpError, handleError, requireMethod, sendJson } = require('./_lib/http.cjs')

module.exports = async function handler(req, res) {
  if (!requireMethod(req, res, 'GET')) return
  try {
    const chapterId = new URL(req.url, 'http://localhost').searchParams.get('chapterId')
    const chapter = getChapter(chapterId)
    if (!chapter) throw new HttpError(400, 'Choose a valid chapter.')

    const { database } = await getDatabase()
    const account = await getCurrentAccount(req, database)
    if (!account && chapter.number !== 1) {
      throw new HttpError(403, 'Sign in to access chapters after Chapter 1.')
    }
    const pages = await database.collection('learn_pages')
      .find({ chapterId }, { projection: { _id: 0, chapterId: 0, pdfFileId: 0, createdAt: 0, updatedAt: 0 } })
      .sort({ pageIndex: 1 })
      .toArray()
    sendJson(res, 200, { pages })
  } catch (error) {
    handleError(res, error)
  }
}
