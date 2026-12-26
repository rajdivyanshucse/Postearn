import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { clearStoredCsrfToken } from '../services/api.js';

afterEach(() => {
  cleanup();
  clearStoredCsrfToken();
  localStorage.clear();
  sessionStorage.clear();
});
