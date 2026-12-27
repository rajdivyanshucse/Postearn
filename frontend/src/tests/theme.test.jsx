import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api, { clearStoredCsrfToken } from '../services/api.js';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';
import ThemeSelector from '../components/common/ThemeSelector.jsx';
import { THEME_STORAGE_KEY, THEMES } from '../utils/themes.js';

const sampleUser = {
  _id: '660f112233445566778899aa',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav@example.com',
  bio: '',
  profileImage: { url: '' },
  followersCount: 0,
  followingCount: 0,
};

const renderWithTheme = (ui) => render(<ThemeProvider>{ui}</ThemeProvider>);

const renderFullApp = (initialEntries = ['/']) =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={initialEntries}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );

describe('Phase 21 — Multi-Theme System', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearStoredCsrfToken();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute('data-theme');
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  it('defaults to Light theme when localStorage has no saved preference', () => {
    renderWithTheme(<ThemeSelector />);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(screen.getByRole('button', { name: /theme: light/i })).toBeInTheDocument();
  });

  it('falls back safely to Light theme when localStorage contains an invalid value', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'not-a-real-theme');

    renderWithTheme(<ThemeSelector />);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(screen.getByRole('button', { name: /theme: light/i })).toBeInTheDocument();
  });

  it('falls back safely to Light theme when localStorage throws', async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    renderWithTheme(<ThemeSelector />);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    await user.click(screen.getByRole('button', { name: /theme: light/i }));
    await user.click(screen.getByRole('option', { name: /^emerald$/i }));

    expect(document.documentElement.getAttribute('data-theme')).toBe('emerald');
  });

  it('switches between all five themes and updates data-theme, selected state, and localStorage', async () => {
    const user = userEvent.setup();
    renderWithTheme(<ThemeSelector />);

    for (const themeItem of THEMES) {
      const trigger = screen.getByRole('button', { name: /change theme/i });
      await user.click(trigger);

      const listbox = screen.getByRole('listbox', { name: /select application theme/i });
      expect(within(listbox).getAllByRole('option')).toHaveLength(5);

      const option = within(listbox).getByRole('option', {
        name: new RegExp(`^${themeItem.name}$`, 'i'),
      });
      await user.click(option);

      expect(document.documentElement.getAttribute('data-theme')).toBe(themeItem.id);
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(themeItem.id);
      expect(screen.getByRole('button', { name: new RegExp(`theme: ${themeItem.name}`, 'i') })).toBeInTheDocument();

      // Verify selected state is indicated via aria-selected and non-color "Active" badge
      await user.click(screen.getByRole('button', { name: /change theme/i }));
      const selectedOption = screen.getByRole('option', { selected: true });
      expect(selectedOption).toHaveAttribute('data-theme-option', themeItem.id);
      expect(within(selectedOption).getByText(/active/i)).toBeInTheDocument();
      await user.keyboard('{Escape}');
    }
  });

  it('persists selected theme across remount (page refresh)', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithTheme(<ThemeSelector />);

    await user.click(screen.getByRole('button', { name: /theme: light/i }));
    await user.click(screen.getByRole('option', { name: /^midnight blue$/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('midnight');

    unmount();
    document.documentElement.removeAttribute('data-theme');

    renderWithTheme(<ThemeSelector />);

    expect(document.documentElement.getAttribute('data-theme')).toBe('midnight');
    expect(screen.getByRole('button', { name: /theme: midnight blue/i })).toBeInTheDocument();
  });

  it('supports keyboard navigation (ArrowDown, Home, End, Enter, Escape)', async () => {
    const user = userEvent.setup();
    renderWithTheme(<ThemeSelector />);

    const trigger = screen.getByRole('button', { name: /theme: light/i });
    trigger.focus();

    await user.keyboard('{ArrowDown}');
    const listbox = await screen.findByRole('listbox', { name: /select application theme/i });
    const options = within(listbox).getAllByRole('option');

    await waitFor(() => expect(options[0]).toHaveFocus());

    await user.keyboard('{End}');
    expect(options[4]).toHaveFocus();
    expect(options[4]).toHaveAttribute('data-theme-option', 'sunset');

    await user.keyboard('{Home}');
    expect(options[0]).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(options[1]).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('persists theme across logout and login and stores no sensitive data in localStorage', async () => {
    const user = userEvent.setup();

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me') {
        return Promise.resolve({ data: { success: true, data: { user: sampleUser } } });
      }
      if (url === '/auth/csrf-token') {
        return Promise.resolve({ data: { success: true, data: { csrfToken: 'csrf-123' } } });
      }
      if (url.startsWith('/posts')) {
        return Promise.resolve({
          data: {
            success: true,
            data: { posts: [], pagination: { limit: 10, hasMore: false, nextCursor: null } },
          },
        });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });

    vi.spyOn(api, 'post').mockImplementation((url) => {
      if (url === '/auth/logout') {
        return Promise.resolve({ data: { success: true } });
      }
      if (url === '/auth/login') {
        return Promise.resolve({
          data: { success: true, data: { user: sampleUser, csrfToken: 'csrf-456' } },
        });
      }
      return Promise.reject(new Error(`Unexpected POST ${url}`));
    });

    renderFullApp(['/']);

    expect(await screen.findByRole('heading', { name: /^feed$/i })).toBeInTheDocument();

    // Switch theme to Sunset on Feed page
    await user.click(screen.getByRole('button', { name: /theme: light/i }));
    await user.click(screen.getByRole('option', { name: /^sunset$/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('sunset');

    // Log out
    await user.click(screen.getByRole('button', { name: /log out/i }));
    expect(await screen.findByRole('heading', { name: /log in to postearn/i })).toBeInTheDocument();

    // Theme remains Sunset on Login page
    expect(document.documentElement.getAttribute('data-theme')).toBe('sunset');
    expect(screen.getByRole('button', { name: /theme: sunset/i })).toBeInTheDocument();

    // Log back in
    await user.type(screen.getByLabelText(/email or username/i), 'aarav_sharma');
    await user.type(screen.getByLabelText(/^password$/i), 'StrongPass1!');
    await user.click(screen.getByRole('button', { name: /log in/i }));

    expect(await screen.findByRole('heading', { name: /^feed$/i })).toBeInTheDocument();
    expect(document.documentElement.getAttribute('data-theme')).toBe('sunset');

    // Only non-sensitive theme key is stored in localStorage
    expect(Object.keys(localStorage)).toEqual([THEME_STORAGE_KEY]);
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('sunset');
  });

  it('syncs theme across browser tabs via storage event', async () => {
    renderWithTheme(<ThemeSelector />);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'emerald' })
      );
    });

    await waitFor(() => {
      expect(document.documentElement.getAttribute('data-theme')).toBe('emerald');
    });
  });
});
