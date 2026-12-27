# StudyForge

StudyForge turns your own PDFs and notes into a personal study course. Each course includes a summary, flashcards, a scored practice quiz, and a chat grounded in the source. The dashboard shows recent material, quiz accuracy, topics to revisit, and your study streak.

## Run locally

1. Use Node.js 22.13 or newer. Run `npm ci` in this folder.
2. Create a hosted Supabase project. In its SQL Editor, run the contents of [the StudyForge migration](supabase/migrations/202612270001_studyforge.sql) once. It creates the tables and the private PDF bucket. For a project already using the Supabase CLI, apply the same migration with `supabase db push` instead.
3. In Supabase Authentication, enable the Email provider and allow new sign-ups. Under Email Templates, set the **Magic Link** template to show the sign-in code. Apply the same template to **Confirm signup** if it is enabled for your project. A minimal template is below. Supabase’s built-in mail delivery is restricted. Configure custom SMTP before offering sign-in to people outside your Supabase project team.

   ```html
   <h2>Sign in to StudyForge</h2>
   <p>Your one-time sign-in code is <strong>{{ .Token }}</strong>.</p>
   ```

4. On Windows PowerShell, run `Copy-Item .env.example .env.local`. On macOS or Linux, use `cp .env.example .env.local`. Fill in the Supabase project URL and publishable key. Set the server-side `OPENAI_API_KEY` to enable generation and chat. `OPENAI_MODEL` defaults to `gpt-4.1-mini`. If you change it, use a model enabled for your API project that supports Responses API Structured Outputs and has enough input context for your documents. Keep the OpenAI key out of client variables and source control.
5. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000). For a production build, run `npm run build` followed by `npm start`. Set the same environment variables before building on your host. Your host must support the Node runtime and allow longer requests for course generation, up to 120 seconds.

Email login, file upload, pasted notes, and the library work without an OpenAI key. Without Supabase credentials, the public home and sign-in setup notice are available.

## Using StudyForge

- Add one PDF up to 6 MB, or paste 20 to 40,000 characters of notes. The original filename is retained and duplicate filenames are allowed. Uploading and AI generation are separate actions.
- Generate a course from a PDF with selectable text. The parser supports up to 120 pages and 270,000 extracted characters. Scans and image-only PDFs need OCR outside the app, or you can paste their text. Citations use the original page numbers or numbered sections of pasted notes.
- Practice with up to six questions per attempt. The app saves your scores and gives missed topics more weight in later attempts for the same course. Quizzes are for self-study, and the owner can access their own saved course data.
- Review a flashcard, submit a quiz, or use chat to count a study day. Streaks use UTC. Chat history stays in the current tab and is cleared when you reload.
- Course generation sends the title and extracted text to OpenAI. Chat sends the question, recent turns, and relevant excerpts. StudyForge sets `store: false` on API requests. Each account can make up to eight generation requests and 40 chat requests per UTC day. Before a public launch, configure SMTP and review API billing limits and sign-up controls.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:browser
```

The automated tests cover PDF validation and page extraction, cited retrieval, quiz weighting, streaks, and the migration against a local PostgreSQL engine with two test users. Browser smoke tests use installed Chrome by default and check the home page, login form, and signed-out redirects at desktop and phone widths. Set `PLAYWRIGHT_CHANNEL=msedge` to use installed Edge. Run the smoke tests after a build. They do not send email or use AI credits.

For a live check after setup, sign in using an emailed code and upload a small PDF with selectable text. Open its course, check a citation against the original, review a flashcard, deliberately miss a quiz question, and verify the topic and activity on the dashboard. Sign in with a second account in a private window and confirm that the first account’s source URL is unavailable and its PDF cannot be accessed by its storage path.
