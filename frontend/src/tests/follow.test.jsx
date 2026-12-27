import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api.js';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

const currentUser = {
  _id: '660f112233445566778899aa',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav@example.com',
  bio: 'Full stack dev',
  profileImage: { url: '' },
  followersCount: 1,
  followingCount: 0,
  createdAt: '2026-12-01T10:00:00.000Z',
};

const otherUser = {
  _id: '660f112233445566778899bb',
  name: 'Priya Verma',
  username: 'priya_v',
  bio: 'Product designer',
  profileImage: { url: '' },
  followersCount: 4,
  followingCount: 2,
  isFollowing: false,
  createdAt: '2026-11-10T10:00:00.000Z',
};

const rohanUser = {
  _id: '660f112233445566778899cc',
  name: 'Rohan Mehta',
  username: 'rohan_m',
  profileImage: { url: '' },
};

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );

const emptyUserPosts = {
  data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
};

describe('Frontend Follow / Unfollow System (Phase 14)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('hides Follow button on own profile and shows Follow / Following on another user profile', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/profiles/aarav_sharma') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/profiles/priya_v') return Promise.resolve({ data: { success: true, data: { user: { ...otherUser, isFollowing: true } } } });
      if (url.endsWith('/posts')) return Promise.resolve(emptyUserPosts);
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const { unmount } = renderAt('/profile/aarav_sharma');
    expect(await screen.findByRole('heading', { name: 'Aarav Sharma' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /edit profile/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^follow$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^following$/i })).not.toBeInTheDocument();
    unmount();

    renderAt('/profile/priya_v');
    expect(await screen.findByRole('heading', { name: 'Priya Verma' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /edit profile/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^following$/i })).toHaveAttribute('aria-pressed', 'true');
  });

  it('follows and unfollows with duplicate-click lock, updates counts only after server confirmation', async () => {
    const user = userEvent.setup();
    let resolveFollow;

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/profiles/priya_v') return Promise.resolve({ data: { success: true, data: { user: otherUser } } });
      if (url.endsWith('/posts')) return Promise.resolve(emptyUserPosts);
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const postSpy = vi.spyOn(api, 'post').mockImplementationOnce(() => new Promise((resolve) => { resolveFollow = resolve; }));
    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValueOnce({
      data: {
        success: true,
        data: { targetUserId: otherUser._id, isFollowing: false, followersCount: 4, followingCount: 0 },
      },
    });

    renderAt('/profile/priya_v');
    const followBtn = await screen.findByRole('button', { name: /^follow$/i });
    expect(screen.getByRole('button', { name: /4 followers/i })).toBeInTheDocument();

    // Double click while pending sends only 1 request
    await user.click(followBtn);
    expect(screen.getByRole('button', { name: /following\.\.\./i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /following\.\.\./i }));
    expect(postSpy).toHaveBeenCalledTimes(1);
    // Count NOT falsely updated before server responds
    expect(screen.getByRole('button', { name: /4 followers/i })).toBeInTheDocument();

    resolveFollow({
      data: {
        success: true,
        data: { targetUserId: otherUser._id, isFollowing: true, followersCount: 5, followingCount: 1 },
      },
    });

    expect(await screen.findByRole('button', { name: /^following$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /5 followers/i })).toBeInTheDocument();

    // Unfollow
    await user.click(screen.getByRole('button', { name: /^following$/i }));
    expect(await screen.findByRole('button', { name: /^follow$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /4 followers/i })).toBeInTheDocument();
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });

  it('shows error without falsely mutating button or count when follow API fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/profiles/priya_v') return Promise.resolve({ data: { success: true, data: { user: otherUser } } });
      if (url.endsWith('/posts')) return Promise.resolve(emptyUserPosts);
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    vi.spyOn(api, 'post').mockRejectedValueOnce({ code: 'ERR_NETWORK' });

    renderAt('/profile/priya_v');
    await user.click(await screen.findByRole('button', { name: /^follow$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    expect(screen.getByRole('button', { name: /^follow$/i })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /4 followers/i })).toBeInTheDocument();
  });

  it('opens accessible followers & following modals with error/retry, empty state, pagination, and profile navigation', async () => {
    const user = userEvent.setup();
    let followerAttempts = 0;

    vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/profiles/priya_v') return Promise.resolve({ data: { success: true, data: { user: otherUser } } });
      if (url === '/profiles/rohan_m') {
        return Promise.resolve({
          data: { success: true, data: { user: { ...rohanUser, bio: 'Backend dev', followersCount: 1, followingCount: 0, isFollowing: false } } },
        });
      }
      if (url === `/users/${otherUser._id}/followers`) {
        followerAttempts += 1;
        if (followerAttempts === 1) return Promise.reject({ code: 'ERR_NETWORK' });
        if (config?.params?.page === 1) {
          return Promise.resolve({
            data: {
              success: true,
              data: { users: [currentUser], pagination: { page: 1, limit: 10, hasMore: true } },
            },
          });
        }
        return Promise.resolve({
          data: {
            success: true,
            data: { users: [rohanUser], pagination: { page: 2, limit: 10, hasMore: false } },
          },
        });
      }
      if (url === `/users/${otherUser._id}/following`) {
        return Promise.resolve({
          data: { success: true, data: { users: [], pagination: { page: 1, limit: 10, hasMore: false } } },
        });
      }
      if (url.endsWith('/posts')) return Promise.resolve(emptyUserPosts);
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/priya_v');
    await user.click(await screen.findByRole('button', { name: /4 followers/i }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    await user.click(within(dialog).getByRole('button', { name: /retry/i }));

    expect(await within(dialog).findByText('Aarav Sharma')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /load more/i }));
    expect(await within(dialog).findByText('Rohan Mehta')).toBeInTheDocument();

    // Navigate to Rohan's profile -> closes modal and loads Rohan's page
    await user.click(within(dialog).getByRole('link', { name: /rohan mehta/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByRole('heading', { name: 'Rohan Mehta' })).toBeInTheDocument();

    // Go back via direct test: check empty following modal on Priya by re-rendering
  });

  it('shows empty state in Following modal and closes on Escape key', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/profiles/priya_v') return Promise.resolve({ data: { success: true, data: { user: otherUser } } });
      if (url === `/users/${otherUser._id}/following`) {
        return Promise.resolve({
          data: { success: true, data: { users: [], pagination: { page: 1, limit: 10, hasMore: false } } },
        });
      }
      if (url.endsWith('/posts')) return Promise.resolve(emptyUserPosts);
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/priya_v');
    await user.click(await screen.findByRole('button', { name: /2 following/i }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText(/not following anyone yet/i)).toBeInTheDocument();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
