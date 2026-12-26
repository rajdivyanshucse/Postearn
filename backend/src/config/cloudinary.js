import { v2 as cloudinary } from 'cloudinary';
import env from './env.js';

const getCloudinaryCredentials = () => ({
  cloudName: process.env.CLOUDINARY_CLOUD_NAME || env.cloudinary.cloudName || '',
  apiKey: process.env.CLOUDINARY_API_KEY || env.cloudinary.apiKey || '',
  apiSecret: process.env.CLOUDINARY_API_SECRET || env.cloudinary.apiSecret || '',
});

export const isCloudinaryConfigured = () => {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
};

export const configureCloudinaryIfReady = () => {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) {
    return false;
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
  return true;
};

configureCloudinaryIfReady();

export default cloudinary;
