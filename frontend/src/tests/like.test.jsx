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

const makePost = (id, content, { likeCount = 0, isLiked = false } = {}) => ({
  _id: id,
  content,
  image: { url: '' },
  author: {
    _id: '660f112233445566778899bb',
    name: 'Priya Verma',
    username: 'priya_v',
    profileImage: { url: '' },
  },
  likeCount,
  isLiked,
  createdAt: '2026-12-26T08:00:00.000Z',
});

const renderFeed = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );

describe('Frontend Like & Unlike System (Phase 11)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders liked and unliked posts with accurate counts and accessible labels', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      return Promise.resolve({
        data: {
          success: true,
          data: {
            posts: [
              makePost('p1', 'Already liked post', { likeCount: 4, isLiked: true }),
              makePost('p2', 'Not liked yet', { likeCount: 2, isLiked: false }),
            ],
            pagination: { limit: 10, hasMore: false, nextCursor: null },
          },
        },
      });
    });

    renderFeed();

    const unlikeBtn = await screen.findByRole('button', { name: /unlike post \(4 likes\)/i });
    const likeBtn = screen.getByRole('button', { name: /like post \(2 likes\)/i });

    expect(unlikeBtn).toHaveAttribute('aria-pressed', 'true');
    expect(likeBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('optimistically likes and unlikes immediately, prevents duplicate clicks, and reconciles with server', async () => {
    const user = userEvent.setup();
    let resolveLike;

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      return Promise.resolve({
        data: {
          success: true,
          data: {
            posts: [makePost('p1', 'Toggle me', { likeCount: 3, isLiked: false })],
            pagination: { limit: 10, hasMore: false, nextCursor: null },
          },
        },
      });
    });
    const postSpy = vi.spyOn(api, 'post').mockImplementationOnce(
      () => new Promise((resolve) => { resolveLike = resolve; })
    );
    const deleteSpy = vi.spyOn(api, 'delete').mockResolvedValueOnce({
      data: { success: true, data: { postId: 'p1', isLiked: false, likeCount: 3 } },
    });

    renderFeed();

    const likeBtn = await screen.findByRole('button', { name: /like post \(3 likes\)/i });
    await user.click(likeBtn);

    // Immediately toggled to liked + disabled while in flight
    const pendingBtn = screen.getByRole('button', { name: /unlike post \(4 likes\)/i });
    expect(pendingBtn).toBeDisabled();
    await user.click(pendingBtn);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith('/posts/p1/like');

    resolveLike({ data: { success: true, data: { postId: 'p1', isLiked: true, likeCount: 4 } } });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /unlike post \(4 likes\)/i })).toBeEnabled()
    );

    // Now unlike
    await user.click(screen.getByRole('button', { name: /unlike post \(4 likes\)/i }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('/posts/p1/like'));
    expect(await screen.findByRole('button', { name: /like post \(3 likes\)/i })).toBeEnabled();
  });

  it('rolls back optimistic like state and displays inline error when API fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      return Promise.resolve({
        data: {
          success: true,
          data: {
            posts: [makePost('p1', 'Will fail like', { likeCount: 5, isLiked: false })],
            pagination: { limit: 10, hasMore: false, nextCursor: null },
          },
        },
      });
    });
    vi.spyOn(api, 'post').mockRejectedValueOnce({ code: 'ERR_NETWORK' });

    renderFeed();

    const likeBtn = await screen.findByRole('button', { name: /like post \(5 likes\)/i });
    await user.click(likeBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    // Rolled back accurately
    expect(screen.getByRole('button', { name: /like post \(5 likes\)/i })).toHaveAttribute('aria-pressed', 'false');
  });

  it('allows liking a newly created post and preserves like states across Load More', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts' && !config?.params?.cursor) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [makePost('p1', 'Page 1 post', { likeCount: 1, isLiked: true })],
              pagination: { limit: 10, hasMore: true, nextCursor: 'c1' },
            },
          },
        });
      }
      return Promise.resolve({
        data: {
          success: true,
          data: {
            posts: [makePost('p2', 'Page 2 post', { likeCount: 0, isLiked: false })],
            pagination: { limit: 10, hasMore: false, nextCursor: null },
          },
        },
      });
    });
    vi.spyOn(api, 'post')
      .mockResolvedValueOnce({
        data: {
          success: true,
          data: { post: makePost('new-1', 'Fresh post', { likeCount: 0, isLiked: false }) },
        },
      })
      .mockResolvedValueOnce({
        data: { success: true, data: { postId: 'new-1', isLiked: true, likeCount: 1 } },
      });

    renderFeed();

    expect(await screen.findByText('Page 1 post')).toBeInTheDocument();

    // Create new post and like it immediately
    await user.type(screen.getByLabelText(/create a post/i), 'Fresh post');
    await user.click(screen.getByRole('button', { name: /^post$/i }));
    expect(await screen.findByText('Fresh post')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /like post \(0 likes\)/i }));
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /unlike post \(1 likes\)/i }).length).toBe(2)
    );

    // Load more keeps both liked states intact
    await user.click(screen.getByRole('button', { name: /load more/i }));
    expect(await screen.findByText('Page 2 post')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /unlike post \(1 likes\)/i }).length).toBe(2);
    expect(screen.getByRole('button', { name: /like post \(0 likes\)/i })).toBeInTheDocument();
  });
});
