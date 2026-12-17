const path = require('path');
const fs = require('fs');
// Load environment variables from backend/.env or root
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { connectDB, disconnectDB } = require('./config/db');
const { seedInitialData } = require('./config/seed');

const authRoutes = require('./routes/authRoutes');
const studentRoutes = require('./routes/studentRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const timetableRoutes = require('./routes/timetableRoutes');
const noteRoutes = require('./routes/noteRoutes');
const studentPortalRoutes = require('./routes/studentPortalRoutes');
const reportRoutes = require('./routes/reportRoutes');
const subjectRoutes = require('./routes/subjectRoutes');
const studentQueryRoutes = require('./routes/studentQueryRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

// Enable CORS for frontend applications (Local, Vercel, Netlify, Render, or Custom Domain)
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      
      const allowedOrigins = [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        process.env.FRONTEND_URL,
      ].filter(Boolean);

      if (
        allowedOrigins.includes(origin) ||
        origin.endsWith('.vercel.app') ||
        origin.endsWith('.netlify.app') ||
        origin.endsWith('.onrender.com')
      ) {
        return callback(null, true);
      }
      return callback(null, true); // Permissive in deployment to prevent CORS friction
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Body parser
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request Logger (in dev)
app.use((req, res, next) => {
  console.log(`[HTTP] ${req.method} ${req.url}`);
  next();
});

// Optional: Check if frontend static build exists for all-in-one service
const distPath = path.join(__dirname, '../frontend/dist');
const hasStaticBuild = fs.existsSync(distPath);

if (hasStaticBuild) {
  console.log('[Static] Serving frontend static assets from ../frontend/dist');
  app.use(
    '/assets',
    express.static(path.join(distPath, 'assets'), {
      maxAge: '1y',
      immutable: true,
    })
  );
  app.use(
    express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    })
  );
}

// Root API Welcome & Health Route (Serves frontend SPA if HTML requested and dist exists, otherwise JSON)
app.get('/', (req, res) => {
  if (hasStaticBuild && req.headers.accept && req.headers.accept.includes('text/html')) {
    return res.sendFile(path.join(distPath, 'index.html'));
  }
  res.status(200).json({
    success: true,
    message: '🎓 Shrinathji Institute of Technology & Engineering (SNITN) API is live and connected!',
    status: 'healthy',
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/api/health',
      auth: '/api/auth/login',
      students: '/api/students',
      attendance: '/api/attendance',
      timetable: '/api/timetable',
      notes: '/api/notes',
      reports: '/api/reports',
    },
  });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  const dbReady = mongoose.connection.readyState === 1;
  res.status(200).json({
    status: 'healthy',
    database: dbReady ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
    service: 'Shrinathji Institute of Technology Nathdwara (SNITN) API',
  });
});

// API Routes (Mounted on both /api/* and direct /* to prevent 404s if VITE_API_URL omits /api)
app.use('/api/auth', authRoutes);
app.use('/auth', authRoutes);

app.use('/api/students', studentRoutes);
app.use('/students', studentRoutes);

app.use('/api/attendance', attendanceRoutes);
app.use('/attendance', attendanceRoutes);

app.use('/api/timetable', timetableRoutes);
app.use('/timetable', timetableRoutes);

app.use('/api/notes', noteRoutes);
app.use('/notes', noteRoutes);

app.use('/api/student-portal', studentPortalRoutes);
app.use('/student-portal', studentPortalRoutes);

app.use('/api/reports', reportRoutes);
app.use('/reports', reportRoutes);

app.use('/api/subjects', subjectRoutes);
app.use('/subjects', subjectRoutes);

app.use('/api/student-queries', studentQueryRoutes);
app.use('/student-queries', studentQueryRoutes);

// SPA Client-side routing fallback if static build is present
if (hasStaticBuild) {
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.url.startsWith('/api')) {
      return res.sendFile(path.join(distPath, 'index.html'));
    }
    next();
  });
}

// 404 Route Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `API Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized Global Error Handler
app.use((err, req, res, next) => {
  console.error('[Unhandled Server Error]:', err);
  let statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  if (err.name === 'CastError' || err.name === 'ValidationError') {
    statusCode = 400;
  }
  res.status(statusCode).json({
    success: false,
    message: err.message || 'Internal Server Error',
    stack: process.env.NODE_ENV === 'production' ? null : err.stack,
  });
});

// Start Server and Connect Database
const startServer = async () => {
  try {
    await connectDB();
    await seedInitialData();

    const server = app.listen(PORT, () => {
      console.log(`=======================================================`);
      console.log(`🎓 College Portal Server is running on port ${PORT}`);
      console.log(`🔗 Local API: http://localhost:${PORT}/api/health`);
      console.log(`👤 Admin: ${process.env.ADMIN_EMAIL || 'admin@gmail.com'}`);
      console.log(`=======================================================`);
    });

    const shutdown = async (signal) => {
      console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
      server.close(async () => {
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
