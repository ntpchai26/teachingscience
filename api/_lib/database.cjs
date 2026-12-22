const { MongoClient, GridFSBucket } = require('mongodb')
const { HttpError } = require('./http.cjs')

const globalForMongo = globalThis

async function getDatabase() {
  if (!process.env.MONGODB_URI) {
    throw new HttpError(503, 'MongoDB is not configured.')
  }

  if (!globalForMongo.scienceMongoClientPromise) {
    const client = new MongoClient(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    })
    globalForMongo.scienceMongoClientPromise = client.connect()
  }

  let client
  try {
    client = await globalForMongo.scienceMongoClientPromise
  } catch (error) {
    globalForMongo.scienceMongoClientPromise = null
    globalForMongo.scienceMongoIndexesPromise = null
    throw error
  }
  const database = client.db(process.env.MONGODB_DB || 'science_x')

  if (!globalForMongo.scienceMongoIndexesPromise) {
    globalForMongo.scienceMongoIndexesPromise = Promise.all([
      database.collection('learn_pages').createIndex(
        { chapterId: 1, pageIndex: 1 },
        { unique: true },
      ),
      database.collection('upload_sessions').createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 },
      ),
      database.collection('upload_chunks').createIndex(
        { uploadId: 1, index: 1 },
        { unique: true },
      ),
      database.collection('upload_chunks').createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 },
      ),
      database.collection('lesson_drafts').createIndex({ chapterId: 1, createdAt: -1 }),
      database.collection('users').createIndex({ email: 1 }, { unique: true }),
      database.collection('user_reset_tokens').createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 },
      ),
      database.collection('user_reset_tokens').createIndex({ userId: 1 }),
      database.collection('content_items').createIndex({ section: 1, subjectId: 1, status: 1, createdAt: -1 }),
      database.collection('content_upload_sessions').createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 },
      ),
      database.collection('content_upload_chunks').createIndex(
        { uploadId: 1, index: 1 },
        { unique: true },
      ),
      database.collection('content_upload_chunks').createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 },
      ),
      database.collection('notifications').createIndex(
        { expiresAt: 1 },
        { expireAfterSeconds: 0 },
      ),
      database.collection('notifications').createIndex({ createdAt: -1 }),
      database.collection('notification_reads').createIndex(
        { userId: 1, notificationId: 1 },
        { unique: true },
      ),
      database.collection('push_subscriptions').createIndex({ userId: 1 }),
      database.collection('community_questions').createIndex({ createdAt: -1 }),
      database.collection('community_questions').createIndex({ authorId: 1, createdAt: -1 }),
      database.collection('community_questions').createIndex({ verifiedAt: -1 }),
      database.collection('community_questions').createIndex({ status: 1, createdAt: -1 }),
      database.collection('community_questions').createIndex({ status: 1, verifiedAt: -1 }),
      database.collection('community_answers').createIndex({ questionId: 1, createdAt: 1 }),
      database.collection('community_answers').createIndex({ status: 1, createdAt: -1 }),
      database.collection('community_answers').createIndex({ authorId: 1, createdAt: -1 }),
      database.collection('community_answers').createIndex({ questionId: 1, status: 1, verifiedAt: -1 }),
    ])
  }

  try {
    await globalForMongo.scienceMongoIndexesPromise
  } catch (error) {
    globalForMongo.scienceMongoIndexesPromise = null
    throw error
  }
  return {
    client,
    database,
    bucket: new GridFSBucket(database, { bucketName: 'lesson_pdfs' }),
    contentBucket: new GridFSBucket(database, { bucketName: 'course_content_pdfs' }),
    communityBucket: new GridFSBucket(database, { bucketName: 'community_media' }),
  }
}

module.exports = { getDatabase }
