import mongoose from 'mongoose';
import env from './env.js';

const READY_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

let connectionPromise = null;
let listenersRegistered = false;

const registerConnectionListeners = () => {
  if (listenersRegistered) {
    return;
  }

  listenersRegistered = true;

  mongoose.connection.on('connected', () => {
    console.log('MongoDB connected successfully.');
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('MongoDB disconnected.');
  });

  mongoose.connection.on('error', (error) => {
    // Log message only to avoid exposing connection strings or credentials
    console.error('MongoDB connection error:', error.message);
  });
};

export const getDatabaseStatus = () => {
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    state: READY_STATES[readyState] || 'unknown',
  };
};

export const connectDB = async (uriOverride) => {
  const uri = typeof uriOverride === 'string' ? uriOverride.trim() : env.mongoUri.trim();

  if (!uri) {
    const error = new Error('MONGODB_URI is not configured. Refusing to start without database URI.');
    error.code = 'MONGODB_URI_MISSING';
    throw error;
  }

  registerConnectionListeners();

  // Reuse existing active connection
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  // Share an in-flight connection attempt to prevent duplicate connections
  if (connectionPromise) {
    return connectionPromise;
  }

  connectionPromise = mongoose
    .connect(uri, {
      serverSelectionTimeoutMS: 10000,
    })
    .then(() => mongoose.connection)
    .finally(() => {
      connectionPromise = null;
    });

  return connectionPromise;
};

export const disconnectDB = async () => {
  connectionPromise = null;

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};
