import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { PrismaClient } from '@prisma/client';
import { z } from 'zod';

const prisma = new PrismaClient();
const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const PORT = Number(process.env.PORT || 5000);
const JWT_SECRET = process.env.JWT_SECRET || 'development-only-change-this-secret';
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(__dirname, '../uploads');

fs.mkdirSync(uploadsDir, { recursive: true });

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: CLIENT_URL.split(','), credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(uploadsDir));
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 500,
  standardHeaders: true,
  legacyHeaders: false
}));

const io = new Server(server, {
  cors: {
    origin: CLIENT_URL.split(','),
    methods: ['GET', 'POST']
  }
});

const onlineUsers = new Map();

const safeUser = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  bio: user.bio,
  createdAt: user.createdAt
});

const signToken = (user) =>
  jwt.sign(
    { sub: user.id, role: user.role },
    JWT_SECRET,
    { expiresIn: '7d' }
  );

async function auth(req, res, next) {
  try {
    const token = (req.headers.authorization || '')
      .replace(/^Bearer\s+/i, '');

    if (!token) {
      return res.status(401).json({
        error: 'Authentication required.'
      });
    }

    const payload = jwt.verify(token, JWT_SECRET);

    const user = await prisma.user.findUnique({
      where: { id: payload.sub }
    });

    if (!user || user.isBanned) {
      return res.status(401).json({
        error: 'Account unavailable.'
      });
    }

    req.user = user;
    next();
  } catch {
    return res.status(401).json({
      error: 'Invalid or expired session.'
    });
  }
}

const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : res.status(403).json({
        error: 'You do not have permission to do this.'
      });

const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const textSchema = z.string().trim().min(1).max(5000);

// Health check
app.get('/api/health', (_req, res) =>
  res.json({
    status: 'ok',
    service: 'community-forum-api'
  })
);

// Authentication and profiles
app.post('/api/auth/register', asyncRoute(async (req, res) => {
  const data = z.object({
    name: z.string().trim().min(2).max(50),
    email: z.string().email(),
    password: z.string().min(8).max(100)
  }).parse(req.body);

  const exists = await prisma.user.findUnique({
    where: { email: data.email.toLowerCase() }
  });

  if (exists) {
    return res.status(409).json({
      error: 'An account with this email already exists.'
    });
  }

  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email.toLowerCase(),
      password: await bcrypt.hash(data.password, 12)
    }
  });

  res.status(201).json({
    token: signToken(user),
    user: safeUser(user)
  });
}));

app.post('/api/auth/login', asyncRoute(async (req, res) => {
  const data = z.object({
    email: z.string().email(),
    password: z.string().min(1)
  }).parse(req.body);

  const user = await prisma.user.findUnique({
    where: { email: data.email.toLowerCase() }
  });

  if (
    !user ||
    user.isBanned ||
    !(await bcrypt.compare(data.password, user.password))
  ) {
    return res.status(401).json({
      error: 'Invalid email or password.'
    });
  }

  res.json({
    token: signToken(user),
    user: safeUser(user)
  });
}));

app.get('/api/auth/me', auth, (req, res) =>
  res.json({ user: safeUser(req.user) })
);

app.patch('/api/users/me', auth, asyncRoute(async (req, res) => {
  const data = z.object({
    name: z.string().trim().min(2).max(50).optional(),
    bio: z.string().max(240).optional()
  }).parse(req.body);

  const user = await prisma.user.update({
    where: { id: req.user.id },
    data
  });

  res.json({ user: safeUser(user) });
}));

app.get('/api/users', auth, asyncRoute(async (req, res) => {
  const q = String(req.query.q || '').slice(0, 60);

  const users = await prisma.user.findMany({
    where: {
      isBanned: false,
      OR: [
        { name: { contains: q } },
        { email: { contains: q } }
      ]
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      bio: true,
      isBanned: true
    },
    take: 30,
    orderBy: { name: 'asc' }
  });

  res.json({ users });
}));

// Categories and forum feed
app.get('/api/categories', asyncRoute(async (_req, res) => {
  res.json({
    categories: await prisma.category.findMany({
      orderBy: { name: 'asc' }
    })
  });
}));

app.post('/api/categories', auth, allow('ADMIN', 'MODERATOR'), asyncRoute(async (req, res) => {
  const data = z.object({
    name: z.string().trim().min(2).max(40),
    description: z.string().max(200).optional()
  }).parse(req.body);

  const slug = data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const category = await prisma.category.create({
    data: { ...data, slug }
  });

  res.status(201).json({ category });
}));

// Get current user's vote for a post
async function getOptionalUserVote(req, postId) {
  try {
    const token = (req.headers.authorization || '')
      .replace(/^Bearer\s+/i, '');

    if (!token) return 0;

    const payload = jwt.verify(token, JWT_SECRET);

    const vote = await prisma.vote.findUnique({
      where: {
        userId_postId: {
          userId: payload.sub,
          postId
        }
      }
    });

    return vote?.value || 0;
  } catch {
    return 0;
  }
}

// Get all posts with score and current user's vote
app.get('/api/posts', asyncRoute(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  const categoryId = req.query.categoryId
    ? String(req.query.categoryId)
    : undefined;

  const page = Math.max(1, Number(req.query.page) || 1);
  const take = 12;

  const where = {
    ...(categoryId ? { categoryId } : {}),
    ...(q ? {
      OR: [
        { title: { contains: q } },
        { content: { contains: q } },
        { tags: { some: { tag: { name: { contains: q } } } } }
      ]
    } : {})
  };

  const [posts, total] = await Promise.all([
    prisma.post.findMany({
      where,
      include: {
        author: {
          select: { id: true, name: true, role: true }
        },
        category: true,
        tags: { include: { tag: true } },
        _count: {
          select: {
            comments: true,
            votes: true,
            bookmarks: true
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * take,
      take
    }),
    prisma.post.count({ where })
  ]);

  const ids = posts.map(p => p.id);

  const votes = await prisma.vote.groupBy({
    by: ['postId'],
    where: { postId: { in: ids } },
    _sum: { value: true }
  });

  const enrichedPosts = await Promise.all(
    posts.map(async (p) => ({
      ...p,
      score: votes.find(v => v.postId === p.id)?._sum.value || 0,
      ownVote: await getOptionalUserVote(req, p.id)
    }))
  );

  res.json({
    posts: enrichedPosts,
    page,
    total,
    pages: Math.ceil(total / take)
  });
}));

// Create post
app.post('/api/posts', auth, asyncRoute(async (req, res) => {
  const data = z.object({
    title: z.string().trim().min(5).max(120),
    content: textSchema,
    categoryId: z.string(),
    tags: z.array(
      z.string().trim().min(1).max(24)
    ).max(5).default([])
  }).parse(req.body);

  const category = await prisma.category.findUnique({
    where: { id: data.categoryId }
  });

  if (!category) {
    return res.status(400).json({
      error: 'Choose a valid category.'
    });
  }

  const tags = data.tags.map(name => ({
    tag: {
      connectOrCreate: {
        where: { name: name.toLowerCase() },
        create: { name: name.toLowerCase() }
      }
    }
  }));

  const post = await prisma.post.create({
    data: {
      title: data.title,
      content: data.content,
      categoryId: data.categoryId,
      authorId: req.user.id,
      tags: { create: tags }
    },
    include: {
      author: {
        select: { id: true, name: true, role: true }
      },
      category: true,
      tags: { include: { tag: true } }
    }
  });

  res.status(201).json({ post });
}));

// Get individual post
app.get('/api/posts/:id', asyncRoute(async (req, res) => {
  const post = await prisma.post.findUnique({
    where: { id: req.params.id },
    include: {
      author: {
        select: { id: true, name: true, role: true }
      },
      category: true,
      tags: { include: { tag: true } },
      comments: {
        where: { parentId: null },
        include: {
          author: {
            select: { id: true, name: true, role: true }
          },
          replies: {
            include: {
              author: {
                select: { id: true, name: true, role: true }
              }
            },
            orderBy: { createdAt: 'asc' }
          }
        },
        orderBy: { createdAt: 'asc' }
      },
      _count: {
        select: { votes: true, bookmarks: true }
      }
    }
  });

  if (!post) {
    return res.status(404).json({
      error: 'Post not found.'
    });
  }

  const [votes, ownVote] = await Promise.all([
    prisma.vote.aggregate({
      where: { postId: post.id },
      _sum: { value: true }
    }),
    getOptionalUserVote(req, post.id)
  ]);

  res.json({
    post: {
      ...post,
      score: votes._sum.value || 0,
      ownVote
    }
  });
}));

// Edit post
app.patch('/api/posts/:id', auth, asyncRoute(async (req, res) => {
  const post = await prisma.post.findUnique({
    where: { id: req.params.id }
  });

  if (!post) {
    return res.status(404).json({
      error: 'Post not found.'
    });
  }

  if (
    post.authorId !== req.user.id &&
    !['ADMIN', 'MODERATOR'].includes(req.user.role)
  ) {
    return res.status(403).json({
      error: 'You cannot edit this post.'
    });
  }

  const data = z.object({
    title: z.string().trim().min(5).max(120).optional(),
    content: textSchema.optional()
  }).parse(req.body);

  res.json({
    post: await prisma.post.update({
      where: { id: post.id },
      data
    })
  });
}));

// Delete post
app.delete('/api/posts/:id', auth, asyncRoute(async (req, res) => {
  const post = await prisma.post.findUnique({
    where: { id: req.params.id }
  });

  if (!post) {
    return res.status(404).json({
      error: 'Post not found.'
    });
  }

  if (
    post.authorId !== req.user.id &&
    !['ADMIN', 'MODERATOR'].includes(req.user.role)
  ) {
    return res.status(403).json({
      error: 'You cannot delete this post.'
    });
  }

  await prisma.post.delete({
    where: { id: post.id }
  });

  res.json({ message: 'Post deleted.' });
}));

// Vote on post - corrected toggle logic
app.post('/api/posts/:id/vote', auth, asyncRoute(async (req, res) => {
  const value = z.number().int().min(-1).max(1).parse(req.body.value);

  const post = await prisma.post.findUnique({
    where: { id: req.params.id }
  });

  if (!post) {
    return res.status(404).json({
      error: 'Post not found.'
    });
  }

  const existing = await prisma.vote.findUnique({
    where: {
      userId_postId: {
        userId: req.user.id,
        postId: post.id
      }
    }
  });

// Clicking either vote button after voting removes the existing vote.
if (existing) {
  await prisma.vote.delete({
    where: {
      userId_postId: {
        userId: req.user.id,
        postId: post.id
      }
    }
  });
} else if (value !== 0) {
  await prisma.vote.create({
    data: {
      value,
      userId: req.user.id,
      postId: post.id
    }
  });
}

  const [aggregate, currentVote] = await Promise.all([
    prisma.vote.aggregate({
      where: { postId: post.id },
      _sum: { value: true }
    }),
    prisma.vote.findUnique({
      where: {
        userId_postId: {
          userId: req.user.id,
          postId: post.id
        }
      }
    })
  ]);

  res.json({
    score: aggregate._sum.value || 0,
    value: currentVote?.value || 0
  });
}));

// Bookmark post
app.post('/api/posts/:id/bookmark', auth, asyncRoute(async (req, res) => {
  const post = await prisma.post.findUnique({
    where: { id: req.params.id }
  });

  if (!post) {
    return res.status(404).json({
      error: 'Post not found.'
    });
  }

  const existing = await prisma.bookmark.findUnique({
    where: {
      userId_postId: {
        userId: req.user.id,
        postId: post.id
      }
    }
  });

  if (existing) {
    await prisma.bookmark.delete({
      where: { id: existing.id }
    });
  } else {
    await prisma.bookmark.create({
      data: {
        userId: req.user.id,
        postId: post.id
      }
    });
  }

  res.json({ bookmarked: !existing });
}));

// Get bookmarks
app.get('/api/bookmarks', auth, asyncRoute(async (req, res) => {
  const rows = await prisma.bookmark.findMany({
    where: { userId: req.user.id },
    include: {
      post: {
        include: {
          author: {
            select: { id: true, name: true }
          },
          category: true,
          _count: {
            select: { comments: true, votes: true }
          }
        }
      }
    },
    orderBy: { id: 'desc' }
  });

  res.json({
    posts: rows.map(r => r.post)
  });
}));

// Comments and replies
app.post('/api/posts/:id/comments', auth, asyncRoute(async (req, res) => {
  const data = z.object({
    content: textSchema,
    parentId: z.string().optional()
  }).parse(req.body);

  const post = await prisma.post.findUnique({
    where: { id: req.params.id }
  });

  if (!post) {
    return res.status(404).json({
      error: 'Post not found.'
    });
  }

  if (
    data.parentId &&
    !await prisma.comment.findFirst({
      where: {
        id: data.parentId,
        postId: post.id
      }
    })
  ) {
    return res.status(400).json({
      error: 'Invalid parent comment.'
    });
  }

  const comment = await prisma.comment.create({
    data: {
      content: data.content,
      postId: post.id,
      authorId: req.user.id,
      parentId: data.parentId
    },
    include: {
      author: {
        select: { id: true, name: true, role: true }
      }
    }
  });

  if (post.authorId !== req.user.id) {
    await prisma.notification.create({
      data: {
        userId: post.authorId,
        type: 'REPLY',
        message: `${req.user.name} commented on your post: ${post.title}`,
        link: `/posts/${post.id}`
      }
    });
  }

  res.status(201).json({ comment });
}));

// Chat rooms and direct messages
app.get('/api/chat/rooms', auth, asyncRoute(async (_req, res) => {
  res.json({
    rooms: await prisma.room.findMany({
      where: { type: 'CHANNEL' },
      include: {
        _count: { select: { messages: true } }
      },
      orderBy: { name: 'asc' }
    })
  });
}));

app.post('/api/chat/dm', auth, asyncRoute(async (req, res) => {
  const { userId } = z.object({
    userId: z.string()
  }).parse(req.body);

  if (userId === req.user.id) {
    return res.status(400).json({
      error: 'You cannot message yourself.'
    });
  }

  const other = await prisma.user.findUnique({
    where: { id: userId }
  });

  if (!other || other.isBanned) {
    return res.status(404).json({
      error: 'User not found.'
    });
  }

  const rooms = await prisma.room.findMany({
    where: {
      type: 'DM',
      members: {
        some: { userId: req.user.id }
      }
    },
    include: { members: true }
  });

  let room = rooms.find(r =>
    r.members.some(m => m.userId === userId) &&
    r.members.length === 2
  );

  if (!room) {
    room = await prisma.room.create({
      data: {
        name: `${req.user.id}_${userId}`,
        type: 'DM',
        members: {
          create: [
            { userId: req.user.id },
            { userId }
          ]
        }
      }
    });
  }

  res.json({
    room: {
      ...room,
      displayName: other.name
    }
  });
}));

app.get('/api/chat/rooms/:id/messages', auth, asyncRoute(async (req, res) => {
  const room = await prisma.room.findUnique({
    where: { id: req.params.id },
    include: { members: true }
  });

  if (!room) {
    return res.status(404).json({
      error: 'Room not found.'
    });
  }

  if (
    room.type === 'DM' &&
    !room.members.some(m => m.userId === req.user.id)
  ) {
    return res.status(403).json({
      error: 'Not a member of this conversation.'
    });
  }

  const messages = await prisma.message.findMany({
    where: { roomId: room.id },
    include: {
      author: {
        select: { id: true, name: true, role: true }
      }
    },
    orderBy: { createdAt: 'asc' },
    take: 100
  });

  res.json({ messages });
}));

// Notifications
app.get('/api/notifications', auth, asyncRoute(async (req, res) => {
  res.json({
    notifications: await prisma.notification.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 50
    })
  });
}));

app.patch('/api/notifications/read', auth, asyncRoute(async (req, res) => {
  await prisma.notification.updateMany({
    where: { userId: req.user.id },
    data: { isRead: true }
  });

  res.json({
    message: 'Notifications marked as read.'
  });
}));

// Reports and moderation
app.post('/api/posts/:id/report', auth, asyncRoute(async (req, res) => {
  const { reason } = z.object({
    reason: z.string().trim().min(5).max(300)
  }).parse(req.body);

  const post = await prisma.post.findUnique({
    where: { id: req.params.id }
  });

  if (!post) {
    return res.status(404).json({
      error: 'Post not found.'
    });
  }

  const flag = await prisma.flag.create({
    data: {
      postId: post.id,
      reporterId: req.user.id,
      reason
    }
  });

  res.status(201).json({
    flag,
    message: 'Report submitted for moderator review.'
  });
}));

app.get('/api/moderation/reports', auth, allow('ADMIN', 'MODERATOR'), asyncRoute(async (_req, res) => {
  res.json({
    reports: await prisma.flag.findMany({
      where: { status: 'OPEN' },
      include: {
        post: {
          select: {
            id: true,
            title: true,
            content: true,
            author: { select: { name: true } }
          }
        },
        reporter: {
          select: { name: true, email: true }
        }
      },
      orderBy: { createdAt: 'asc' }
    })
  });
}));

app.patch('/api/moderation/reports/:id', auth, allow('ADMIN', 'MODERATOR'), asyncRoute(async (req, res) => {
  const { action } = z.object({
    action: z.enum(['DISMISS', 'REMOVE'])
  }).parse(req.body);

  const flag = await prisma.flag.findUnique({
    where: { id: req.params.id }
  });

  if (!flag) {
    return res.status(404).json({
      error: 'Report not found.'
    });
  }

  if (action === 'REMOVE') {
    await prisma.post.delete({
      where: { id: flag.postId }
    });
  } else {
    await prisma.flag.update({
      where: { id: flag.id },
      data: { status: 'DISMISSED' }
    });
  }

  if (action === 'REMOVE') {
    await prisma.flag.updateMany({
      where: { postId: flag.postId },
      data: { status: 'RESOLVED' }
    });
  }

  res.json({
    message: action === 'REMOVE'
      ? 'Reported post removed.'
      : 'Report dismissed.'
  });
}));

// Admin dashboard
app.get('/api/admin/stats', auth, allow('ADMIN', 'MODERATOR'), asyncRoute(async (_req, res) => {
  const [users, posts, comments, messages, reports] = await Promise.all([
    prisma.user.count(),
    prisma.post.count(),
    prisma.comment.count(),
    prisma.message.count(),
    prisma.flag.count({ where: { status: 'OPEN' } })
  ]);

  res.json({
    stats: {
      users,
      posts,
      comments,
      messages,
      openReports: reports
    }
  });
}));

app.patch('/api/admin/users/:id/role', auth, allow('ADMIN'), asyncRoute(async (req, res) => {
  const { role } = z.object({
    role: z.enum(['MEMBER', 'MODERATOR', 'ADMIN'])
  }).parse(req.body);

  if (req.params.id === req.user.id) {
    return res.status(400).json({
      error: 'You cannot change your own role.'
    });
  }

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { role },
    select: {
      id: true,
      name: true,
      email: true,
      role: true
    }
  });

  res.json({ user });
}));

app.patch('/api/admin/users/:id/ban', auth, allow('ADMIN', 'MODERATOR'), asyncRoute(async (req, res) => {
  const { banned } = z.object({
    banned: z.boolean()
  }).parse(req.body);

  if (req.params.id === req.user.id) {
    return res.status(400).json({
      error: 'You cannot ban yourself.'
    });
  }

  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { isBanned: banned },
    select: {
      id: true,
      name: true,
      email: true,
      isBanned: true
    }
  });

  res.json({ user });
}));

// Image uploads
const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_req, file, cb) => cb(
    null,
    `${Date.now()}-${Math.random().toString(36).slice(2)}${path.extname(file.originalname).toLowerCase()}`
  )
});

const upload = multer({
  storage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: (_req, file, cb) =>
    cb(null, ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype))
});

app.post('/api/upload', auth, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({
      error: 'Choose a JPG, PNG, WEBP or GIF image under 3 MB.'
    });
  }

  res.status(201).json({
    url: `/uploads/${req.file.filename}`
  });
});

// Socket.IO authentication and real-time chat
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token) throw new Error('Missing token');

    const payload = jwt.verify(token, JWT_SECRET);

    const user = await prisma.user.findUnique({
      where: { id: payload.sub }
    });

    if (!user || user.isBanned) {
      throw new Error('Account unavailable');
    }

    socket.user = safeUser(user);
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
});

io.on('connection', (socket) => {
  const user = socket.user;

  socket.join(`user:${user.id}`);

  if (!onlineUsers.has(user.id)) {
    onlineUsers.set(user.id, new Set());
  }

  onlineUsers.get(user.id).add(socket.id);

  io.emit('presence:update', {
    userId: user.id,
    name: user.name,
    online: true
  });

  socket.on('room:join', async ({ roomId } = {}) => {
    if (typeof roomId !== 'string') return;

    const room = await prisma.room.findUnique({
      where: { id: roomId },
      include: { members: true }
    });

    if (!room) return;

    if (
      room.type === 'DM' &&
      !room.members.some(m => m.userId === user.id)
    ) {
      return;
    }

    socket.join(`room:${roomId}`);
  });

  socket.on('room:leave', ({ roomId } = {}) => {
    if (roomId) {
      socket.leave(`room:${roomId}`);
    }
  });

  socket.on('message:send', async ({ roomId, content } = {}) => {
    try {
      if (
        typeof roomId !== 'string' ||
        typeof content !== 'string' ||
        !content.trim() ||
        content.length > 2000
      ) {
        return;
      }

      const room = await prisma.room.findUnique({
        where: { id: roomId },
        include: { members: true }
      });

      if (!room) return;

      if (
        room.type === 'DM' &&
        !room.members.some(m => m.userId === user.id)
      ) {
        return;
      }

      const message = await prisma.message.create({
        data: {
          roomId,
          authorId: user.id,
          content: content.trim()
        },
        include: {
          author: {
            select: { id: true, name: true, role: true }
          }
        }
      });

      io.to(`room:${roomId}`).emit('message:new', message);

      if (room.type === 'DM') {
        for (const member of room.members.filter(m => m.userId !== user.id)) {
          await prisma.notification.create({
            data: {
              userId: member.userId,
              type: 'MESSAGE',
              message: `${user.name} sent you a message`,
              link: '/chat'
            }
          });
        }
      }

      const mentions = [
        ...content.matchAll(/@([a-zA-Z0-9_]{2,30})/g)
      ].map(m => m[1].toLowerCase());

      if (mentions.length) {
        const mentioned = await prisma.user.findMany({
          where: {
            id: { not: user.id },
            name: { in: mentions }
          },
          select: { id: true }
        });

        for (const target of mentioned) {
          await prisma.notification.create({
            data: {
              userId: target.id,
              type: 'MENTION',
              message: `${user.name} mentioned you in a chat`,
              link: '/chat'
            }
          });
        }
      }
    } catch (err) {
      socket.emit('chat:error', {
        message: 'Message could not be sent.'
      });
    }
  });

  socket.on('typing:start', ({ roomId } = {}) => {
    if (roomId) {
      socket.to(`room:${roomId}`).emit('typing:update', {
        roomId,
        userId: user.id,
        name: user.name,
        typing: true
      });
    }
  });

  socket.on('typing:stop', ({ roomId } = {}) => {
    if (roomId) {
      socket.to(`room:${roomId}`).emit('typing:update', {
        roomId,
        userId: user.id,
        name: user.name,
        typing: false
      });
    }
  });

  socket.on('disconnect', () => {
    const set = onlineUsers.get(user.id);
    set?.delete(socket.id);

    if (!set?.size) {
      onlineUsers.delete(user.id);

      io.emit('presence:update', {
        userId: user.id,
        name: user.name,
        online: false
      });
    }
  });
});

// Global error handler
app.use((err, _req, res, _next) => {
  console.error(err);

  if (err instanceof z.ZodError) {
    return res.status(400).json({
      error: err.issues[0]?.message || 'Invalid input.'
    });
  }

  if (err.code === 'P2002') {
    return res.status(409).json({
      error: 'This item already exists.'
    });
  }

  if (err.code === 'P2025') {
    return res.status(404).json({
      error: 'Requested item was not found.'
    });
  }

  res.status(500).json({
    error: 'Something went wrong. Check the backend terminal for details.'
  });
});

server.listen(PORT, () => {
  console.log(`Community Forum API running at http://localhost:${PORT}`);
});

process.on('SIGINT', async () => {
  await prisma.$disconnect();
  server.close(() => process.exit(0));
});