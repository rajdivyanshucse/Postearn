import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';
import { cleanup, configure } from '@testing-library/react';
import { clearStoredCsrfToken } from '../services/api.js';

configure({ asyncUtilTimeout: 3000 });

afterEach(() => {
  cleanup();
  clearStoredCsrfToken();
  localStorage.clear();
  sessionStorage.clear();
});
