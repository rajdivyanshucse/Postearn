import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import env from '../config/env.js';
import AppError from './appError.js';

const JWT_ISSUER = 'postearn-api';
const JWT_AUDIENCE = 'postearn-web';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET || env.jwtSecret;
  if (!secret || secret.trim().length === 0) {
    throw new AppError('JWT_SECRET is not configured on the server.', 500, 'JWT_CONFIG_MISSING');
  }
  if (env.isProduction && secret.trim().length < 32) {
    throw new AppError(
      'JWT_SECRET must be at least 32 characters in production.',
      500,
      'JWT_CONFIG_WEAK'
    );
  }
  return secret;
};

export const signAuthToken = (userId, options = {}) => {
  const secret = getJwtSecret();
  const expiresIn = options.expiresIn || env.jwtExpiresIn || '7d';

  return jwt.sign({ sub: String(userId) }, secret, {
    algorithm: 'HS256',
    expiresIn,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
};

export const verifyAuthToken = (token) => {
  if (!token || typeof token !== 'string') {
    throw new AppError('Authentication required.', 401, 'AUTH_REQUIRED');
  }

  const secret = getJwtSecret();

  let decoded;
  try {
    decoded = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  } catch (error) {
    if (error?.name === 'TokenExpiredError') {
      throw new AppError('Your session has expired. Please log in again.', 401, 'TOKEN_EXPIRED');
    }
    throw new AppError('Invalid authentication token.', 401, 'INVALID_TOKEN');
  }

  const userId = decoded?.sub;
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new AppError('Invalid authentication token payload.', 401, 'INVALID_TOKEN');
  }

  return { userId, decoded };
};
