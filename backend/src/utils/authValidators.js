import { RESERVED_USERNAMES } from '../models/User.js';
import AppError from './appError.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_REGEX = /^[a-z0-9_]+$/;
const PASSWORD_STRENGTH_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;

export const validateRegisterInput = (body = {}) => {
  const details = [];

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name) {
    details.push({ field: 'name', message: 'Name is required.' });
  } else if (name.length < 2 || name.length > 60) {
    details.push({ field: 'name', message: 'Name must be between 2 and 60 characters long.' });
  }

  if (!username) {
    details.push({ field: 'username', message: 'Username is required.' });
  } else if (username.length < 3 || username.length > 30) {
    details.push({
      field: 'username',
      message: 'Username must be between 3 and 30 characters long.',
    });
  } else if (!USERNAME_REGEX.test(username)) {
    details.push({
      field: 'username',
      message: 'Username may contain only lowercase letters, numbers, and underscores.',
    });
  } else if (RESERVED_USERNAMES.includes(username)) {
    details.push({
      field: 'username',
      message: 'This username is reserved and cannot be used.',
    });
  }

  if (!email) {
    details.push({ field: 'email', message: 'Email is required.' });
  } else if (email.length > 254 || !EMAIL_REGEX.test(email)) {
    details.push({ field: 'email', message: 'Please provide a valid email address.' });
  }

  if (!password) {
    details.push({ field: 'password', message: 'Password is required.' });
  } else if (password.length < 8 || password.length > 72) {
    details.push({
      field: 'password',
      message: 'Password must be between 8 and 72 characters long.',
    });
  } else if (!PASSWORD_STRENGTH_REGEX.test(password)) {
    details.push({
      field: 'password',
      message:
        'Password must include at least one uppercase letter, one lowercase letter, and one number.',
    });
  }

  if (details.length > 0) {
    const primary = details[0];
    throw new AppError(primary.message, 400, 'VALIDATION_ERROR', details);
  }

  return { name, username, email, password };
};

export const validateLoginInput = (body = {}) => {
  const details = [];

  const rawIdentifier = body.identifier ?? body.email ?? body.username ?? '';
  const identifier = typeof rawIdentifier === 'string' ? rawIdentifier.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!identifier) {
    details.push({ field: 'identifier', message: 'Email or username is required.' });
  }

  if (!password) {
    details.push({ field: 'password', message: 'Password is required.' });
  } else if (password.length > 72) {
    // Reject absurdly long inputs cleanly without giving credential hints
    throw new AppError('Invalid credentials.', 401, 'INVALID_CREDENTIALS');
  }

  if (details.length > 0) {
    throw new AppError(details[0].message, 400, 'VALIDATION_ERROR', details);
  }

  return { identifier, password };
};
