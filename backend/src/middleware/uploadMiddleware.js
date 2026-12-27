import multer from 'multer';
import AppError from '../utils/appError.js';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_SIZE_BYTES,
  validateUploadedImageFile,
} from '../utils/imageValidation.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: 1,
    fields: 10,
    fieldSize: 64 * 1024,
  },
  fileFilter(_req, file, callback) {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      return callback(
        new AppError(
          'Unsupported image format. Only JPEG, PNG, and WebP images are allowed.',
          415,
          'UNSUPPORTED_IMAGE_TYPE'
        )
      );
    }
    return callback(null, true);
  },
});

export const handlePostImageUpload = (req, res, next) => {
  const contentType = req.get('Content-Type') || '';

  // Keep JSON text-only POST /api/posts working seamlessly
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return next();
  }

  return upload.single('image')(req, res, (err) => {
    if (err) {
      if (err instanceof AppError) {
        return next(err);
      }
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError('Image must be 5 MB or smaller.', 413, 'IMAGE_TOO_LARGE'));
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
        return next(
          new AppError(
            'Only a single image file in the "image" field is allowed.',
            400,
            'INVALID_UPLOAD'
          )
        );
      }
      return next(new AppError('Invalid multipart upload payload.', 400, 'INVALID_UPLOAD'));
    }

    if (req.file) {
      try {
        req.validatedImage = validateUploadedImageFile(req.file);
      } catch (validationError) {
        return next(validationError);
      }
    }

    return next();
  });
};

export const handleAvatarUpload = (req, res, next) => {
  const contentType = req.get('Content-Type') || '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    return next(
      new AppError(
        'Please attach an image file using multipart/form-data.',
        400,
        'AVATAR_REQUIRED'
      )
    );
  }

  return upload.single('avatar')(req, res, (err) => {
    if (err) {
      if (err instanceof AppError) {
        return next(err);
      }
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new AppError('Image must be 5 MB or smaller.', 413, 'IMAGE_TOO_LARGE'));
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT') {
        return next(
          new AppError(
            'Only a single image file in the "avatar" field is allowed.',
            400,
            'INVALID_UPLOAD'
          )
        );
      }
      return next(new AppError('Invalid multipart upload payload.', 400, 'INVALID_UPLOAD'));
    }

    if (!req.file) {
      return next(new AppError('Please select a profile image to upload.', 400, 'AVATAR_REQUIRED'));
    }

    try {
      req.validatedImage = validateUploadedImageFile(req.file);
    } catch (validationError) {
      return next(validationError);
    }

    return next();
  });
};
