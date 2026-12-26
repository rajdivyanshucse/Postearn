export const RESERVED_USERNAMES = Object.freeze([
  'admin',
  'api',
  'discover',
  'edit',
  'feed',
  'login',
  'me',
  'profile',
  'search',
  'settings',
  'signup',
]);

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_REGEX = /^[a-z0-9_]+$/;
const PASSWORD_STRENGTH_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;

export const validateLoginForm = ({ identifier = '', password = '' }) => {
  const errors = {};
  const trimmedIdentifier = identifier.trim();

  if (!trimmedIdentifier) {
    errors.identifier = 'Please enter your email or username.';
  }

  if (!password) {
    errors.password = 'Please enter your password.';
  } else if (password.length > 72) {
    errors.password = 'Invalid credentials.';
  }

  return errors;
};

export const validateSignupForm = ({
  name = '',
  username = '',
  email = '',
  password = '',
  confirmPassword = '',
}) => {
  const errors = {};
  const trimmedName = name.trim();
  const normalizedUsername = username.trim().toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();

  if (!trimmedName) {
    errors.name = 'Full name is required.';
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

  if (!normalizedEmail) {
    errors.email = 'Email is required.';
  } else if (normalizedEmail.length > 254 || !EMAIL_REGEX.test(normalizedEmail)) {
    errors.email = 'Please provide a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  } else if (password.length < 8 || password.length > 72) {
    errors.password = 'Password must be between 8 and 72 characters long.';
  } else if (!PASSWORD_STRENGTH_REGEX.test(password)) {
    errors.password =
      'Password must include at least one uppercase letter, one lowercase letter, and one number.';
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (confirmPassword !== password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
};

export const getPasswordChecks = (password = '') => ({
  length: password.length >= 8 && password.length <= 72,
  uppercase: /[A-Z]/.test(password),
  lowercase: /[a-z]/.test(password),
  number: /\d/.test(password),
});
