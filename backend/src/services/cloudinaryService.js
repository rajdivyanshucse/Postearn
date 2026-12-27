import cloudinary, { configureCloudinaryIfReady, isCloudinaryConfigured } from '../config/cloudinary.js';
import AppError from '../utils/appError.js';

export const POST_IMAGES_FOLDER = 'postearn/posts';
export const PROFILE_IMAGES_FOLDER = 'postearn/profiles';

const assertConfigured = () => {
  configureCloudinaryIfReady();
  if (!isCloudinaryConfigured()) {
    throw new AppError(
      'Image upload service is not configured on the server.',
      503,
      'CLOUDINARY_NOT_CONFIGURED'
    );
  }
};

const uploadImageBuffer = async (buffer, { folder, transformation }) => {
  assertConfigured();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        transformation,
      },
      (error, result) => {
        if (error || !result?.secure_url || !result?.public_id) {
          return reject(
            new AppError(
              'Failed to upload image. Please try again.',
              502,
              'CLOUDINARY_UPLOAD_FAILED'
            )
          );
        }

        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    stream.end(buffer);
  });
};

export const uploadPostImage = async (buffer) =>
  uploadImageBuffer(buffer, {
    folder: POST_IMAGES_FOLDER,
    transformation: [
      { width: 1280, height: 1280, crop: 'limit' },
      { quality: 'auto:good', fetch_format: 'auto' },
    ],
  });

export const uploadProfileImage = async (buffer) =>
  uploadImageBuffer(buffer, {
    folder: PROFILE_IMAGES_FOLDER,
    transformation: [
      { width: 400, height: 400, crop: 'fill', gravity: 'face' },
      { quality: 'auto:good', fetch_format: 'auto' },
    ],
  });

export const deleteCloudinaryAsset = async (publicId) => {
  if (!publicId || typeof publicId !== 'string') {
    return { ok: true, skipped: true };
  }

  configureCloudinaryIfReady();
  if (!isCloudinaryConfigured()) {
    console.warn('Skipping Cloudinary cleanup: service is not configured.');
    return { ok: false, skipped: true };
  }

  try {
    const result = await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
    if (result && result.result && result.result !== 'ok' && result.result !== 'not found') {
      console.error('Cloudinary asset cleanup returned unexpected status.');
      return { ok: false };
    }
    return { ok: true };
  } catch (error) {
    // Log sanitized message only — never expose secrets
    console.error('Failed to clean up Cloudinary asset:', error?.message || 'Unknown error');
    return { ok: false };
  }
};
