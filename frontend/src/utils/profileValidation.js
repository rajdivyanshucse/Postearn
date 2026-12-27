import { RESERVED_USERNAMES } from './authValidation.js';

const USERNAME_REGEX = /^[a-z0-9_]+$/;

export const validateProfileForm = ({ name = '', username = '', bio = '' }) => {
  const errors = {};
  const trimmedName = name.trim();
  const normalizedUsername = username.trim().toLowerCase();
  const trimmedBio = bio.trim();

  if (!trimmedName) {
    errors.name = 'Name is required.';
  } else if (trimmedName.length < 2 || trimmedName.length > 60) {
    errors.name = 'Name must be between 2 and 60 characters long.';
  }

  if (!normalizedUsername) {
    errors.username = 'Username is required.';
  } else if (normalizedUsername.length < 3 || normalizedUsername.length > 30) {
    errors.username = 'Username must be between 3 and 30 characters long.';
  } else if (!USERNAME_REGEX.test(normalizedUsername)) {
    errors.username = 'Username may contain only lowercase letters, numbers, and underscores.';
  } else if (RESERVED_USERNAMES.includes(normalizedUsername)) {
    errors.username = 'This username is reserved and cannot be used.';
  }

  if (trimmedBio.length > 200) {
    errors.bio = 'Bio must be at most 200 characters long.';
  }

  return errors;
};

export const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

const JOINED_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export const formatJoinedDate = (isoDate) => {
  if (!isoDate) {
    return '';
  }
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  const parts = JOINED_DATE_FORMATTER.formatToParts(date);
  const day = parts.find((part) => part.type === 'day')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const year = parts.find((part) => part.type === 'year')?.value;
  if (!day || !month || !year) {
    return '';
  }
  return `${day} ${month} ${year}`;
};
