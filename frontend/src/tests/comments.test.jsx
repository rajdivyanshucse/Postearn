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

const samplePost = {
  _id: 'p1',
  content: 'Post with comments',
  image: { url: '' },
  author: otherUser,
  likeCount: 2,
  isLiked: false,
  commentCount: 2,
  createdAt: '2026-12-26T08:00:00.000Z',
};

const ownComment = {
  _id: 'c1',
  text: 'My own comment',
  author: {
    _id: currentUser._id,
    name: currentUser.name,
    username: currentUser.username,
    profileImage: { url: '' },
  },
  createdAt: '2026-12-26T08:10:00.000Z',
};

const otherComment = {
  _id: 'c2',
  text: 'Someone else comment',
  author: otherUser,
  createdAt: '2026-12-26T08:12:00.000Z',
};

const renderFeed = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );

describe('Frontend Comments System (Phase 12)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders comment count, opens/closes comments, fetches once, and shows delete ONLY for own comments', async () => {
    const user = userEvent.setup();
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts') {
        return Promise.resolve({
          data: { success: true, data: { posts: [samplePost], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
        });
      }
      if (url === '/posts/p1/comments') {
        return Promise.resolve({
          data: { success: true, data: { comments: [ownComment, otherComment], pagination: { page: 1, limit: 10, hasMore: false } } },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderFeed();

    const commentsBtn = await screen.findByRole('button', { name: /comments \(2\)/i });
    await user.click(commentsBtn);

    expect(await screen.findByText('My own comment')).toBeInTheDocument();
    expect(screen.getByText('Someone else comment')).toBeInTheDocument();
    // Only 1 Delete button (for ownComment, NOT otherComment)
    expect(screen.getAllByRole('button', { name: /delete comment/i }).length).toBe(1);

    // Close and reopen: preserves loaded comments without refetching
    await user.click(screen.getByRole('button', { name: /comments \(2\)/i }));
    expect(screen.queryByText('My own comment')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /comments \(2\)/i }));
    expect(screen.getByText('My own comment')).toBeInTheDocument();
    expect(getSpy.mock.calls.filter(([u]) => u === '/posts/p1/comments').length).toBe(1);
  });

  it('handles empty state, fetch error, and retry', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts') {
        return Promise.resolve({
          data: { success: true, data: { posts: [{ ...samplePost, commentCount: 0 }], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
        });
      }
      attempts += 1;
      if (attempts === 1) return Promise.reject({ code: 'ERR_NETWORK' });
      return Promise.resolve({
        data: { success: true, data: { comments: [], pagination: { page: 1, limit: 10, hasMore: false } } },
      });
    });

    renderFeed();
    await user.click(await screen.findByRole('button', { name: /comments \(0\)/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText(/no comments yet/i)).toBeInTheDocument();
  });

  it('validates comment counter/length, preserves text on error, guards duplicate submits, and inserts comment on success', async () => {
    const user = userEvent.setup();
    let resolveAdd;
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts') {
        return Promise.resolve({
          data: { success: true, data: { posts: [{ ...samplePost, commentCount: 0 }], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
        });
      }
      return Promise.resolve({
        data: { success: true, data: { comments: [], pagination: { page: 1, limit: 10, hasMore: false } } },
      });
    });

    const postSpy = vi
      .spyOn(api, 'post')
      .mockRejectedValueOnce({ code: 'ERR_NETWORK' })
      .mockImplementationOnce(() => new Promise((resolve) => { resolveAdd = resolve; }));

    renderFeed();
    await user.click(await screen.findByRole('button', { name: /comments \(0\)/i }));
    const input = await screen.findByLabelText(/add a comment/i);
    const submitBtn = screen.getByRole('button', { name: /^comment$/i });

    expect(submitBtn).toBeDisabled();
    expect(screen.getByText('0 / 500')).toBeInTheDocument();

    // Oversized disables submit
    await user.click(input);
    await user.paste('a'.repeat(501));
    expect(screen.getByText('501 / 500')).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    // Valid text that fails preserves draft
    await user.clear(input);
    await user.type(input, 'Keep my comment draft');
    await user.click(submitBtn);
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    expect(input).toHaveValue('Keep my comment draft');

    // Retry succeeds with duplicate-submit guard
    await user.click(submitBtn);
    expect(screen.getByRole('button', { name: /posting\.\.\./i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /posting\.\.\./i }));
    expect(postSpy).toHaveBeenCalledTimes(2);

    resolveAdd({
      data: {
        success: true,
        data: {
          comment: { ...ownComment, _id: 'new-c', text: 'Keep my comment draft' },
          commentCount: 1,
        },
      },
    });

    expect(await screen.findByText('Keep my comment draft')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(screen.getByRole('button', { name: /comments \(1\)/i })).toBeInTheDocument();
  });

  it('requires inline confirmation before deleting and keeps comment on failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts') {
        return Promise.resolve({
          data: { success: true, data: { posts: [{ ...samplePost, commentCount: 1 }], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
        });
      }
      return Promise.resolve({
        data: { success: true, data: { comments: [ownComment], pagination: { page: 1, limit: 10, hasMore: false } } },
      });
    });

    const deleteSpy = vi
      .spyOn(api, 'delete')
      .mockRejectedValueOnce({ code: 'ERR_NETWORK' })
      .mockResolvedValueOnce({ data: { success: true, data: { postId: 'p1', commentId: 'c1', commentCount: 0 } } });

    renderFeed();
    await user.click(await screen.findByRole('button', { name: /comments \(1\)/i }));
    await screen.findByText('My own comment');

    await user.click(screen.getByRole('button', { name: /delete comment/i }));
    // Cancel works without calling API
    await user.click(screen.getByRole('button', { name: /cancel/i }));
    expect(deleteSpy).not.toHaveBeenCalled();

    // Confirm fails -> comment remains visible
    await user.click(screen.getByRole('button', { name: /delete comment/i }));
    await user.click(screen.getByRole('button', { name: /confirm/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    expect(screen.getByText('My own comment')).toBeInTheDocument();

    // Retry confirm succeeds -> comment removed & count updated
    await user.click(screen.getByRole('button', { name: /confirm/i }));
    await waitFor(() => expect(screen.queryByText('My own comment')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: /comments \(0\)/i })).toBeInTheDocument();
  });
});
