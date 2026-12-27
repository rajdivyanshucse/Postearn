import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api, { clearStoredCsrfToken } from '../services/api.js';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

const currentUser = {
  _id: 'user-aarav',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav@example.com',
  profileImage: { url: '' },
};

const priya = {
  _id: 'user-priya',
  name: 'Priya Verma',
  username: 'priya_v',
  profileImage: { url: '' },
};

const sampleConversation = {
  _id: 'conv-1',
  otherUser: priya,
  lastMessage: {
    _id: 'm1',
    sender: priya._id,
    text: 'Hey Aarav!',
    createdAt: '2026-12-27T09:00:00.000Z',
  },
  lastMessageAt: '2026-12-27T09:00:00.000Z',
  unreadCount: 1,
};

const renderAt = (initialPath = '/messages') =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );

describe('Phase 25 — Frontend Direct Messaging & Chat System', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearStoredCsrfToken();
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.removeAttribute('data-theme');
  });

  it('shows empty conversations state when user has no conversations', async () => {
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/messages/conversations') return Promise.resolve({ data: { success: true, data: { conversations: [] } } });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    renderAt('/messages');

    expect(await screen.findByText(/no conversations yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /find people/i })).toBeInTheDocument();
  });

  it('opens a conversation, marks messages read, sends a message, preserves draft on failure, and paginates older messages', async () => {
    const user = userEvent.setup();
    let failFirstSend = true;

    vi.spyOn(api, 'get').mockImplementation((url, config) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/auth/csrf-token') return Promise.resolve({ data: { success: true, data: { csrfToken: 'c1' } } });
      if (url === '/messages/conversations') {
        return Promise.resolve({ data: { success: true, data: { conversations: [sampleConversation] } } });
      }
      if (url === '/messages/conversations/conv-1/messages') {
        if (config?.params?.cursor) {
          return Promise.resolve({
            data: {
              success: true,
              data: {
                conversation: sampleConversation,
                messages: [
                  { _id: 'm0', conversationId: 'conv-1', sender: priya._id, text: 'Older hello!', isOwn: false, isRead: true, createdAt: '2026-12-27T08:00:00.000Z' },
                ],
                pagination: { limit: 20, hasMore: false, nextCursor: null },
              },
            },
          });
        }
        return Promise.resolve({
          data: {
            success: true,
            data: {
              conversation: sampleConversation,
              messages: [
                { _id: 'm1', conversationId: 'conv-1', sender: priya._id, text: 'Hey Aarav!', isOwn: false, isRead: false, createdAt: '2026-12-27T09:00:00.000Z' },
              ],
              pagination: { limit: 20, hasMore: true, nextCursor: 'older-cursor' },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    const patchSpy = vi.spyOn(api, 'patch').mockResolvedValue({ data: { success: true, data: { markedCount: 1 } } });
    const postSpy = vi.spyOn(api, 'post').mockImplementation((url, body) => {
      if (url === '/messages/conversations/conv-1/messages') {
        if (failFirstSend) {
          failFirstSend = false;
          return Promise.reject({ response: { status: 500, data: { error: { message: 'Network drop' } } } });
        }
        return Promise.resolve({
          data: {
            success: true,
            data: {
              message: {
                _id: 'm2',
                conversationId: 'conv-1',
                sender: currentUser._id,
                text: body.text,
                isOwn: true,
                isRead: false,
                createdAt: '2026-12-27T09:05:00.000Z',
              },
            },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected POST ${url}`));
    });

    renderAt('/messages');

    // Unread badge visible initially
    expect(await screen.findByLabelText(/1 unread messages/i)).toBeInTheDocument();

    // Open conversation
    await user.click(screen.getByRole('button', { name: /priya verma/i }));
    const chatRegion = await screen.findByRole('region', { name: /chat with priya verma/i });
    expect(await within(chatRegion).findByText('Hey Aarav!')).toBeInTheDocument();
    await waitFor(() => expect(patchSpy).toHaveBeenCalledWith('/messages/conversations/conv-1/read'));

    // Load older messages
    await user.click(within(chatRegion).getByRole('button', { name: /load older messages/i }));
    expect(await within(chatRegion).findByText('Older hello!')).toBeInTheDocument();

    // Send fails -> draft preserved
    const input = within(chatRegion).getByLabelText(/^message$/i);
    await user.type(input, 'Hey Priya!');
    await user.click(within(chatRegion).getByRole('button', { name: /^send$/i }));
    expect(await within(chatRegion).findByRole('alert')).toHaveTextContent(/network drop/i);
    expect(input).toHaveValue('Hey Priya!');

    // Retry succeeds -> same clientMessageId reused for idempotency!
    await user.click(within(chatRegion).getByRole('button', { name: /^send$/i }));
    expect(await within(chatRegion).findByText('Hey Priya!')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(postSpy.mock.calls[0][1].clientMessageId).toBe(postSpy.mock.calls[1][1].clientMessageId);

    // Back button returns to list view on mobile
    await user.click(within(chatRegion).getByRole('button', { name: /back to conversations/i }));
    expect(screen.getByRole('heading', { name: /conversations/i })).toBeInTheDocument();
  });

  it('shows Message button on another user profile and starts conversation', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/auth/csrf-token') return Promise.resolve({ data: { success: true, data: { csrfToken: 'c1' } } });
      if (url === '/profiles/priya_v') return Promise.resolve({ data: { success: true, data: { user: { ...priya, bio: '', followersCount: 0, followingCount: 0, createdAt: '2026-12-01T10:00:00.000Z' } } } });
      if (url === `/users/${priya._id}/posts`) return Promise.resolve({ data: { success: true, data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } } } });
      if (url === '/messages/conversations') return Promise.resolve({ data: { success: true, data: { conversations: [sampleConversation] } } });
      if (url === '/messages/conversations/conv-1/messages') return Promise.resolve({ data: { success: true, data: { conversation: sampleConversation, messages: [], pagination: { limit: 20, hasMore: false, nextCursor: null } } } });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    vi.spyOn(api, 'post').mockResolvedValueOnce({
      data: { success: true, data: { conversation: sampleConversation } },
    });
    vi.spyOn(api, 'patch').mockResolvedValue({ data: { success: true, data: { markedCount: 0 } } });

    renderAt('/profile/priya_v');
    await user.click(await screen.findByRole('button', { name: /^message$/i }));

    expect(await screen.findByRole('heading', { name: /conversations/i })).toBeInTheDocument();
  });

  it('cleans up polling timer on unmount and works across all five themes', async () => {
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval');
    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      if (url === '/messages/conversations') return Promise.resolve({ data: { success: true, data: { conversations: [sampleConversation] } } });
      if (url === '/messages/conversations/conv-1/messages') return Promise.resolve({ data: { success: true, data: { conversation: sampleConversation, messages: [], pagination: { limit: 20, hasMore: false, nextCursor: null } } } });
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
    vi.spyOn(api, 'patch').mockResolvedValue({ data: { success: true, data: { markedCount: 0 } } });

    const { unmount } = renderAt('/messages?conversation=conv-1');
    expect(await screen.findByRole('heading', { name: /conversations/i })).toBeInTheDocument();

    for (const [label, id] of [
      ['Light', 'light'],
      ['Dark', 'dark'],
      ['Midnight Blue', 'midnight'],
      ['Emerald', 'emerald'],
      ['Sunset', 'sunset'],
    ]) {
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: /change theme/i }));
      await user.click(screen.getByRole('option', { name: new RegExp(`^${label}$`, 'i') }));
      expect(document.documentElement.getAttribute('data-theme')).toBe(id);
    }

    unmount();
    expect(clearIntervalSpy).toHaveBeenCalled();
  });
});
