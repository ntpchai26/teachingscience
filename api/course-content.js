const { sendJson } = require('./_lib/http.cjs')

const handlers = {
  file: require('./_lib/course-content/file.cjs'),
  items: require('./_lib/course-content/items.cjs'),
  community: require('./_lib/community.cjs').handler,
  'community-media': require('./_lib/community.cjs').mediaHandler,
  notifications: require('./_lib/notifications.cjs').handler,
  upload: require('./_lib/course-content/upload.cjs'),
}

module.exports = async function handler(req, res) {
  const action = new URL(req.url, 'http://localhost').searchParams.get('action')
  const routeHandler = handlers[action]
  if (!routeHandler) {
    sendJson(res, 404, { error: 'Course content endpoint was not found.' })
    return
  }
  await routeHandler(req, res)
}

module.exports.config = { api: { bodyParser: false, responseLimit: false } }
