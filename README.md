# Gather — Community Discussion Forum with Real-Time Chat

A student-friendly, professional full-stack community platform with a separated React frontend and Express backend. It uses SQLite through Prisma, so **you do not need to install MySQL/PostgreSQL or Docker**.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, CSS |
| Backend | Node.js, Express.js |
| Database | SQLite (local file) + Prisma ORM |
| Authentication | bcrypt password hashing + JWT |
| Real-time | Socket.IO (authenticated connections) |
| Validation/security | Zod, Helmet, CORS, rate limiting |
| Uploads | Multer, local image storage |

## Features

- Registration, login, JWT-protected routes and password hashing
- Member, Moderator and Admin roles
- Community feed, categories, tags, search and pagination
- Create, edit and delete posts; threaded comments and replies
- Upvotes/downvotes and bookmarks
- Real-time public channels and member-to-member direct messages
- Online presence and typing indicators
- Notification inbox for replies
- Report posts, moderator report queue, remove/dismiss actions
- Admin dashboard, member role management and account ban/unban
- Profile editing and optional image upload endpoint
- Responsive layout for desktop and mobile

## Requirements

- Windows 10/11
- Node.js **20 LTS or newer** (includes npm)
- VS Code (recommended)
- Internet connection for the first dependency installation

No separate database server, Docker, Redis or paid API is required.

## First-time setup (Windows PowerShell)

**Optional one-command setup:** from the extracted project root, run `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` and then `./SETUP-WINDOWS.ps1`. This installs dependencies, creates the local SQLite database, and seeds the demo data. You can also follow the manual steps below.

1. Extract this ZIP to a normal folder, for example `Documents\Community-Discussion-Forum-Pro`.
2. Open that folder in VS Code (`File → Open Folder`).
3. Open `Terminal → New Terminal` and run the following commands one at a time.

### A. Install the root helper and configure backend environment

```powershell
npm install
Copy-Item backend/.env.example backend/.env
```

### B. Install backend packages

```powershell
npm install --prefix backend
```

For local learning, the example JWT secret works. Before deployment, replace it with a long random secret. Keep `.env` private; never upload it to GitHub.

### C. Create the local SQLite database and demo data

```powershell
npm run db:push --prefix backend
npm run db:seed --prefix backend
```

Prisma creates `backend/prisma/dev.db` automatically. This is just a local file; you do not need to install or start a database server.

### D. Install frontend packages

```powershell
npm install --prefix frontend
```

### E. Start both applications

```powershell
npm run dev
```

Open the frontend at **http://localhost:5173**. The backend API runs at **http://localhost:5000**. You can check the API at `http://localhost:5000/api/health`.

If PowerShell blocks a script, use the npm commands exactly as written (do not add `.ps1`).

## Demo account

After running the seed command:

- Email: `admin@community.local`
- Password: `Admin123!`

Register a second normal member account to test posting, chat, replies and member-to-member direct messages. Change the demo admin password and JWT secret before any public deployment.

## Useful commands

Run from the project root:

```powershell
npm run dev                         # Run frontend + backend together
npm run build                       # Build the frontend for production
npm start                           # Start backend only (after setup)
npm run db:push --prefix backend    # Apply Prisma schema to local SQLite DB
npm run db:seed --prefix backend    # Add demo admin, categories and channels
npm test --prefix backend           # Run backend smoke tests
```

To run just one part, use `npm run dev --prefix backend` or `npm run dev --prefix frontend` in separate terminals.

## Folder structure

```text
Community-Discussion-Forum-Pro/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/       # Shared layout and post cards
│   │   ├── context/           # Authentication state
│   │   ├── pages/             # Feed, chat, profile, admin, etc.
│   │   ├── api.js             # API client
│   │   ├── main.jsx           # Routes and React entry point
│   │   └── styles.css         # Responsive UI styles
│   ├── index.html
│   └── package.json
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma      # Database models and relations
│   │   └── seed.js            # Demo account, categories, channels
│   ├── src/server.js          # REST API and Socket.IO server
│   ├── uploads/               # Local image uploads
│   ├── .env.example
│   └── package.json
├── package.json               # Runs both apps together
└── README.md
```

## Main API routes

- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/categories`, `POST /api/categories`
- `GET/POST /api/posts`, `GET/PATCH/DELETE /api/posts/:id`
- `POST /api/posts/:id/vote`, `/bookmark`, `/comments`, `/report`
- `GET /api/bookmarks`, `GET /api/users`, `PATCH /api/users/me`
- `GET /api/chat/rooms`, `POST /api/chat/dm`, `GET /api/chat/rooms/:id/messages`
- `GET /api/notifications`, `PATCH /api/notifications/read`
- `GET /api/moderation/reports`, `PATCH /api/moderation/reports/:id`
- `GET /api/admin/stats`, `PATCH /api/admin/users/:id/role`, `/ban`
- `POST /api/upload`

Socket.IO events: `room:join`, `room:leave`, `message:send`, `message:new`, `typing:start`, `typing:stop`, `typing:update`, `presence:update`.

## Testing checklist

1. Register a member account and log out/in.
2. Create a post with a category and comma-separated tags.
3. Search by a word in the title/body and filter by category.
4. Open a post, add a comment, then reply to that comment.
5. Upvote/downvote and bookmark a post; open Saved posts.
6. Open a second browser/incognito session with another member and test a public channel. Messages should arrive without refreshing.
7. Start a DM by selecting a member in the chat sidebar.
8. Report a post as a member; sign in as admin and dismiss or remove it.
9. In the admin dashboard, change a member role and test ban/unban.
10. Edit your profile and check mobile layout using browser developer tools.

## Important implementation notes / limitations

- This is a local single-server student project. Socket.IO presence is held in server memory; it resets when the backend restarts and is not designed for multi-server scaling.
- SQLite is appropriate for a local demonstration. For production/high traffic, move to PostgreSQL and add a shared presence adapter such as Redis.
- Notifications currently cover replies to a user's posts. Mention/DM notification workflows can be added as a next iteration.
- Upload endpoint accepts images up to 3 MB and stores them locally; the current UI does not yet provide a rich attachment editor.
- Email verification, password reset email, refresh-token rotation, audit logs, automated moderation and production deployment hardening are not included. Do not expose the demo credentials or development JWT secret publicly.
- Search uses SQLite/Prisma text contains filters; Meilisearch is an optional future upgrade.

## GitHub safety

Before pushing, confirm `backend/.env`, `backend/prisma/dev.db`, uploaded user files and `node_modules` are not staged. The included `.gitignore` excludes these. Never commit real passwords, secrets or personal user data.
