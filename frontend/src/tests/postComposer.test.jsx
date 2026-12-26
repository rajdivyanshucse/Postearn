import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api from '../services/api.js';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';
import PostComposer from '../components/posts/PostComposer.jsx';
import { MAX_IMAGE_SIZE_BYTES } from '../utils/postValidation.js';

const currentUser = {
  _id: '660f112233445566778899aa',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav@example.com',
  bio: '',
  profileImage: { url: '' },
};

const sampleTextPost = {
  _id: '6611223344556677889900bb',
  content: 'First real Postearn post!',
  image: { url: '' },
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

const sampleImagePost = {
  ...sampleTextPost,
  _id: '6611223344556677889900cc',
  content: 'Look at this photo!',
  image: { url: 'https://res.cloudinary.com/demo/image/upload/v1/postearn/posts/sample.jpg' },
};

const makeImageFile = (name = 'photo.jpg', type = 'image/jpeg', sizeBytes = 1024) =>
  new File([new Uint8Array(sizeBytes)], name, { type });

describe('PostComposer & FeedPlaceholder (Phase 9 Text + Image)', () => {
  let createObjectURLSpy;
  let revokeObjectURLSpy;

  beforeEach(() => {
    vi.restoreAllMocks();
    createObjectURLSpy = vi.fn(() => 'blob:http://localhost:5173/mock-preview');
    revokeObjectURLSpy = vi.fn();
    URL.createObjectURL = createObjectURLSpy;
    URL.revokeObjectURL = revokeObjectURLSpy;
  });

  afterEach(() => {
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

  it('disables submission when content exceeds 1000 characters', async () => {
    const user = userEvent.setup();
    render(<PostComposer />);
    const textarea = screen.getByLabelText(/create a post/i);
    const submitBtn = screen.getByRole('button', { name: /^post$/i });

    await user.click(textarea);
    await user.paste('a'.repeat(1001));
    expect(screen.getByText('1001 / 1000')).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();
  });

  it('selects an image, displays preview, and revokes object URL when removed', async () => {
    const user = userEvent.setup();
    render(<PostComposer />);

    const fileInput = screen.getByLabelText(/upload post image/i);
    const file = makeImageFile('sunset.png', 'image/png', 2048);

    await user.upload(fileInput, file);

    expect(createObjectURLSpy).toHaveBeenCalledWith(file);
    expect(screen.getByRole('img', { name: /selected post preview/i })).toHaveAttribute(
      'src',
      'blob:http://localhost:5173/mock-preview'
    );
    expect(screen.getByText('sunset.png')).toBeInTheDocument();
    // Image-only post enables submit button
    expect(screen.getByRole('button', { name: /^post$/i })).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /remove selected image/i }));
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:http://localhost:5173/mock-preview');
    expect(screen.queryByRole('img', { name: /selected post preview/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^post$/i })).toBeDisabled();
  });

  it('rejects unsupported file type and oversized image (> 5 MB)', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<PostComposer />);
    const fileInput = screen.getByLabelText(/upload post image/i);

    const badFile = new File(['<svg></svg>'], 'vector.svg', { type: 'image/svg+xml' });
    await user.upload(fileInput, badFile);
    expect(await screen.findByRole('alert')).toHaveTextContent(/only jpeg, png, and webp/i);
    expect(createObjectURLSpy).not.toHaveBeenCalled();

    const oversized = makeImageFile('huge.jpg', 'image/jpeg', MAX_IMAGE_SIZE_BYTES + 1);
    await user.upload(fileInput, oversized);
    expect(await screen.findByRole('alert')).toHaveTextContent(/5 mb or smaller/i);
    expect(createObjectURLSpy).not.toHaveBeenCalled();
  });

  it('preserves text-only JSON submission and clears only after success (with duplicate-click guard)', async () => {
    const user = userEvent.setup();
    let resolvePost;
    const postSpy = vi.spyOn(api, 'post').mockImplementationOnce(
      () => new Promise((resolve) => { resolvePost = resolve; })
    );
    const onPostCreated = vi.fn();

    render(<PostComposer onPostCreated={onPostCreated} />);
    const textarea = screen.getByLabelText(/create a post/i);
    await user.type(textarea, '   Hello world!   ');

    await user.click(screen.getByRole('button', { name: /^post$/i }));
    expect(screen.getByRole('button', { name: /posting\.\.\./i })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: /posting\.\.\./i }));
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith('/posts', { content: 'Hello world!' });
    expect(textarea).toHaveValue('   Hello world!   ');

    resolvePost({ data: { success: true, data: { post: { ...sampleTextPost, content: 'Hello world!' } } } });
    expect(await screen.findByRole('status')).toHaveTextContent(/post published successfully/i);
    expect(textarea).toHaveValue('');
    expect(onPostCreated).toHaveBeenCalledTimes(1);
  });

  it('submits an image-only post as FormData and clears preview on success', async () => {
    const user = userEvent.setup();
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { post: { ...sampleImagePost, content: '' } } },
    });
    const onPostCreated = vi.fn();

    render(<PostComposer onPostCreated={onPostCreated} />);
    const fileInput = screen.getByLabelText(/upload post image/i);
    const file = makeImageFile('only.webp', 'image/webp', 1500);
    await user.upload(fileInput, file);

    await user.click(screen.getByRole('button', { name: /^post$/i }));

    await waitFor(() => expect(onPostCreated).toHaveBeenCalledTimes(1));
    const [url, payload] = postSpy.mock.calls[0];
    expect(url).toBe('/posts');
    expect(payload).toBeInstanceOf(FormData);
    expect(payload.get('image')).toBe(file);
    expect(payload.get('content')).toBeNull();
    expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:http://localhost:5173/mock-preview');
  });

  it('preserves BOTH text and selected image on submission failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'post').mockRejectedValueOnce({
      response: {
        status: 502,
        data: { error: { code: 'CLOUDINARY_UPLOAD_FAILED', message: 'Failed to upload image. Please try again.' } },
      },
    });
    const onPostCreated = vi.fn();

    render(<PostComposer onPostCreated={onPostCreated} />);
    const textarea = screen.getByLabelText(/create a post/i);
    await user.type(textarea, 'Draft with image');
    await user.upload(screen.getByLabelText(/upload post image/i), makeImageFile('keep.jpg', 'image/jpeg', 1200));
    await user.click(screen.getByRole('button', { name: /^post$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/failed to upload image/i);
    expect(textarea).toHaveValue('Draft with image');
    expect(screen.getByRole('img', { name: /selected post preview/i })).toBeInTheDocument();
    expect(screen.queryByText(/post published successfully/i)).not.toBeInTheDocument();
    expect(onPostCreated).not.toHaveBeenCalled();
  });

  it('submits text + image together and renders the actual returned image and content in FeedPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      return Promise.resolve({
        data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } },
      });
    });
    const postSpy = vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { post: sampleImagePost } },
    });

    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    );

    const textarea = await screen.findByLabelText(/create a post/i);
    await user.type(textarea, 'Look at this photo!');
    const file = makeImageFile('view.jpg', 'image/jpeg', 1200);
    await user.upload(screen.getByLabelText(/upload post image/i), file);
    await user.click(screen.getByRole('button', { name: /^post$/i }));

    await waitFor(() => expect(screen.getByText('Look at this photo!')).toBeInTheDocument());
    const [, payload] = postSpy.mock.calls[0];
    expect(payload).toBeInstanceOf(FormData);
    expect(payload.get('content')).toBe('Look at this photo!');
    expect(payload.get('image')).toBe(file);

    const article = screen.getByRole('article');
    expect(within(article).getByText('Look at this photo!')).toBeInTheDocument();
    expect(within(article).getByRole('img', { name: /image attached by aarav sharma/i })).toHaveAttribute(
      'src',
      sampleImagePost.image.url
    );
  });
});
