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

const makePost = (id, content = '', imageUrl = '', name = 'Priya Verma', username = 'priya_v') => ({
  _id: id,
  content,
  image: { url: imageUrl },
  author: {
    _id: '660f112233445566778899bb',
    name,
    username,
    profileImage: { url: '' },
  },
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

describe('Frontend Social Feed & Pagination (Phase 10)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading indicator then actual text-only, image-only, and text+image posts', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      if (url === '/posts') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [
                makePost('p1', 'Text only update', ''),
                makePost('p2', '', 'https://res.cloudinary.com/demo/image/upload/v1/only.jpg'),
                makePost('p3', 'Caption + photo', 'https://res.cloudinary.com/demo/image/upload/v1/both.png'),
              ],
              pagination: { limit: 10, hasMore: false, nextCursor: null },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderFeed();

    expect(await screen.findByText('Text only update')).toBeInTheDocument();
    expect(screen.getByText('Caption + photo')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /post image by priya verma/i })).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/v1/only.jpg'
    );
    expect(screen.getByRole('img', { name: /image attached by priya verma/i })).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/v1/both.png'
    );
    expect(screen.getAllByText('Priya Verma').length).toBe(3);
    expect(screen.getByText(/you're all caught up/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /load more/i })).not.toBeInTheDocument();
  });

  it('shows empty feed state with PostComposer still usable', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts') {
        return Promise.resolve({
          data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderFeed();

    expect(await screen.findByRole('heading', { name: /no posts yet/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/create a post/i)).toBeInTheDocument();
  });

  it('shows initial error state with Retry recovery', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      attempts += 1;
      if (attempts === 1) return Promise.reject({ code: 'ERR_NETWORK' });
      return Promise.resolve({
        data: {
          success: true,
          data: {
            posts: [makePost('p1', 'Recovered post!')],
            pagination: { limit: 10, hasMore: false, nextCursor: null },
          },
        },
      });
    });

    renderFeed();

    expect(await screen.findByRole('heading', { name: /unable to load feed/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('Recovered post!')).toBeInTheDocument();
  });

  it('loads more pages without duplicates and guards duplicate simultaneous clicks', async () => {
    const user = userEvent.setup();
    let resolvePage2;
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts' && !config?.params?.cursor) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [makePost('p1', 'First page post')],
              pagination: { limit: 10, hasMore: true, nextCursor: 'cursor-1' },
            },
          },
        });
      }
      if (url === '/posts' && config?.params?.cursor === 'cursor-1') {
        return new Promise((resolve) => { resolvePage2 = resolve; });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderFeed();

    expect(await screen.findByText('First page post')).toBeInTheDocument();
    const loadMoreBtn = screen.getByRole('button', { name: /load more/i });

    await user.click(loadMoreBtn);
    expect(screen.getByRole('button', { name: /loading\.\.\./i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /loading\.\.\./i }));

    // Only one page-2 fetch triggered
    expect(getSpy.mock.calls.filter(([u]) => u === '/posts').length).toBe(2);

    // Return p1 again (duplicate) + p2 (new) to prove dedupe works
    resolvePage2({
      data: {
        success: true,
        data: {
          posts: [makePost('p1', 'First page post'), makePost('p2', 'Second page post')],
          pagination: { limit: 10, hasMore: false, nextCursor: null },
        },
      },
    });

    expect(await screen.findByText('Second page post')).toBeInTheDocument();
    expect(screen.getAllByText('First page post').length).toBe(1);
    expect(screen.getByText(/you're all caught up/i)).toBeInTheDocument();
  });

  it('preserves existing posts and offers retry when Load More fails', async () => {
    const user = userEvent.setup();
    let page2Attempts = 0;
    vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts' && !config?.params?.cursor) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [makePost('p1', 'Existing post kept')],
              pagination: { limit: 10, hasMore: true, nextCursor: 'cursor-1' },
            },
          },
        });
      }
      page2Attempts += 1;
      if (page2Attempts === 1) return Promise.reject({ code: 'ERR_NETWORK' });
      return Promise.resolve({
        data: {
          success: true,
          data: {
            posts: [makePost('p2', 'Loaded after retry')],
            pagination: { limit: 10, hasMore: false, nextCursor: null },
          },
        },
      });
    });

    renderFeed();

    expect(await screen.findByText('Existing post kept')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /load more/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);
    expect(screen.getByText('Existing post kept')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('Loaded after retry')).toBeInTheDocument();
    expect(screen.getByText('Existing post kept')).toBeInTheDocument();
  });

  it('immediately prepends a newly created post to the top of the feed without refresh', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/posts') {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              posts: [makePost('old-1', 'Older feed post')],
              pagination: { limit: 10, hasMore: false, nextCursor: null },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: {
        success: true,
        data: {
          post: makePost('new-1', 'Brand new top post', '', currentUser.name, currentUser.username),
        },
      },
    });

    renderFeed();

    expect(await screen.findByText('Older feed post')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/create a post/i), 'Brand new top post');
    await user.click(screen.getByRole('button', { name: /^post$/i }));

    await waitFor(() => expect(screen.getByText('Brand new top post')).toBeInTheDocument());
    const articles = screen.getAllByRole('article');
    expect(articles[0]).toHaveTextContent('Brand new top post');
    expect(articles[1]).toHaveTextContent('Older feed post');
  });
});
