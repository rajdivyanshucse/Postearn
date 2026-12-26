import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import api, { clearStoredCsrfToken, getStoredCsrfToken, setStoredCsrfToken } from '../services/api.js';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';
import ProtectedRoute from '../components/auth/ProtectedRoute.jsx';
import Login from '../pages/Login.jsx';

const sampleUser = {
  _id: '660f112233445566778899aa',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav@example.com',
  bio: '',
  profileImage: { url: '' },
  followersCount: 0,
  followingCount: 0,
};

const renderAppAt = (initialEntries = ['/']) =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );

describe('Frontend Authentication System', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearStoredCsrfToken();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('renders Login page and redirects unauthenticated visitors away from /', async () => {
    vi.spyOn(api, 'get').mockRejectedValueOnce({
      response: { status: 401, data: { error: { code: 'AUTH_REQUIRED', message: 'Authentication required.' } } },
    });

    renderAppAt(['/']);

    expect(await screen.findByRole('heading', { name: /log in to postearn/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email or username/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
  });

  it('renders Signup page with all required fields', async () => {
    vi.spyOn(api, 'get').mockRejectedValueOnce({
      response: { status: 401, data: { error: { code: 'AUTH_REQUIRED' } } },
    });

    renderAppAt(['/signup']);

    expect(await screen.findByRole('heading', { name: /create your postearn account/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^username$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^email$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^confirm password$/i)).toBeInTheDocument();
  });

  it('validates required login fields before calling API', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { status: 401 } });
    const postSpy = vi.spyOn(api, 'post');

    renderAppAt(['/login']);
    await screen.findByRole('heading', { name: /log in to postearn/i });

    await user.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByText(/please enter your email or username/i)).toBeInTheDocument();
    expect(screen.getByText(/please enter your password/i)).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('validates signup required fields, password strength, and confirmation mismatch', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { status: 401 } });
    const postSpy = vi.spyOn(api, 'post');

    renderAppAt(['/signup']);
    await screen.findByRole('heading', { name: /create your postearn account/i });

    await user.type(screen.getByLabelText(/full name/i), 'Aarav');
    await user.type(screen.getByLabelText(/^username$/i), 'aarav_1');
    await user.type(screen.getByLabelText(/^email$/i), 'aarav@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'weakpass');
    await user.type(screen.getByLabelText(/^confirm password$/i), 'different');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByText(/one uppercase letter, one lowercase letter, and one number/i)).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('toggles password visibility on click', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { status: 401 } });

    renderAppAt(['/login']);
    const passwordInput = await screen.findByLabelText(/^password$/i);
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });

  it('logs in successfully, keeps JWT out of web storage, and updates in-memory CSRF token', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/posts') {
        return Promise.resolve({ data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } } });
      }
      return Promise.reject({ response: { status: 401 } });
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { user: sampleUser, csrfToken: 'b'.repeat(64) } },
    });

    renderAppAt(['/login']);
    await screen.findByRole('heading', { name: /log in to postearn/i });

    await user.type(screen.getByLabelText(/email or username/i), 'aarav@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByRole('heading', { name: /^feed$/i })).toBeInTheDocument();
    expect(screen.getByText(/signed in as @aarav_sharma/i)).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith('/auth/login', {
      identifier: 'aarav@example.com',
      password: 'StrongPass1',
    });
    expect(getStoredCsrfToken()).toBe('b'.repeat(64));
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('shows generic error message on failed login', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { status: 401 } });
    vi.spyOn(api, 'post').mockRejectedValueOnce({
      response: { status: 401, data: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid credentials.' } } },
    });

    renderAppAt(['/login']);
    await screen.findByRole('heading', { name: /log in to postearn/i });

    await user.type(screen.getByLabelText(/email or username/i), 'aarav@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'WrongPass1');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/invalid credentials/i);
  });

  it('registers successfully and navigates to authenticated home', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/posts') {
        return Promise.resolve({ data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } } });
      }
      return Promise.reject({ response: { status: 401 } });
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { user: sampleUser, csrfToken: 'c'.repeat(64) } },
    });

    renderAppAt(['/signup']);
    await screen.findByRole('heading', { name: /create your postearn account/i });

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Sharma');
    await user.type(screen.getByLabelText(/^username$/i), 'aarav_sharma');
    await user.type(screen.getByLabelText(/^email$/i), 'aarav@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await user.type(screen.getByLabelText(/^confirm password$/i), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect(await screen.findByRole('heading', { name: /^feed$/i })).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith('/auth/register', {
      name: 'Aarav Sharma',
      username: 'aarav_sharma',
      email: 'aarav@example.com',
      password: 'StrongPass1',
    });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('displays duplicate email and username errors from backend', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { status: 401 } });
    vi.spyOn(api, 'post')
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: { error: { code: 'DUPLICATE_EMAIL', message: 'An account with this email already exists.' } },
        },
      })
      .mockRejectedValueOnce({
        response: {
          status: 409,
          data: { error: { code: 'DUPLICATE_USERNAME', message: 'This username is already taken.' } },
        },
      });

    renderAppAt(['/signup']);
    await screen.findByRole('heading', { name: /create your postearn account/i });

    await user.type(screen.getByLabelText(/full name/i), 'Aarav Sharma');
    await user.type(screen.getByLabelText(/^username$/i), 'aarav_sharma');
    await user.type(screen.getByLabelText(/^email$/i), 'aarav@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await user.type(screen.getByLabelText(/^confirm password$/i), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /create account/i }));

    expect((await screen.findAllByText(/email already exists/i)).length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: /create account/i }));
    expect((await screen.findAllByText(/username is already taken/i)).length).toBeGreaterThanOrEqual(1);
  });

  it('restores session using /api/auth/me and redirects authenticated users away from /login', async () => {
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: sampleUser } } });
      }
      return Promise.resolve({ data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } } });
    });

    renderAppAt(['/login']);

    expect(await screen.findByRole('heading', { name: /^feed$/i })).toBeInTheDocument();
    expect(getSpy.mock.calls.filter(([u]) => u === '/auth/me').length).toBe(1);
  });

  it('preserves intended protected destination and redirects there after login', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockRejectedValueOnce({ response: { status: 401 } });
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { user: sampleUser, csrfToken: 'd'.repeat(64) } },
    });

    render(
      <MemoryRouter initialEntries={['/protected-demo?tab=all']}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              path="/protected-demo"
              element={
                <ProtectedRoute>
                  <h1>Protected Destination</h1>
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: /log in to postearn/i })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/email or username/i), 'aarav_sharma');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByRole('heading', { name: /protected destination/i })).toBeInTheDocument();
  });

  it('logs out cleanly, clears user state, and does not fake success on network failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: sampleUser } } });
      }
      return Promise.resolve({ data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } } });
    });
    const postSpy = vi
      .spyOn(api, 'post')
      .mockRejectedValueOnce({ code: 'ERR_NETWORK' })
      .mockResolvedValueOnce({ data: { success: true, data: { csrfToken: 'e'.repeat(64) } } });

    renderAppAt(['/']);
    await screen.findByRole('heading', { name: /^feed$/i });

    // Network failure must keep user signed in and show error
    await user.click(screen.getByRole('button', { name: /log out/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    expect(screen.getByRole('heading', { name: /^feed$/i })).toBeInTheDocument();

    // Successful logout clears state and redirects to /login
    await user.click(screen.getByRole('button', { name: /log out/i }));
    expect(await screen.findByRole('heading', { name: /log in to postearn/i })).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith('/auth/logout');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('attaches X-CSRF-Token header via Axios request interceptor and retries once on INVALID_CSRF_TOKEN', async () => {
    const sentHeaders = [];
    let attempt = 0;

    api.defaults.adapter = async (config) => {
      if (config.url === '/auth/csrf-token') {
        attempt += 1;
        return {
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
          data: { success: true, data: { csrfToken: attempt === 1 ? '1'.repeat(64) : '2'.repeat(64) } },
        };
      }

      sentHeaders.push(config.headers['X-CSRF-Token']);
      if (sentHeaders.length === 1) {
        const err = new Error('CSRF mismatch');
        err.config = config;
        err.response = {
          status: 403,
          data: { success: false, error: { code: 'INVALID_CSRF_TOKEN', message: 'Invalid CSRF token.' } },
        };
        throw err;
      }

      return {
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
        data: { success: true, data: { ok: true } },
      };
    };

    try {
      setStoredCsrfToken('');
      const response = await api.post('/auth/logout');
      await waitFor(() => expect(response.data.data.ok).toBe(true));
      expect(sentHeaders).toEqual(['1'.repeat(64), '2'.repeat(64)]);
      expect(getStoredCsrfToken()).toBe('2'.repeat(64));
      expect(api.defaults.withCredentials).toBe(true);
    } finally {
      delete api.defaults.adapter;
    }
  });
});
