import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api.js';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';
import PostComposer from '../components/posts/PostComposer.jsx';

const currentUser = {
  _id: '660f112233445566778899aa',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav@example.com',
  bio: '',
  profileImage: { url: '' },
};

const sampleCreatedPost = {
  _id: '6611223344556677889900bb',
  content: 'First real Postearn post!',
  author: {
    _id: currentUser._id,
    name: currentUser.name,
    username: currentUser.username,
    profileImage: { url: '' },
  },
  likes: [],
  comments: [],
  createdAt: '2026-12-26T07:40:00.000Z',
};

describe('PostComposer & FeedPlaceholder Post Creation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders composer with counter and disabled Post button when empty or whitespace-only', async () => {
    const user = userEvent.setup();
    render(<PostComposer />);

    const textarea = screen.getByLabelText(/create a post/i);
    const submitBtn = screen.getByRole('button', { name: /^post$/i });

    expect(screen.getByText('0 / 1000')).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    await user.type(textarea, '     ');
    expect(screen.getByText('5 / 1000')).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();
  });

  it('disables submission and shows error state when content exceeds 1000 characters', () => {
    render(<PostComposer />);
    const textarea = screen.getByLabelText(/create a post/i);
    const submitBtn = screen.getByRole('button', { name: /^post$/i });

    // Set value directly via fireEvent-like change through userEvent paste for speed
    const longText = 'a'.repeat(1001);
    return userEvent.setup().click(textarea).then(async () => {
      await userEvent.setup().paste(longText);
      expect(screen.getByText('1001 / 1000')).toBeInTheDocument();
      expect(submitBtn).toBeDisabled();
    });
  });

  it('shows loading state, prevents duplicate submission, trims whitespace, and clears only after success', async () => {
    const user = userEvent.setup();
    let resolvePost;
    const postSpy = vi.spyOn(api, 'post').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePost = resolve;
        })
    );
    const onPostCreated = vi.fn();

    render(<PostComposer onPostCreated={onPostCreated} />);
    const textarea = screen.getByLabelText(/create a post/i);
    await user.type(textarea, '   Hello world!   ');

    const submitBtn = screen.getByRole('button', { name: /^post$/i });
    await user.click(submitBtn);

    expect(screen.getByRole('button', { name: /posting\.\.\./i })).toBeDisabled();
    // Clicking again while busy must not trigger a second API call
    await user.click(screen.getByRole('button', { name: /posting\.\.\./i }));
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith('/posts', { content: 'Hello world!' });

    // While pending, text stays intact
    expect(textarea).toHaveValue('   Hello world!   ');

    resolvePost({ data: { success: true, data: { post: { ...sampleCreatedPost, content: 'Hello world!' } } } });

    expect(await screen.findByRole('status')).toHaveTextContent(/post published successfully/i);
    expect(textarea).toHaveValue('');
    expect(onPostCreated).toHaveBeenCalledTimes(1);
  });

  it('preserves user text and displays API error without false success when submission fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'post').mockRejectedValueOnce({
      response: {
        status: 400,
        data: { error: { code: 'VALIDATION_ERROR', message: 'Post content cannot be empty.' } },
      },
    });
    const onPostCreated = vi.fn();

    render(<PostComposer onPostCreated={onPostCreated} />);
    const textarea = screen.getByLabelText(/create a post/i);
    await user.type(textarea, 'Keep my draft text');
    await user.click(screen.getByRole('button', { name: /^post$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/post content cannot be empty/i);
    expect(textarea).toHaveValue('Keep my draft text');
    expect(screen.queryByText(/post published successfully/i)).not.toBeInTheDocument();
    expect(onPostCreated).not.toHaveBeenCalled();
  });

  it('shows actual returned post in Recently created section on FeedPlaceholder after success', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockResolvedValueOnce({
      data: { success: true, data: { user: currentUser } },
    });
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { post: sampleCreatedPost } },
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    );

    const textarea = await screen.findByLabelText(/create a post/i);
    expect(screen.queryByRole('heading', { name: /recently created/i })).not.toBeInTheDocument();

    await user.type(textarea, 'First real Postearn post!');
    await user.click(screen.getByRole('button', { name: /^post$/i }));

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /recently created/i })).toBeInTheDocument()
    );
    const recentSection = screen.getByRole('region', { name: /recently created posts/i });
    expect(within(recentSection).getByText('First real Postearn post!')).toBeInTheDocument();
    expect(within(recentSection).getByText('@aarav_sharma')).toBeInTheDocument();
  });
});
