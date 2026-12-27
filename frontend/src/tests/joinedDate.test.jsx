import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api.js';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';
import { formatJoinedDate } from '../utils/profileValidation.js';

const ownUser = {
  _id: '660f112233445566778899aa',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav@example.com',
  bio: 'Full stack dev',
  profileImage: { url: '' },
  followersCount: 3,
  followingCount: 5,
  createdAt: '2026-12-27T05:00:00.000Z',
};

const otherUser = {
  _id: '660f112233445566778899bb',
  name: 'Priya Verma',
  username: 'priya_v',
  bio: 'Product designer',
  profileImage: { url: '' },
  followersCount: 12,
  followingCount: 4,
  createdAt: '2026-09-05T23:55:00.000Z',
};

const emptyPostsResponse = {
  data: {
    success: true,
    data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } },
  },
};

const renderAt = (initialPath) =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );

describe('Phase 23 — Account Creation Date / Member Since', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  it('formats timestamps consistently as DD MMM YYYY in UTC', () => {
    expect(formatJoinedDate('2026-12-27T05:00:00.000Z')).toBe('27 Dec 2026');
    expect(formatJoinedDate('2026-09-05T23:55:00.000Z')).toBe('05 Sep 2026');
    expect(formatJoinedDate('2026-01-01T00:00:00.000Z')).toBe('01 Jan 2026');
  });

  it('returns empty string for missing or invalid timestamps', () => {
    expect(formatJoinedDate(undefined)).toBe('');
    expect(formatJoinedDate(null)).toBe('');
    expect(formatJoinedDate('')).toBe('');
    expect(formatJoinedDate('not-a-valid-date')).toBe('');
  });

  it('displays "Joined 27 Dec 2026" on own profile with semantic <time> element', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me' || url === '/profiles/aarav_sharma') {
        return Promise.resolve({ data: { success: true, data: { user: ownUser } } });
      }
      if (url === `/users/${ownUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/aarav_sharma');

    expect(await screen.findByRole('heading', { name: 'Aarav Sharma' })).toBeInTheDocument();
    const timeEl = screen.getByText('27 Dec 2026');
    expect(timeEl.tagName).toBe('TIME');
    expect(timeEl).toHaveAttribute('datetime', '2026-12-27T05:00:00.000Z');
    expect(screen.getByText(/joined/i)).toHaveTextContent('Joined 27 Dec 2026');
  });

  it('displays joined date on another user public profile', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: ownUser } } });
      }
      if (url === '/profiles/priya_v') {
        return Promise.resolve({ data: { success: true, data: { user: otherUser } } });
      }
      if (url === `/users/${otherUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/priya_v');

    expect(await screen.findByRole('heading', { name: 'Priya Verma' })).toBeInTheDocument();
    expect(screen.getByText(/joined/i)).toHaveTextContent('Joined 05 Sep 2026');
  });

  it('hides joined metadata cleanly when createdAt is missing', async () => {
    const noDateUser = { ...otherUser, createdAt: undefined };
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: ownUser } } });
      }
      if (url === '/profiles/priya_v') {
        return Promise.resolve({ data: { success: true, data: { user: noDateUser } } });
      }
      if (url === `/users/${otherUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/priya_v');

    expect(await screen.findByRole('heading', { name: 'Priya Verma' })).toBeInTheDocument();
    expect(screen.queryByText(/joined/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/invalid date/i)).not.toBeInTheDocument();
  });

  it('hides joined metadata cleanly when createdAt is invalid', async () => {
    const badDateUser = { ...otherUser, createdAt: 'invalid-timestamp' };
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: ownUser } } });
      }
      if (url === '/profiles/priya_v') {
        return Promise.resolve({ data: { success: true, data: { user: badDateUser } } });
      }
      if (url === `/users/${otherUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/priya_v');

    expect(await screen.findByRole('heading', { name: 'Priya Verma' })).toBeInTheDocument();
    expect(screen.queryByText(/joined/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/invalid date/i)).not.toBeInTheDocument();
  });

  it('keeps joined metadata visible across all five themes', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me' || url === '/profiles/aarav_sharma') {
        return Promise.resolve({ data: { success: true, data: { user: ownUser } } });
      }
      if (url === `/users/${ownUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/aarav_sharma');
    expect(await screen.findByText(/joined/i)).toHaveTextContent('Joined 27 Dec 2026');

    for (const [label, id] of [
      ['Light', 'light'],
      ['Dark', 'dark'],
      ['Midnight Blue', 'midnight'],
      ['Emerald', 'emerald'],
      ['Sunset', 'sunset'],
    ]) {
      await user.click(screen.getByRole('button', { name: /change theme/i }));
      await user.click(screen.getByRole('option', { name: new RegExp(`^${label}$`, 'i') }));
      expect(document.documentElement.getAttribute('data-theme')).toBe(id);
      expect(screen.getByText(/joined/i)).toBeVisible();
    }
  });
});
