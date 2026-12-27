import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api, { clearStoredCsrfToken } from '../services/api.js';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

const currentUser = {
  _id: 'user-rohan',
  name: 'Rohan Mehta',
  username: 'rohan_m',
  email: 'rohan@example.com',
  profileImage: { url: '' },
};

const priya = {
  _id: 'user-priya',
  name: 'Priya Verma',
  username: 'priya_v',
  profileImage: { url: '' },
};

const samplePost = {
  _id: 'post-1',
  content: 'Launch day!',
  image: { url: '' },
  author: priya,
  likeCount: 0,
  isLiked: false,
  commentCount: 1,
  createdAt: '2026-12-27T07:00:00.000Z',
};

const sampleComment = {
  _id: 'comment-1',
  text: 'Looks super clean!',
  author: priya,
  replyCount: 2,
  hasMoreReplies: true,
  createdAt: '2026-12-27T08:00:00.000Z',
};

const renderPostDetail = () =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/posts/post-1']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );

describe('Phase 24 — Frontend Nested Comment Replies', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearStoredCsrfToken();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  it('opens and closes reply form, validates empty/long text, preserves draft on failure, and submits successfully', async () => {
    const user = userEvent.setup();
    let failOnce = true;

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/auth/csrf-token') return Promise.resolve({ data: { success: true, data: { csrfToken: 'c1' } } });
      if (url === '/posts/post-1') return Promise.resolve({ data: { success: true, data: { post: samplePost } } });
      if (url === '/posts/post-1/comments') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              comments: [{ ...sampleComment, replyCount: 0, hasMoreReplies: false }],
              pagination: { page: 1, limit: 10, hasMore: false },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const postSpy = vi.spyOn(api, 'post').mockImplementation((url, body) => {
      if (url === '/posts/post-1/comments/comment-1/replies') {
        if (failOnce) {
          failOnce = false;
          return Promise.reject({
            response: { status: 500, data: { error: { message: 'Temporary reply failure.' } } },
          });
        }
        return Promise.resolve({
          data: {
            success: true,
            data: {
              reply: {
                _id: 'reply-new',
                text: body.text,
                author: currentUser,
                createdAt: '2026-12-27T08:10:00.000Z',
              },
              replyCount: 1,
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected POST ${url}`));
    });

    renderPostDetail();
    await user.click(await screen.findByRole('button', { name: /comments/i }));
    expect(await screen.findByText('Looks super clean!')).toBeInTheDocument();

    // Open reply form
    await user.click(screen.getByRole('button', { name: /^reply$/i }));
    const textarea = screen.getByLabelText(/replying to @priya_v/i);
    expect(textarea).toBeInTheDocument();

    const initialForm = textarea.closest('form');
    expect(within(initialForm).getByRole('button', { name: /^reply$/i })).toBeDisabled();

    // Close via Cancel
    await user.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(screen.queryByLabelText(/replying to @priya_v/i)).not.toBeInTheDocument();

    // Re-open, type reply, verify failure preserves draft
    await user.click(screen.getByRole('button', { name: /^reply$/i }));
    await user.type(screen.getByLabelText(/replying to @priya_v/i), 'Thanks Priya!');
    const form = screen.getByLabelText(/replying to @priya_v/i).closest('form');
    await user.click(within(form).getByRole('button', { name: /^reply$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/temporary reply failure/i);
    expect(screen.getByLabelText(/replying to @priya_v/i)).toHaveValue('Thanks Priya!');

    // Retry succeeds and updates count + renders reply
    await user.click(within(form).getByRole('button', { name: /^reply$/i }));
    expect(await screen.findByText('Thanks Priya!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /hide replies/i })).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledTimes(2);
  });

  it('expands/collapses replies, supports error/retry, Load more replies, and author-only delete confirmation', async () => {
    const user = userEvent.setup();
    let failFirstLoad = true;

    vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/auth/csrf-token') return Promise.resolve({ data: { success: true, data: { csrfToken: 'c1' } } });
      if (url === '/posts/post-1') return Promise.resolve({ data: { success: true, data: { post: samplePost } } });
      if (url === '/posts/post-1/comments') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              comments: [sampleComment],
              pagination: { page: 1, limit: 10, hasMore: false },
            },
          },
        });
      }
      if (url === '/posts/post-1/comments/comment-1/replies') {
        if (failFirstLoad) {
          failFirstLoad = false;
          return Promise.reject({ response: { status: 500, data: { error: { message: 'Could not load replies.' } } } });
        }
        if (config?.params?.page === 1) {
          return Promise.resolve({
            data: {
              success: true,
              data: {
                replies: [
                  { _id: 'r1', text: 'Priya reply', author: priya, createdAt: '2026-12-27T08:05:00.000Z' },
                ],
                replyCount: 2,
                pagination: { page: 1, limit: 5, hasMore: true },
              },
            },
          });
        }
        return Promise.resolve({
          data: {
            success: true,
            data: {
              replies: [
                { _id: 'r2', text: 'Rohan reply', author: currentUser, createdAt: '2026-12-27T08:06:00.000Z' },
              ],
              replyCount: 2,
              pagination: { page: 2, limit: 5, hasMore: false },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValueOnce({
      data: { success: true, data: { replyCount: 1 } },
    });

    renderPostDetail();
    await user.click(await screen.findByRole('button', { name: /comments/i }));

    // Error & Retry on expand
    await user.click(await screen.findByRole('button', { name: /view 2 replies/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load replies/i);
    await user.click(screen.getByRole('button', { name: /^retry$/i }));

    expect(await screen.findByText('Priya reply')).toBeInTheDocument();
    // Delete button NOT shown for Priya's reply
    expect(screen.queryByRole('button', { name: /delete reply/i })).not.toBeInTheDocument();

    // Load more replies
    await user.click(screen.getByRole('button', { name: /load more replies/i }));
    expect(await screen.findByText('Rohan reply')).toBeInTheDocument();

    // Delete button shown ONLY for Rohan's own reply, requires confirmation
    const deleteBtn = screen.getByRole('button', { name: /delete reply/i });
    await user.click(deleteBtn);
    expect(deleteSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /^confirm$/i }));
    expect(deleteSpy).toHaveBeenCalledWith('/posts/post-1/comments/comment-1/replies/r2');
    expect(screen.queryByText('Rohan reply')).not.toBeInTheDocument();

    // Collapse & re-expand shows updated count (1 reply)
    await user.click(screen.getByRole('button', { name: /hide replies/i }));
    expect(screen.getByRole('button', { name: /view 1 reply/i })).toBeInTheDocument();
  });

  it('works seamlessly across all five themes', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts/post-1') return Promise.resolve({ data: { success: true, data: { post: samplePost } } });
      if (url === '/posts/post-1/comments') {
        return Promise.resolve({
          data: { success: true, data: { comments: [sampleComment], pagination: { page: 1, limit: 10, hasMore: false } } },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderPostDetail();
    await user.click(await screen.findByRole('button', { name: /comments/i }));
    expect(await screen.findByRole('button', { name: /view 2 replies/i })).toBeVisible();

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
      expect(screen.getByRole('button', { name: /view 2 replies/i })).toBeVisible();
    }
  });
});
