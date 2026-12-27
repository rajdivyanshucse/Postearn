import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import env from './config/env.js';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import postRoutes from './routes/postRoutes.js';
import userRoutes from './routes/userRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const app = express();

// Trust single proxy hop (e.g., Render / Vercel rewrite) when deployed
if (env.isProduction) {
  app.set('trust proxy', 1);
}

// Security headers
app.use(helmet());

// Explicit CORS allowlist (never '*'), credentialed requests enabled for HttpOnly cookies
app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser requests (e.g., curl, server health checks, same-origin server proxy)
      if (!origin) {
        return callback(null, true);
      }

      if (env.allowedOrigins.includes(origin.replace(/\/$/, ''))) {
        return callback(null, true);
      }

      const corsError = new Error(`CORS blocked for origin: ${origin}`);
      corsError.statusCode = 403;
      corsError.code = 'CORS_ORIGIN_DENIED';
      return callback(corsError);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Requested-With', 'X-CSRF-Token'],
  })
);

// General API rate limiter (auth-specific stricter limiters will be added in Phase 6)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests. Please try again later.',
    },
  },
});

app.use('/api', apiLimiter);

// Body & cookie parsing
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Health check endpoint
app.use('/api/health', healthRoutes);

// Authentication routes (Phase 5)
app.use('/api/auth', authRoutes);

// Profile routes (Phase 7)
app.use('/api/profiles', profileRoutes);

// User social graph routes (Phase 14)
app.use('/api/users', userRoutes);

// Post creation routes (Phase 8)
app.use('/api/posts', postRoutes);

// Search routes (Phase 15)
app.use('/api/search', searchRoutes);

// Direct messaging routes (Phase 25)
app.use('/api/messages', messageRoutes);

// 404 & centralized error handlers
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
