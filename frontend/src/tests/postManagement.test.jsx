import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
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
  profileImage: { url: '' },
};

const otherUser = {
  _id: '660f112233445566778899bb',
  name: 'Priya Verma',
  username: 'priya_v',
  profileImage: { url: '' },
};

const ownPost = {
  _id: 'own-p1',
  content: 'My original post text',
  image: { url: '' },
  author: {
    _id: currentUser._id,
    name: currentUser.name,
    username: currentUser.username,
    profileImage: { url: '' },
  },
  likeCount: 1,
  isLiked: false,
  commentCount: 0,
  createdAt: '2026-12-26T08:00:00.000Z',
};

const otherPost = {
  _id: 'other-p1',
  content: 'Someone else post',
  image: { url: '' },
  author: otherUser,
  likeCount: 0,
  isLiked: false,
  commentCount: 0,
  createdAt: '2026-12-26T07:00:00.000Z',
};

const renderAt = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );

describe('Frontend Post Management & Share (Phase 16)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('shows Post actions menu strictly on own posts, not on other users posts', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      return Promise.resolve({
        data: {
          success: true,
          data: { posts: [ownPost, otherPost], pagination: { limit: 10, hasMore: false, nextCursor: null } },
        },
      });
    });

    renderAt('/');
    expect(await screen.findByText('My original post text')).toBeInTheDocument();
    expect(screen.getByText('Someone else post')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /post actions/i }).length).toBe(1);
  });

  it('edits own post with validation, preserves original on error, and updates after server confirms', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      return Promise.resolve({
        data: {
          success: true,
          data: { posts: [ownPost], pagination: { limit: 10, hasMore: false, nextCursor: null } },
        },
      });
    });

    const patchSpy = vi
      .spyOn(api, 'patch')
      .mockRejectedValueOnce({ code: 'ERR_NETWORK' })
      .mockResolvedValueOnce({
        data: { success: true, data: { post: { ...ownPost, content: 'Updated post text' } } },
      });

    renderAt('/');
    await user.click(await screen.findByRole('button', { name: /post actions/i }));
    await user.click(screen.getByRole('menuitem', { name: /edit post/i }));

    const textarea = screen.getByLabelText(/edit post content/i);
    const saveBtn = screen.getByRole('button', { name: /save changes/i });

    // Unchanged draft disables Save
    expect(saveBtn).toBeDisabled();

    // Empty on text-only post disables Save and shows validation alert
    await user.clear(textarea);
    expect(saveBtn).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/must contain text, an image, or both/i);

    // Failed request keeps editor open with error
    await user.type(textarea, 'Updated post text');
    await user.click(saveBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    expect(textarea).toHaveValue('Updated post text');

    // Retry succeeds -> updates post
    await user.click(saveBtn);
    expect(await screen.findByText('Updated post text')).toBeInTheDocument();
    expect(patchSpy).toHaveBeenCalledTimes(2);
  });

  it('requires confirmation before deleting, guards duplicates, keeps post on failure, and removes on success', async () => {
    const user = userEvent.setup();
    let resolveDelete;

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      return Promise.resolve({
        data: {
          success: true,
          data: { posts: [ownPost], pagination: { limit: 10, hasMore: false, nextCursor: null } },
        },
      });
    });

    const deleteSpy = vi
      .spyOn(api, 'delete')
      .mockRejectedValueOnce({ code: 'ERR_NETWORK' })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveDelete = resolve; }));

    renderAt('/');
    await user.click(await screen.findByRole('button', { name: /post actions/i }));
    await user.click(screen.getByRole('menuitem', { name: /delete post/i }));

    // Cancel leaves post untouched
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(deleteSpy).not.toHaveBeenCalled();

    // Confirm fails -> post stays visible
    await user.click(screen.getByRole('button', { name: /post actions/i }));
    await user.click(screen.getByRole('menuitem', { name: /delete post/i }));
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    expect(screen.getByText('My original post text')).toBeInTheDocument();

    // Retry with duplicate-click lock
    await user.click(screen.getByRole('button', { name: /confirm delete/i }));
    expect(screen.getByRole('button', { name: /deleting\.\.\./i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /deleting\.\.\./i }));
    expect(deleteSpy).toHaveBeenCalledTimes(2);

    resolveDelete({ data: { success: true, data: { postId: ownPost._id } } });
    await waitFor(() => expect(screen.queryByText('My original post text')).not.toBeInTheDocument());
  });

  it('supports Web Share API and clipboard copy fallback, and loads /posts/:postId detail route', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === `/posts/${ownPost._id}`) {
        return Promise.resolve({ data: { success: true, data: { post: ownPost } } });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    // Clipboard fallback when navigator.share is undefined
    const origShare = navigator.share;
    const origClipboard = navigator.clipboard;
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    const { unmount } = renderAt(`/posts/${ownPost._id}`);
    expect(await screen.findByText('My original post text')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /share post/i }));
    expect(await screen.findByText(/link copied!/i)).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining(`/posts/${ownPost._id}`));
    unmount();

    // Web Share API path
    const shareMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { value: shareMock, configurable: true });
    renderAt(`/posts/${ownPost._id}`);
    await user.click(await screen.findByRole('button', { name: /share post/i }));
    expect(await screen.findByText(/shared!/i)).toBeInTheDocument();
    expect(shareMock).toHaveBeenCalledTimes(1);

    Object.defineProperty(navigator, 'share', { value: origShare, configurable: true });
    Object.defineProperty(navigator, 'clipboard', { value: origClipboard, configurable: true });
  });
});
