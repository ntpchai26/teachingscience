# Science X — Interactive Textbook

A responsive React learning platform for the Maharashtra State Board Standard X curriculum. Science 1, Science 2, Marathi, and all six Mathematics 1 chapters include learning content; other subjects are ready to be populated later.

## Run locally

```bash
npm install
npx vercel link
npx vercel env pull .env.local
npm run dev:vercel
```

`npm run dev:vercel` runs the Vercel development server so the frontend and `/api` functions are served together. `npm run dev` starts Vite only; authentication and other API-backed features will not work with that command.

See [HELPING_COMMANDS.md](./HELPING_COMMANDS.md) for the Git commands to publish updates from this fork and open a pull request to the original repository.

## Production build

```bash
npm run build
npm test
npm run preview
```

The app includes chapter learning pages, source PDF viewing, progress tracking, a local AI Teacher, chapter revision notes, assessments, worked question banks, dark mode, and interactive simulations. All six Mathematics 1 chapters and Mathematics 2 Chapter 1 include original concept explanations, formula-library sections, and worked practice organised by practice-set topics. Learners can resume a chapter, revisit recent chapters, choose a preferred lesson language where translations exist, adjust text size, and use mobile navigation, a skip-to-content link, visible keyboard focus, and reduced-motion support. Course progress uses the selected subject’s actual chapter count. Guest learners can browse without an account; chapter progress is saved locally only after sign-in. Science 2 provides all ten chapters with original English/Hindi summaries, concept checks, revision notes, practice questions, formula references, study activities, and the complete source books in both languages. The AI Teacher does not call an external model: it searches bundled question banks and assessments, published course MCQs across subjects, curated explanations, available Science 1 textbook text, and Science 2 practice questions. Subject filtering is optional.

## Advanced learning and offline support

Chapter quizzes randomize answer order, include a per-question answer review, and save up to 12 recent attempts per chapter in browser storage. A spaced-review schedule sets the next review from one to fourteen days based on the latest quiz result. The Dashboard prioritizes due reviews, provides a queue linking to every due chapter quiz, recommends weak or incomplete chapters, tracks an optional daily quiz goal and practice streak, shows course-scoped mastery, and exports a shareable CSV learning report. Quiz history, goals, and the report stay on the current device; they are not synced to a teacher account.

The AI Teacher offers suggested prompts, response references, and a clear-conversation control. Teacher and admin workflows continue to support course-material review/publishing, account management, and test generation.

Signed-in students, teachers, and administrators can use Community Q&A to post cross-subject questions, respond with text, JPEG/PNG/WebP images (up to 2 MB), and HTTPS YouTube or Vimeo links. New questions appear immediately and create in-app notifications for all users; browser push is sent to users who enabled it. Teachers and administrators can verify a question together with a solution before it appears in the verified all-subject bank. Authors can remove their own posts, moderators can remove any post, and per-account daily limits help reduce spam. Community images are stored in MongoDB GridFS and require sign-in to view.

In production, Science X can be installed as a PWA. Its service worker precaches the app shell and built JS/CSS, caches same-origin non-API resources, and provides an offline fallback. When the browser is offline, learners can enter a guest learning experience with quiz history saved locally; API-backed sign-in, notifications, publishing, and PDF textbooks require a connection. PDFs and API responses are deliberately not cached.

The Mathematics 1 textbook PDF is stored in `resource/math1.pdf` and served at `/resource/math1.pdf`; all six chapters are mapped to their source pages. The Mathematics 2 textbook PDF is stored in `resource/math2.pdf` and served at `/resource/math2.pdf`; Similarity is mapped to PDF pages 11–39. The Science 1 textbook PDF is stored in `resource/science.pdf` and served at `/resource/science.pdf`. Science 2 source books are stored in `resource/science2.pdf` and `resource/science2hindi.pdf`, and served at `/resource/science2.pdf` and `/resource/science2hindi.pdf`.

## Course learning features

- Science 2 has ten chapters with English/Hindi lesson summaries and objectives, concept cards with hover/click explanations, listen support, chapter-page navigation, quick checks, assessments, revision notes, and question banks. The Learn and PDF Source views open the original English or Hindi textbook at the selected book page.
- The Science 1 Gravitation picture lesson includes English/Hindi explanations and browser speech playback. Its learning hints can be opened by hovering or clicking.
- Account and admin password fields include a visibility control so users can reveal or hide what they typed.

Home and Library list the course subjects. Dashboard, Simulation Lab, Assessments, Question Bank, and Revision ask learners to choose a subject before opening that section. The AI Teacher searches all bundled question banks and assessments plus published course MCQs across subjects by default; its subject filter is optional. Science 1 and Science 2 are populated; the other subjects are placeholders for future textbook chapters.

## Admin lesson uploads (Vercel + MongoDB Atlas)

For Science 1, the Learn tab displays only published page text from Atlas; Picture Pages, Concepts, Overview, PDF Source, and chapter navigation remain unchanged. The Admin panel accepts a text-based PDF export, extracts its text into a draft, and lets an administrator review the text and map each PDF page to a chapter page before publishing. Administrators can also edit or unpublish individual live pages.

PDFs are sent in 1 MB chunks to avoid Vercel's request-body limit, then stored in MongoDB Atlas GridFS. Uploads are limited to 25 MB and 100 PDF pages. Image-only/scanned PDFs are not OCR'd; export slides with selectable text or run OCR before uploading.

### Configure

The API uses 12 Vercel functions, the Hobby plan's deployment limit. Add future endpoint logic to existing dispatchers instead of adding extra function files under `api/`.

1. Create a MongoDB Atlas database user with access only to the app database, and configure Atlas network access for your Vercel deployment. Do not expose the database to all IP addresses unless you knowingly accept that risk.
2. Deploy this Vite project to Vercel. The `api/` directory contains the serverless functions; Vercel discovers these automatically.
3. Add these variables in the Vercel project's **Settings → Environment Variables** for each deployment environment:

   | Variable | Purpose |
   | --- | --- |
   | `MONGODB_URI` | Atlas connection string; keep it server-only |
   | `MONGODB_DB` | Optional database name; defaults to `science_x` |
   | `ADMIN_USERNAME` | The single admin account name |
   | `ADMIN_PASSWORD` | A strong, unique admin password |
   | `ADMIN_SESSION_SECRET` | Random secret of at least 32 bytes, used to sign admin, student, and teacher sessions |
   | `VAPID_PUBLIC_KEY` | Public key for optional browser push notifications |
   | `VAPID_PRIVATE_KEY` | Server-only private key for browser push notifications |
   | `VAPID_SUBJECT` | Contact URI such as `mailto:admin@example.com` |

   Generate a session secret with `openssl rand -base64 48`. Do not prefix these values with `VITE_`, commit them, or paste them into the app's client code.
   Generate the VAPID pair with `npx web-push generate-vapid-keys`; keep the private key only in server environment variables.
4. Redeploy after setting or changing environment variables. Open `/admin` on the deployed site, sign in, choose a chapter, upload a PDF, review and map its extracted pages, then explicitly publish. The admin page is intentionally omitted from the site navigation.

The placeholder-only [`.env.example`](./.env.example) documents the required variables. Replace every placeholder before using it locally; it is not a source of working credentials.

Published page text is available to the Learn tab; uploaded PDF files remain private in GridFS. Unpublished drafts are visible only to the authenticated admin.

## Student notifications

Publishing Course Content or admin lesson pages asks for confirmation, then creates an in-app notification for students. Students can open notifications from the bell in the app header. Browser push is opt-in and requires the VAPID variables above; students enable it from the notification panel after granting browser permission.

## Student, teacher, and course-content accounts

The administrator creates student and teacher accounts at `/admin`. Each new account starts pending and gets a one-time setup link that expires after 30 minutes. The admin panel displays the link once so it can be copied and shared securely. Admins can issue a fresh setup/reset link later; generating a new link invalidates the previous one. Users choose a password of at least 12 characters. Passwords are stored as scrypt hashes, and reset/setup tokens are stored only as hashes.

Students and teachers sign in from the **Account** item in the app. There is no public self-registration. Teachers can publish PDF and MCQ content immediately; administrators can edit and delete these materials in addition to managing accounts. Published course materials remain publicly readable for compatibility with the existing lessons.

### Admin random tests

After signing in at `/admin`, administrators can open **Open random test** or visit `/admin/test`. The test samples up to 15 questions from each `.json` file directly inside `befor10th/`, shuffles the answer choices while preserving the answer key, and shows total marks and marks grouped by subject after submission. After submitting, **Print result / Save as PDF** opens the browser print dialog with each question, the selected and correct answers, marks, and available explanations. If a bank contains fewer than 15 questions, all of its questions are used. This is randomized sampling from the stored banks, not AI-generated content.

Each bank must contain a non-empty `questions` array. Question entries use `question`, `options`, and a zero-based `correctIndex`; `explanation` is optional. A bank may also include `title` and `subject` metadata. The current question bank is included in Vercel deployments through the function's file-inclusion configuration.

Course uploads are scoped by section and subject. PDF uploads support files up to 25 MB and 100 pages and are stored in a separate GridFS bucket. MCQ JSON must use this shape:

```json
{
  "questions": [
    {
      "question": "What force attracts objects toward Earth?",
      "options": ["Gravity", "Friction", "Magnetism", "Tension"],
      "correctIndex": 0,
      "explanation": "Gravity attracts masses toward one another."
    }
  ]
}
```

Each MCQ item supports 1–100 questions, 2–8 options per question, and a zero-based `correctIndex`. The server validates the data before publishing; client-side checks are not relied on for authorization or validation.

### Local development

The Vercel CLI loads the linked project's local Development environment. Pull those values into the ignored `.env.local` file before starting the API-enabled dev server:

```bash
npx vercel env pull .env.local
npm run dev:vercel
```

Never use production credentials in a shared or untrusted development environment, and never commit `.env.local`.