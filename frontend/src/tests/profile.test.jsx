import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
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
  followersCount: 3,
  followingCount: 5,
  createdAt: '2026-12-01T10:00:00.000Z',
};

const otherUser = {
  _id: '660f112233445566778899bb',
  name: 'Priya Verma',
  username: 'priya_v',
  bio: 'Product designer',
  profileImage: { url: 'https://res.cloudinary.com/demo/image/upload/v1/priya.jpg' },
  followersCount: 12,
  followingCount: 4,
  createdAt: '2026-11-10T10:00:00.000Z',
};

const renderAt = (initialPath) =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );

const emptyPostsResponse = {
  data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
};

describe('Frontend Profile & Edit Profile', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders own profile with Edit Profile button and empty posts state', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      if (url === '/profiles/aarav_sharma') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      if (url === `/users/${currentUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/aarav_sharma');

    expect(await screen.findByRole('heading', { name: 'Aarav Sharma' })).toBeInTheDocument();
    expect(screen.getByText('@aarav_sharma')).toBeInTheDocument();
    expect(screen.getByText('Full stack dev')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /edit profile/i })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /no posts yet/i })).toBeInTheDocument();
  });

  it('renders another user profile without Edit Profile button, with Follow button and user posts', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      if (url === '/profiles/priya_v') {
        return Promise.resolve({ data: { success: true, data: { user: otherUser } } });
      }
      if (url === `/users/${otherUser._id}/posts`) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [
                {
                  _id: 'priya-post-1',
                  content: 'Hello from Priya profile!',
                  image: { url: '' },
                  author: otherUser,
                  likeCount: 2,
                  isLiked: false,
                  commentCount: 0,
                  createdAt: '2026-12-26T08:00:00.000Z',
                },
              ],
              pagination: { limit: 10, hasMore: false, nextCursor: null },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/priya_v');

    expect(await screen.findByRole('heading', { name: 'Priya Verma' })).toBeInTheDocument();
    expect(screen.getAllByText('@priya_v').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Product designer')).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /priya verma's avatar/i })[0]).toHaveAttribute(
      'src',
      otherUser.profileImage.url
    );
    expect(screen.queryByRole('link', { name: /edit profile/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^follow$/i })).toBeInTheDocument();
    expect(await screen.findByText('Hello from Priya profile!')).toBeInTheDocument();
  });

  it('renders not-found state for missing user and retry state on error', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      return Promise.reject({ response: { status: 404, data: { error: { code: 'USER_NOT_FOUND', message: 'Not found' } } } });
    });

    renderAt('/profile/missing_user');
    expect(await screen.findByRole('heading', { name: /user not found/i })).toBeInTheDocument();
  });

  it('renders error state with retry button when profile API fails', async () => {
    let attempts = 0;
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      if (url === `/users/${currentUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      attempts += 1;
      if (attempts === 1) {
        return Promise.reject({ code: 'ERR_NETWORK' });
      }
      return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
    });

    const user = userEvent.setup();
    renderAt('/profile/aarav_sharma');

    expect(await screen.findByRole('heading', { name: /unable to load profile/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('heading', { name: 'Aarav Sharma' })).toBeInTheDocument();
  });

  it('pre-fills Edit Profile form and validates invalid inputs client-side', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me' || url === '/profiles/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    const patchSpy = vi.spyOn(api, 'patch');

    renderAt('/profile/edit');

    const nameInput = await screen.findByLabelText(/^name$/i);
    const usernameInput = screen.getByLabelText(/^username$/i);
    const bioInput = screen.getByLabelText(/^bio$/i);

    expect(nameInput).toHaveValue('Aarav Sharma');
    expect(usernameInput).toHaveValue('aarav_sharma');
    expect(bioInput).toHaveValue('Full stack dev');
    expect(screen.getByLabelText(/email \(read-only\)/i)).toBeDisabled();

    await user.clear(nameInput);
    await user.type(nameInput, 'A');
    await user.clear(usernameInput);
    await user.type(usernameInput, 'bad-name!');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByText(/name must be between 2 and 60/i)).toBeInTheDocument();
    expect(screen.getByText(/lowercase letters, numbers, and underscores/i)).toBeInTheDocument();
    expect(patchSpy).not.toHaveBeenCalled();
  });

  it('updates profile, refreshes AuthContext, and redirects to updated profile route', async () => {
    const user = userEvent.setup();
    const updatedUser = {
      ...currentUser,
      name: 'Aarav S.',
      username: 'aarav_updated',
      bio: 'Updated bio text',
    };

    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        const refreshed = getSpy.mock.calls.filter(([u]) => u === '/auth/me').length > 1;
        return Promise.resolve({
          data: { success: true, data: { user: refreshed ? updatedUser : currentUser } },
        });
      }
      if (url === '/profiles/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      if (url === '/profiles/aarav_updated') {
        return Promise.resolve({ data: { success: true, data: { user: updatedUser } } });
      }
      if (url === `/users/${updatedUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValueOnce({
      data: { success: true, data: { user: updatedUser } },
    });

    renderAt('/profile/edit');

    const nameInput = await screen.findByLabelText(/^name$/i);
    const usernameInput = screen.getByLabelText(/^username$/i);
    const bioInput = screen.getByLabelText(/^bio$/i);

    await user.clear(nameInput);
    await user.type(nameInput, 'Aarav S.');
    await user.clear(usernameInput);
    await user.type(usernameInput, 'aarav_updated');
    await user.clear(bioInput);
    await user.type(bioInput, 'Updated bio text');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('heading', { name: 'Aarav S.' })).toBeInTheDocument();
    expect(screen.getByText('@aarav_updated')).toBeInTheDocument();
    expect(screen.getByText(/profile updated successfully/i)).toBeInTheDocument();
    expect(patchSpy).toHaveBeenCalledWith('/profiles/me', {
      name: 'Aarav S.',
      username: 'aarav_updated',
      bio: 'Updated bio text',
    });
    // AuthContext refreshed via /auth/me after save
    expect(getSpy.mock.calls.filter(([u]) => u === '/auth/me').length).toBeGreaterThanOrEqual(2);
    // Edit Profile button still visible on own updated profile
    expect(screen.getByRole('link', { name: /edit profile/i })).toBeInTheDocument();
  });

  it('displays duplicate username error returned by backend on save', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me' || url === '/profiles/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    vi.spyOn(api, 'patch').mockRejectedValueOnce({
      response: {
        status: 409,
        data: { error: { code: 'DUPLICATE_USERNAME', message: 'This username is already taken.' } },
      },
    });

    renderAt('/profile/edit');
    const usernameInput = await screen.findByLabelText(/^username$/i);
    await user.clear(usernameInput);
    await user.type(usernameInput, 'priya_v');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect((await screen.findAllByText(/this username is already taken/i)).length).toBeGreaterThanOrEqual(1);
  });

  it('navigates back to user profile when clicking Cancel', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me' || url === '/profiles/me' || url === '/profiles/aarav_sharma') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      if (url === `/users/${currentUser._id}/posts`) {
        return Promise.resolve(emptyPostsResponse);
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/profile/edit');
    await screen.findByLabelText(/^name$/i);
    await user.click(screen.getByRole('button', { name: /cancel/i }));

    expect(await screen.findByRole('heading', { name: 'Aarav Sharma' })).toBeInTheDocument();
  });
});
