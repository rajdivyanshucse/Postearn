import {
  clearAuthCookie,
  CSRF_COOKIE_NAME,
  generateCsrfToken,
  setAuthCookie,
  setCsrfCookie,
} from '../utils/cookieUtils.js';
import { validateLoginInput, validateRegisterInput } from '../utils/authValidators.js';
import { loginUser, registerUser } from '../services/authService.js';

const CSRF_TOKEN_HEX_REGEX = /^[a-f0-9]{64}$/i;

export const getCsrfToken = (req, res) => {
  const existing = req.cookies?.[CSRF_COOKIE_NAME];
  const token =
    typeof existing === 'string' && CSRF_TOKEN_HEX_REGEX.test(existing)
      ? existing
      : generateCsrfToken();

  setCsrfCookie(res, token);

  res.status(200).json({
    success: true,
    data: {
      csrfToken: token,
    },
  });
};

export const register = async (req, res, next) => {
  try {
    const input = validateRegisterInput(req.body);
    const { user, token } = await registerUser(input);

    setAuthCookie(res, token);
    const csrfToken = setCsrfCookie(res);

    res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      data: {
        user,
        csrfToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const input = validateLoginInput(req.body);
    const { user, token } = await loginUser(input);

    setAuthCookie(res, token);
    const csrfToken = setCsrfCookie(res);

    res.status(200).json({
      success: true,
      message: 'Logged in successfully.',
      data: {
        user,
        csrfToken,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
};

export const logout = (_req, res) => {
  clearAuthCookie(res);
  // Rotate CSRF token on logout instead of keeping pre-logout token
  const csrfToken = setCsrfCookie(res);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
    data: {
      csrfToken,
    },
  });
};
