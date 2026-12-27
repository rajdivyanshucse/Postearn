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

const divyaResult = {
  _id: '660f112233445566778899bb',
  name: 'Divyanshu Raj',
  username: 'div_raj',
  profileImage: { url: '' },
  followersCount: 3,
  followingCount: 1,
  isFollowing: false,
};

const reactPost = {
  _id: 'p1',
  content: 'Building React apps with Vite',
  image: { url: 'https://res.cloudinary.com/demo/image/upload/v1/react.jpg' },
  author: {
    _id: divyaResult._id,
    name: divyaResult.name,
    username: divyaResult.username,
    profileImage: { url: '' },
  },
  likeCount: 2,
  isLiked: false,
  commentCount: 0,
  createdAt: '2026-12-26T08:00:00.000Z',
};

const renderSearch = (initialPath = '/search') =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>
  );

describe('Frontend Search & Discovery (Phase 15)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders search page, validates empty query, searches People with Follow action, and clears cleanly', async () => {
    const user = userEvent.setup();
    const getSpy = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/search/users') {
        return Promise.resolve({
          data: {
            success: true,
            data: { query: 'div', users: [divyaResult], pagination: { page: 1, limit: 10, hasMore: false } },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { targetUserId: divyaResult._id, isFollowing: true, followersCount: 4, followingCount: 1 } },
    });

    renderSearch();

    // Empty submit validates without calling API
    await user.click(await screen.findByRole('button', { name: /^search$/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/enter a keyword/i);
    expect(getSpy.mock.calls.filter(([u]) => u === '/search/users').length).toBe(0);

    // Typing does NOT fire uncontrolled per-keystroke requests
    const input = screen.getByLabelText(/search people or posts/i);
    await user.type(input, 'div');
    expect(getSpy.mock.calls.filter(([u]) => u === '/search/users').length).toBe(0);

    // Submit executes search
    await user.click(screen.getByRole('button', { name: /^search$/i }));
    expect(await screen.findByText('Divyanshu Raj')).toBeInTheDocument();
    expect(screen.getByText('@div_raj')).toBeInTheDocument();
    expect(screen.getByText(/3 followers/i)).toBeInTheDocument();

    // Follow inside People results reuses follow API
    await user.click(screen.getByRole('button', { name: /follow divyanshu raj/i }));
    expect(await screen.findByRole('button', { name: /unfollow divyanshu raj/i })).toBeInTheDocument();
    expect(screen.getByText(/4 followers/i)).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledTimes(1);

    // Clear resets input & results
    await user.click(screen.getByRole('button', { name: /^clear$/i }));
    expect(input).toHaveValue('');
    expect(screen.queryByText('Divyanshu Raj')).not.toBeInTheDocument();
  });

  it('switches to Posts tab preserving query, reuses PostCard with optimistic like, and supports Load More', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/search/users') {
        return Promise.resolve({
          data: { success: true, data: { query: 'react', users: [], pagination: { page: 1, limit: 10, hasMore: false } } },
        });
      }
      if (url === '/search/posts' && config?.params?.page === 1) {
        return Promise.resolve({
          data: {
            success: true,
            data: { query: 'react', posts: [reactPost], pagination: { page: 1, limit: 10, hasMore: true } },
          },
        });
      }
      if (url === '/search/posts' && config?.params?.page === 2) {
        return Promise.resolve({
          data: {
            success: true,
            data: {
              query: 'react',
              posts: [{ ...reactPost, _id: 'p2', content: 'Second page React post', image: { url: '' } }],
              pagination: { page: 2, limit: 10, hasMore: false },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { postId: 'p1', isLiked: true, likeCount: 3 } },
    });

    renderSearch('/search?q=react&tab=people');
    expect(await screen.findByText(/no people found/i)).toBeInTheDocument();

    // Switch tab to Posts -> preserves "react" query
    await user.click(screen.getByRole('tab', { name: /^posts$/i }));
    expect(await screen.findByText('Building React apps with Vite')).toBeInTheDocument();

    // Like post inside search results
    await user.click(screen.getByRole('button', { name: /like post \(2 likes\)/i }));
    expect(await screen.findByRole('button', { name: /unlike post \(3 likes\)/i })).toBeInTheDocument();

    // Load More appends page 2
    await user.click(screen.getByRole('button', { name: /load more/i }));
    expect(await screen.findByText('Second page React post')).toBeInTheDocument();
  });

  it('handles error + retry and ignores stale responses during rapid category switches', async () => {
    const user = userEvent.setup();
    let resolvePeople;
    let resolvePosts;
    let attempts = 0;

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/search/users') {
        attempts += 1;
        if (attempts === 1) return Promise.reject({ code: 'ERR_NETWORK' });
        return new Promise((resolve) => { resolvePeople = resolve; });
      }
      if (url === '/search/posts') {
        return new Promise((resolve) => { resolvePosts = resolve; });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderSearch('/search?q=div&tab=people');
    expect(await screen.findByRole('alert')).toHaveTextContent(/unable to reach the server/i);

    await user.click(screen.getByRole('button', { name: /retry/i }));
    await user.click(screen.getByRole('tab', { name: /^posts$/i }));

    // Posts resolves first
    resolvePosts({
      data: { success: true, data: { query: 'div', posts: [reactPost], pagination: { page: 1, limit: 10, hasMore: false } } },
    });
    expect(await screen.findByText('Building React apps with Vite')).toBeInTheDocument();

    // Delayed People response resolves later -> must NOT overwrite Posts tab
    resolvePeople({
      data: {
        success: true,
        data: {
          query: 'div',
          users: [{ ...divyaResult, name: 'Stale Person Result' }],
          pagination: { page: 1, limit: 10, hasMore: false },
        },
      },
    });
    await waitFor(() => {
      expect(screen.getByText('Building React apps with Vite')).toBeInTheDocument();
      expect(screen.queryByText('Stale Person Result')).not.toBeInTheDocument();
    });
  });

  it('navigates from People result card to user profile', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/search/users') {
        return Promise.resolve({
          data: { success: true, data: { query: 'div', users: [divyaResult], pagination: { page: 1, limit: 10, hasMore: false } } },
        });
      }
      if (url === '/profiles/div_raj') {
        return Promise.resolve({
          data: { success: true, data: { user: { ...divyaResult, bio: 'Hello from Div' } } },
        });
      }
      if (url.endsWith('/posts')) {
        return Promise.resolve({
          data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderSearch('/search?q=div');
    await user.click(await screen.findByRole('link', { name: /divyanshu raj/i }));
    expect(await screen.findByRole('heading', { name: 'Divyanshu Raj' })).toBeInTheDocument();
  });
});
