import { RESERVED_USERNAMES } from '../models/User.js';
import AppError from './appError.js';

const USERNAME_REGEX = /^[a-z0-9_]+$/;
export const ALLOWED_PROFILE_FIELDS = Object.freeze(['name', 'username', 'bio']);
const ALLOWED_FIELD_SET = new Set(ALLOWED_PROFILE_FIELDS);

export const normalizeUsernameParam = (rawUsername) => {
  const username = typeof rawUsername === 'string' ? rawUsername.trim().toLowerCase() : '';
  if (!username || username.length > 64) {
    throw new AppError('Invalid username parameter.', 400, 'INVALID_USERNAME');
  }
  return username;
};

export const validateProfileUpdateInput = (body) => {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Profile update payload must be a JSON object.', 400, 'VALIDATION_ERROR');
  }

  const keys = Object.keys(body);
  if (keys.length === 0) {
    throw new AppError(
      'Please provide at least one profile field to update (name, username, or bio).',
      400,
      'EMPTY_PROFILE_UPDATE'
    );
  }

  const unsupportedKeys = keys.filter((key) => !ALLOWED_FIELD_SET.has(key));
  if (unsupportedKeys.length > 0) {
    throw new AppError(
      `Unsupported or protected profile field(s): ${unsupportedKeys.join(', ')}.`,
      400,
      'UNSUPPORTED_PROFILE_FIELD',
      unsupportedKeys.map((field) => ({
        field,
        message: `Field "${field}" cannot be modified via profile update.`,
      }))
    );
  }

  const updates = {};
  const details = [];

  if (Object.hasOwn(body, 'name')) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) {
      details.push({ field: 'name', message: 'Name is required.' });
    } else if (name.length < 2 || name.length > 60) {
      details.push({ field: 'name', message: 'Name must be between 2 and 60 characters long.' });
    } else {
      updates.name = name;
    }
  }

  if (Object.hasOwn(body, 'username')) {
    const username = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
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
    } else {
      updates.username = username;
    }
  }

  if (Object.hasOwn(body, 'bio')) {
    if (typeof body.bio !== 'string') {
      details.push({ field: 'bio', message: 'Bio must be text.' });
    } else {
      const bio = body.bio.trim();
      if (bio.length > 200) {
        details.push({ field: 'bio', message: 'Bio must be at most 200 characters long.' });
      } else {
        updates.bio = bio;
      }
    }
  }

  if (details.length > 0) {
    throw new AppError(details[0].message, 400, 'VALIDATION_ERROR', details);
  }

  return updates;
};
