import AppError from './appError.js';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MIME_TO_FORMAT = Object.freeze({
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
});

export const detectImageMimeFromBuffer = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  const riffHeader = buffer.toString('ascii', 0, 4);
  const webpHeader = buffer.toString('ascii', 8, 12);
  if (riffHeader === 'RIFF' && webpHeader === 'WEBP') {
    return 'image/webp';
  }

  return null;
};

export const validateUploadedImageFile = (file) => {
  if (!file) {
    return null;
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
    throw new AppError(
      'Unsupported image format. Only JPEG, PNG, and WebP images are allowed.',
      415,
      'UNSUPPORTED_IMAGE_TYPE'
    );
  }

  if (!Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new AppError('Uploaded image file is empty or malformed.', 400, 'INVALID_IMAGE');
  }

  if (file.buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new AppError('Image must be 5 MB or smaller.', 413, 'IMAGE_TOO_LARGE');
  }

  const detectedMime = detectImageMimeFromBuffer(file.buffer);
  if (!detectedMime || !ALLOWED_IMAGE_MIME_TYPES.includes(detectedMime)) {
    throw new AppError(
      'Uploaded file is not a valid JPEG, PNG, or WebP image.',
      415,
      'INVALID_IMAGE_SIGNATURE'
    );
  }

  if (detectedMime !== file.mimetype) {
    throw new AppError(
      'Uploaded file content does not match its declared image type.',
      415,
      'INVALID_IMAGE_SIGNATURE'
    );
  }

  return {
    buffer: file.buffer,
    mimeType: detectedMime,
    format: MIME_TO_FORMAT[detectedMime],
    size: file.buffer.length,
  };
};
