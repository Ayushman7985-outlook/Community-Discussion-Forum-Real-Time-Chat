# Gather — Community Discussion Forum with Real-Time Chat

A full-stack community platform where members can publish discussions, comment, vote, bookmark posts and communicate through real-time chat. The project uses a React + Vite frontend, an Express + Socket.IO backend, Prisma ORM and PostgreSQL hosted on Neon.

## Live demo

- **Frontend:** https://community-discussion-forum-real-time-ch-cloud-assignment-portal.vercel.app/
- **Backend API:** https://community-discussion-forum-real-time-chat.onrender.com
- **GitHub:** https://github.com/Ayushman7985-outlook/Community-Discussion-Forum-Real-Time-Chat

The backend health endpoint is available at `/api/health`.

## Features

- User registration and login with bcrypt password hashing and JWT authentication
- Member, Moderator and Admin roles
- Community feed with categories, tags, search and pagination
- Create, edit and delete posts
- Threaded comments and replies
- Upvotes, downvotes and bookmarks
- Real-time public chat rooms and member-to-member direct messages
- Online presence and typing indicators using Socket.IO
- Notifications for replies
- Post reporting and moderation queue
- Admin dashboard with member role management and ban/unban controls
- Profile editing
- Responsive interface for desktop and mobile

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, Axios, CSS |
| Backend | Node.js, Express.js |
| Database | PostgreSQL hosted on Neon |
| ORM | Prisma 6 |
| Authentication | JWT and bcryptjs |
| Real-time communication | Socket.IO |
| Validation and security | Zod, Helmet, CORS, express-rate-limit |
| Deployment | Vercel (frontend), Render (backend), Neon (database) |

## Requirements

- Windows 10/11, macOS or Linux
- Node.js 20 LTS or newer (npm included)
- Git
- A PostgreSQL database (a Neon project is used by the deployed application)

You do not need to install Docker or run a local database server if you use Neon for development.

## Run locally

### 1. Clone the repository

```powershell
git clone https://github.com/Ayushman7985-outlook/Community-Discussion-Forum-Real-Time-Chat.git
cd Community-Discussion-Forum-Real-Time-Chat
```

### 2. Install dependencies

```powershell
npm install
npm install --prefix backend
npm install --prefix frontend
```

### 3. Configure the backend

Create a file named `backend/.env` and add your own values:

```env
PORT=5000
CLIENT_URL=http://localhost:5173
DATABASE_URL="your-Neon-pooled-connection-string"
DIRECT_URL="your-Neon-direct-connection-string"
JWT_SECRET="your-long-random-secret"
```

In Neon, copy the pooled connection string for `DATABASE_URL` and the direct (non-pooled) connection string for `DIRECT_URL`. Keep the complete connection strings private. Do not commit `.env` or share database passwords.

Generate a strong JWT secret with:

```powershell
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### 4. Configure the frontend

Create `frontend/.env` with:

```env
VITE_API_URL=http://localhost:5000/api
```

### 5. Prepare the database

From the project root, run:

```powershell
npm run db:push --prefix backend
npm run db:seed --prefix backend
```

This applies the Prisma schema to the PostgreSQL database and inserts the demo seed data. Run the seed command only when you want the seed records created.

### 6. Start the application

```powershell
npm run dev
```

Open **http://localhost:5173**. The backend API runs at **http://localhost:5000** and its health endpoint is **http://localhost:5000/api/health**.

## Demo account

The seed script creates the following administrator account:

- **Email:** `admin@community.local`
- **Password:** `Admin123!`

Change this password immediately after first login, especially before sharing the deployed application. Use a unique JWT secret in every deployed environment.

## Deployment configuration

The project is deployed with Vercel, Render and Neon.

### Neon (PostgreSQL)

- Create a Neon project and database.
- Use the pooled connection string for `DATABASE_URL`.
- Use the direct connection string for `DIRECT_URL`.
- The Prisma datasource uses PostgreSQL and reads both variables from the backend environment.

### Render (backend)

- Create a **Web Service** connected to this GitHub repository.
- Set the **Root Directory** to `backend`.
- **Build Command:** `npm install`
- **Start Command:** `npm start`
- Add these environment variables:
  - `DATABASE_URL`: Neon pooled connection string
  - `DIRECT_URL`: Neon direct connection string
  - `JWT_SECRET`: strong random secret
  - `CLIENT_URL`: comma-separated list of allowed Vercel frontend origins

The Express app is configured to trust the Render proxy. Neon Free compute may suspend after inactivity and automatically wake when a new database connection is made.

### Vercel (frontend)

- Import the same GitHub repository into Vercel.
- Set the **Root Directory** to `frontend`.
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
- Add the environment variable:
  - `VITE_API_URL=https://community-discussion-forum-real-time-chat.onrender.com/api`

After changing environment variables, redeploy the relevant service.

## Useful commands

Run these from the repository root:

```powershell
npm run dev                         # Run frontend and backend together
npm run build                       # Build the frontend
npm start                           # Start the backend
npm run db:push --prefix backend    # Apply Prisma schema to PostgreSQL
npm run db:seed --prefix backend    # Seed demo data
npm test --prefix backend           # Run backend tests
```

## Folder structure

```text
Community-Discussion-Forum-Real-Time-Chat/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/       # Shared layout and post components
│   │   ├── context/          # Authentication state
│   │   ├── pages/            # Feed, chat, profile and admin pages
│   │   ├── api.js            # Frontend API client
│   │   ├── main.jsx          # React entry point and routes
│   │   └── styles.css        # Responsive styles
│   ├── .env                  # Local frontend variables (not committed)
│   └── package.json
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma     # PostgreSQL data models
│   │   └── seed.js           # Demo account and starter data
│   ├── src/server.js         # REST API and Socket.IO server
│   ├── .env                  # Local backend variables (not committed)
│   └── package.json
├── package.json              # Root development scripts
└── README.md
```

## API overview

- Authentication: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- Categories: `GET /api/categories`, `POST /api/categories`
- Posts: `GET/POST /api/posts`, `GET/PATCH/DELETE /api/posts/:id`
- Post actions: `POST /api/posts/:id/vote`, `/bookmark`, `/comments`, `/report`
- Bookmarks and users: `GET /api/bookmarks`, `GET /api/users`, `PATCH /api/users/me`
- Chat: `GET /api/chat/rooms`, `POST /api/chat/dm`, `GET /api/chat/rooms/:id/messages`
- Notifications: `GET /api/notifications`, `PATCH /api/notifications/read`
- Moderation: `GET /api/moderation/reports`, `PATCH /api/moderation/reports/:id`
- Admin: `GET /api/admin/stats`, `PATCH /api/admin/users/:id/role`, `/ban`
- Uploads: `POST /api/upload`

Socket.IO events include `room:join`, `room:leave`, `message:send`, `message:new`, `typing:start`, `typing:stop`, `typing:update` and `presence:update`.

## Testing checklist

1. Register a member account and log in.
2. Create a post with a category and tags.
3. Search for a post and filter by category.
4. Add a comment and reply to it.
5. Upvote/downvote and bookmark a post.
6. Open a second browser session with another member and test real-time room messages.
7. Start a direct message with another member.
8. Report a post and review it using a moderator/admin account.
9. Test member role changes and ban/unban from the admin dashboard.
10. Check the layout on a mobile-sized screen.

## Notes and limitations

- Socket.IO presence is stored in backend memory. It resets when the backend restarts and is not designed for multi-instance scaling without a shared adapter.
- Neon Free compute can automatically suspend after inactivity and wake when a new connection is requested.
- The upload endpoint stores files locally on the backend. Local filesystem uploads may not persist across Render redeploys/restarts; use persistent object storage for durable production uploads.
- Notifications currently cover replies to a user's posts.
- Email verification, password-reset email, refresh-token rotation, audit logs and automated moderation are not implemented.
- This is a student project and should receive additional security, storage and scaling work before production use with sensitive or high-volume workloads.

## GitHub safety

Never commit `backend/.env`, `frontend/.env`, database credentials, JWT secrets, local database files, uploaded user content or `node_modules`. Keep secrets in the hosting providers' environment-variable settings. Change the seeded admin password before publicly sharing the application.
