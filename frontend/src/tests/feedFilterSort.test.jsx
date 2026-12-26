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

const makePost = (id, content, { imageUrl = '', likeCount = 0, isLiked = false, commentCount = 0 } = {}) => ({
  _id: id,
  content,
  image: { url: imageUrl },
  author: {
    _id: '660f112233445566778899bb',
    name: 'Priya Verma',
    username: 'priya_v',
    profileImage: { url: '' },
  },
  likeCount,
  isLiked,
  commentCount,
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

describe('Frontend Feed Filtering & Sorting (Phase 13)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to Newest + All posts and sends expected query params to backend', async () => {
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      return Promise.resolve({
        data: {
          success: true,
          data: {
            posts: [makePost('p1', 'Default newest post', { likeCount: 2, commentCount: 1 })],
            pagination: { limit: 10, hasMore: false, nextCursor: null },
            filters: { sort: 'newest', type: 'all' },
          },
        },
      });
    });

    renderFeed();

    expect(await screen.findByText('Default newest post')).toBeInTheDocument();
    expect(screen.getByLabelText(/sort by/i)).toHaveValue('newest');
    expect(screen.getByLabelText(/show/i)).toHaveValue('all');
    expect(getSpy).toHaveBeenCalledWith('/posts', {
      params: { limit: 10, sort: 'newest', type: 'all' },
    });
  });

  it('changes sort and type, resets cursor/pagination, and preserves Load More under active selection', async () => {
    const user = userEvent.setup();
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      const { sort, type, cursor } = config?.params || {};

      if (sort === 'newest' && type === 'all') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [makePost('n1', 'Newest page 1')],
              pagination: { limit: 10, hasMore: true, nextCursor: 'newest-cursor-1' },
            },
          },
        });
      }

      if (sort === 'popular' && type === 'all') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [makePost('pop1', 'Most liked post', { likeCount: 9, isLiked: true })],
              pagination: { limit: 10, hasMore: false, nextCursor: null },
            },
          },
        });
      }

      if (sort === 'popular' && type === 'image' && !cursor) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [
                makePost('img1', 'Popular image 1', {
                  imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/1.jpg',
                  likeCount: 5,
                }),
              ],
              pagination: { limit: 10, hasMore: true, nextCursor: 'pop-img-c1' },
            },
          },
        });
      }

      if (sort === 'popular' && type === 'image' && cursor === 'pop-img-c1') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [
                makePost('img2', 'Popular image 2', {
                  imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/2.jpg',
                  likeCount: 3,
                }),
              ],
              pagination: { limit: 10, hasMore: false, nextCursor: null },
            },
          },
        });
      }

      return Promise.reject(new Error(`Unexpected request: ${JSON.stringify(config?.params)}`));
    });

    renderFeed();
    expect(await screen.findByText('Newest page 1')).toBeInTheDocument();

    // Switch sort to Most liked -> resets cursor (no cursor sent)
    await user.selectOptions(screen.getByLabelText(/sort by/i), 'popular');
    expect(await screen.findByText('Most liked post')).toBeInTheDocument();
    expect(screen.queryByText('Newest page 1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /unlike post \(9 likes\)/i })).toHaveAttribute('aria-pressed', 'true');
    expect(getSpy).toHaveBeenCalledWith('/posts', {
      params: { limit: 10, sort: 'popular', type: 'all' },
    });

    // Switch type to Image posts -> Load More uses active popular+image params
    await user.selectOptions(screen.getByLabelText(/show/i), 'image');
    expect(await screen.findByText('Popular image 1')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /load more/i }));
    expect(await screen.findByText('Popular image 2')).toBeInTheDocument();
    expect(getSpy).toHaveBeenCalledWith('/posts', {
      params: { limit: 10, sort: 'popular', type: 'image', cursor: 'pop-img-c1' },
    });
  });

  it('ignores stale responses during rapid sort changes (race condition guard)', async () => {
    const user = userEvent.setup();
    let resolveOldest;
    let resolvePopular;

    vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      const sort = config?.params?.sort;
      if (sort === 'newest') {
        return Promise.resolve({
          data: {
            success: true,
            data: { posts: [makePost('n1', 'Initial newest')], pagination: { limit: 10, hasMore: false, nextCursor: null } },
          },
        });
      }
      if (sort === 'oldest') {
        return new Promise((resolve) => { resolveOldest = resolve; });
      }
      if (sort === 'popular') {
        return new Promise((resolve) => { resolvePopular = resolve; });
      }
      return Promise.reject(new Error(`Unexpected sort: ${sort}`));
    });

    renderFeed();
    expect(await screen.findByText('Initial newest')).toBeInTheDocument();

    // User rapidly switches Oldest -> Most liked
    await user.selectOptions(screen.getByLabelText(/sort by/i), 'oldest');
    await user.selectOptions(screen.getByLabelText(/sort by/i), 'popular');

    // Newest selection (popular) resolves first
    resolvePopular({
      data: {
        success: true,
        data: { posts: [makePost('pop1', 'Fresh popular result')], pagination: { limit: 10, hasMore: false, nextCursor: null } },
      },
    });
    expect(await screen.findByText('Fresh popular result')).toBeInTheDocument();

    // Delayed earlier selection (oldest) resolves LATER -> must NOT overwrite
    resolveOldest({
      data: {
        success: true,
        data: { posts: [makePost('old1', 'Stale oldest result')], pagination: { limit: 10, hasMore: false, nextCursor: null } },
      },
    });

    await waitFor(() => {
      expect(screen.getByText('Fresh popular result')).toBeInTheDocument();
      expect(screen.queryByText('Stale oldest result')).not.toBeInTheDocument();
    });
  });

  it('shows empty state and error/retry recovery for filtered feed requests', async () => {
    const user = userEvent.setup();
    let imageAttempts = 0;

    vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (config?.params?.type === 'all') {
        return Promise.resolve({
          data: {
            success: true,
            data: { posts: [makePost('p1', 'Text post')], pagination: { limit: 10, hasMore: false, nextCursor: null } },
          },
        });
      }
      imageAttempts += 1;
      if (imageAttempts === 1) return Promise.reject({ code: 'ERR_NETWORK' });
      return Promise.resolve({
        data: {
          success: true,
          data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } },
        },
      });
    });

    renderFeed();
    expect(await screen.findByText('Text post')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/show/i), 'image');
    expect(await screen.findByRole('heading', { name: /unable to load feed/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('heading', { name: /no posts yet/i })).toBeInTheDocument();
  });

  it('handles newly created post consistently when a non-matching filter is active', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      return Promise.resolve({
        data: {
          success: true,
          data: {
            posts: [makePost('img1', 'Existing image', { imageUrl: 'https://res.cloudinary.com/demo/image/upload/v1/i.jpg' })],
            pagination: { limit: 10, hasMore: false, nextCursor: null },
          },
        },
      });
    });
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          post: makePost('txt1', 'Brand new text-only post'),
        },
      },
    });

    renderFeed();
    expect(await screen.findByText('Existing image')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/show/i), 'image');
    expect(await screen.findByText('Existing image')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/create a post/i), 'Brand new text-only post');
    await user.click(screen.getByRole('button', { name: /^post$/i }));

    expect(await screen.findByText(/switch filter to all posts or text posts/i)).toBeInTheDocument();
    expect(screen.queryByText('Brand new text-only post')).not.toBeInTheDocument();
  });
});
