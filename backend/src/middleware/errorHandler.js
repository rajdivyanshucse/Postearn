import env from '../config/env.js';

export const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
};

// eslint-disable-next-line no-unused-vars
export const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || err.status || 500;
  let code = err.code || (statusCode >= 500 ? 'INTERNAL_SERVER_ERROR' : 'REQUEST_ERROR');
  let message = err.message || 'An unexpected error occurred.';
  let details = err.details;

  // Handle malformed JSON request body
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Invalid JSON payload.';
    details = undefined;
  }

  // Handle MongoDB duplicate key errors safely
  if (err?.code === 11000) {
    statusCode = 409;
    if ('email' in (err.keyPattern || {}) || 'email' in (err.keyValue || {})) {
      code = 'DUPLICATE_EMAIL';
      message = 'An account with this email already exists.';
    } else if ('username' in (err.keyPattern || {}) || 'username' in (err.keyValue || {})) {
      code = 'DUPLICATE_USERNAME';
      message = 'This username is already taken.';
    } else {
      code = 'DUPLICATE_KEY';
      message = 'A record with this unique value already exists.';
    }
    details = undefined;
  }

  // Handle Mongoose validation errors
  if (err?.name === 'ValidationError' && err.errors) {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    details = Object.entries(err.errors).map(([field, fieldErr]) => ({
      field,
      message: fieldErr.message,
    }));
    message = details[0]?.message || 'Validation failed.';
  }

  // Handle Mongoose CastError (malformed ObjectId)
  if (err?.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = 'Invalid identifier format.';
    details = undefined;
  }

  if (env.isProduction && statusCode >= 500) {
    if (code === 'JWT_CONFIG_MISSING' || code === 'JWT_CONFIG_WEAK') {
      code = 'INTERNAL_SERVER_ERROR';
    }
    message = 'An unexpected server error occurred.';
    details = undefined;
  }

  if (!env.isProduction && statusCode >= 500) {
    console.error(`[ERROR] ${req.method} ${req.originalUrl}:`, err.message);
  }

  const errorPayload = {
    code,
    message,
  };

  if (Array.isArray(details) && details.length > 0) {
    errorPayload.details = details;
  }

  res.status(statusCode).json({
    success: false,
    error: errorPayload,
  });
};
