# BlogSpace — Full-Stack Blog with Auth

## Live Demo

https://blogspace-67ga.onrender.com/

**InternID:** CIS931

## Internship Submission

- **Name:** Adarsh Sharma
- **InternID:** CIS931
- **Project:** Full-Stack Blog with Auth
- **Domain:** Full-Stack Web Development

BlogSpace is a responsive editorial blogging platform where visitors can explore stories, search and filter by category, create accounts, write and publish articles, save drafts, like stories, bookmark their reading list and discuss articles in comments. The project includes six original illustrative sample stories with fictional author names and AI-generated cover photographs.

## Run locally

Requirements: Node.js 22.13 or newer (Node 24 recommended), npm, and internet access for the first dependency installation.

1. Extract the ZIP into a folder named BlogSpace.
2. Open the folder in VS Code. You should see package.json, package-lock.json, backend and frontend.
3. Open the VS Code terminal in that folder.

```powershell
npm ci
npm start
```

4. Visit http://localhost:4000.

The ZIP includes a prebuilt frontend, and SQLite automatically creates the local database and starter stories. No separate database installation is required.

### Development mode

```powershell
npm run dev
```

Open http://localhost:5173. This runs Vite (frontend) and Express (API on port 4000) together. Alternatively, run npm run client and npm run server separately in two terminals. After changing frontend code, rebuild for production using npm run build.

### Run integration tests

```powershell
npm test
```

## Demo walkthrough

1. Browse the homepage and search or filter the sample stories.
2. Register an account (use a test email address and password of at least eight characters). The app does not send verification emails.
3. Open Write a story, choose a category and one of the six bundled cover photographs, enter a title and save a draft.
4. Find the draft under My stories. Edit it, add a summary and body, preview it, and publish.
5. Open the published article. Like it, save it to your reading list, and post a comment.
6. Sign out and create a second account. Confirm another user can read published stories but cannot view drafts or edit/delete the first user's stories.
7. Edit your profile and bio. The public profile displays your name, bio and published stories, not your email.

## Core functionality

- Public editorial homepage, featured story, category filtering, title/summary/author/tag search and latest/most-liked sorting.
- Registration, sign-in, sign-out and password hashing.
- Writer dashboard with story counts, published/draft filters and engagement totals.
- Create, read, update and delete stories; draft/publish workflows and preview.
- Plain-text story editor with paragraphs, tags, categories and a bundled cover library.
- Like/unlike, bookmark/unbookmark, personal reading list and comments.
- Authors can moderate comments on their own posts; users can remove their own comments.
- Editable personal profiles and public author pages.
- Mobile-responsive layout, local images, automatic database setup and integration tests.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, React Router, Lucide, CSS |
| Backend | Node.js, Express |
| Database | SQLite via Node's built-in node:sqlite |
| Authentication | JWT in HttpOnly SameSite cookies, bcryptjs |
| Tests | Node.js test runner and HTTP integration tests |

## Structure

```text
BlogSpace/
├── backend/
│   ├── app.js          # REST endpoints, validation and permissions
│   ├── auth.js         # JWT session and auth middleware
│   ├── content.js      # Sample articles and categories
│   ├── db.js           # SQLite schema, connection and seed
│   └── server.js       # Server startup
├── frontend/
│   ├── public/covers/  # Six bundled editorial photographs
│   ├── src/
│   │   ├── api.js
│   │   ├── main.jsx
│   │   └── styles.css
│   ├── dist/           # Prebuilt frontend included in ZIP
│   ├── index.html
│   └── vite.config.js
├── tests/api.test.js
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

## Database

The first start creates data/blogspace.sqlite. SQL tables: users, posts, likes, bookmarks, comments and settings. Foreign keys and unique constraints protect relationships. Drafts are available only to their authors. Deleting posts cascades to associated likes, bookmarks and comments.

Local data is persistent between restarts. The database and generated local JWT secret are ignored by Git. To reset the demo, stop the server and remove the data folder (this permanently deletes local accounts and stories).

## REST API overview

| Endpoint | Method | Purpose |
|---|---|---|
| /api/health | GET | Health check |
| /api/auth/register | POST | Create account |
| /api/auth/login | POST | Sign in |
| /api/auth/me | GET | Current session |
| /api/auth/logout | POST | Clear session |
| /api/posts | GET | Published stories |
| /api/posts/:id | GET | Published story and comments |
| /api/posts/:id/like | POST | Toggle like |
| /api/posts/:id/save | POST | Toggle bookmark |
| /api/posts/:id/comments | POST | Add comment |
| /api/comments/:id | DELETE | Delete authorized comment |
| /api/saved | GET | Personal reading list |
| /api/my/posts | GET, POST | List or create own stories |
| /api/my/posts/:id | GET, PUT, DELETE | Read, edit or delete own story |
| /api/authors/:id | GET | Public author profile |
| /api/my/profile | GET, PUT | Own profile |

## Push to GitHub

Create an empty repository named BlogSpace in GitHub, then execute from the extracted project root:

```powershell
git init
git add .
git commit -m "Build BlogSpace full-stack blog - CIS931"
git branch -M main
git remote add origin https://github.com/Adarsh-13s/BlogSpace.git
git push -u origin main
```

Replace the remote URL if you use a different repository name. Never commit your .env file, JWT secret, or database.

## Deploy on Render

Deploy the GitHub repository as a single Node Web Service. Frontend and backend share one service and URL.

Suggested settings:
- Branch: main
- Root directory: leave blank
- Build command: npm ci --include=dev && npm run build
- Start command: npm start
- Health check path: /api/health

Environment variables:
- NODE_VERSION=24.24.0 (or a supported Node version 22.13+)
- NODE_ENV=production
- HOST=0.0.0.0
- SECURE_COOKIES=true
- TRUST_PROXY=true (only when behind one trusted reverse proxy)
- JWT_SECRET=<a unique strong random secret>

Generate a secret in your terminal:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Copy the resulting value into the JWT_SECRET environment variable in Render. Do not share or commit it. Render supplies PORT automatically. If using a different host, configure HTTPS and proxy settings appropriately.

**Storage limitation:** Render's ephemeral filesystem may reset when a free service restarts or redeploys. For long-term persistence, use a supported persistent disk with SQLITE_FILE pointing to its mount path or migrate to a managed SQL database. Free services may also take time to wake up.

## Scope and security

This is an educational full-stack project. Passwords are bcrypt-hashed, sessions use signed expiring tokens in HttpOnly SameSite cookies, inputs are validated and queries parameterized, and the backend enforces post ownership. Registration does not verify email ownership, there is no password-reset flow, no custom image upload, and no rich-text HTML editor. Use test credentials and avoid storing sensitive information in a public demo. For a production service, add verified email, password recovery, stronger moderation, persistent storage, proper monitoring, backups, and a security review.
