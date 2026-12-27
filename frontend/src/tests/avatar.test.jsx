import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import api, { clearStoredCsrfToken } from '../services/api.js';
import { ThemeProvider } from '../context/ThemeContext.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { AppRoutes } from '../App.jsx';

const baseUser = {
  _id: '660f112233445566778899aa',
  name: 'Aarav Sharma',
  username: 'aarav_sharma',
  email: 'aarav@example.com',
  bio: 'Developer',
  profileImage: { url: '' },
  followersCount: 2,
  followingCount: 1,
  createdAt: '2026-12-01T10:00:00.000Z',
};

const renderEditProfile = () =>
  render(
    <ThemeProvider>
      <MemoryRouter initialEntries={['/profile/edit']}>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>
  );

describe('Phase 22 — Frontend Profile Picture Upload & Management', () => {
  let currentUser;
  let createObjectUrlSpy;
  let revokeObjectUrlSpy;

  beforeEach(() => {
    vi.restoreAllMocks();
    clearStoredCsrfToken();
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.removeAttribute('data-theme');

    currentUser = { ...baseUser, profileImage: { url: '' } };
    createObjectUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-avatar-preview');
    revokeObjectUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/auth/me' || url === '/profiles/me') {
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      if (url === '/auth/csrf-token') {
        return Promise.resolve({ data: { success: true, data: { csrfToken: 'csrf-tok' } } });
      }
      return Promise.reject(new Error(`Unexpected GET ${url}`));
    });
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  it('displays default initials avatar and Upload Photo button when user has no avatar', async () => {
    renderEditProfile();

    expect(await screen.findByLabelText(/aarav sharma's default avatar/i)).toHaveTextContent('AS');
    expect(screen.getByRole('button', { name: /upload photo/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /remove photo/i })).not.toBeInTheDocument();
  });

  it('displays existing avatar and Change Photo / Remove Photo controls when avatar exists', async () => {
    currentUser = {
      ...baseUser,
      profileImage: { url: 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg' },
    };

    renderEditProfile();

    const img = await screen.findByRole('img', { name: /aarav sharma's current avatar/i });
    expect(img).toHaveAttribute('src', 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg');
    expect(screen.getByRole('button', { name: /change photo/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /remove photo/i })).toBeInTheDocument();
  });

  it('validates file type and size before previewing, shows preview on valid file, and revokes URL on cancel', async () => {
    const user = userEvent.setup();
    renderEditProfile();

    await screen.findByRole('button', { name: /upload photo/i });
    const fileInput = document.getElementById('edit-avatar-input');

    // Unsupported SVG (bypass native accept filter with applyAccept: false to test JS validation)
    const userNoAccept = userEvent.setup({ applyAccept: false });
    const svgFile = new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' });
    await userNoAccept.upload(fileInput, svgFile);
    expect(await screen.findByRole('alert')).toHaveTextContent(/only jpeg, png, and webp/i);
    expect(createObjectUrlSpy).not.toHaveBeenCalled();

    // Oversized > 5 MB
    const bigFile = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', {
      type: 'image/png',
    });
    await user.upload(fileInput, bigFile);
    expect(await screen.findByRole('alert')).toHaveTextContent(/5 mb or smaller/i);
    expect(createObjectUrlSpy).not.toHaveBeenCalled();

    // Valid PNG shows preview
    const pngFile = new File([new Uint8Array(128)], 'me.png', { type: 'image/png' });
    await user.upload(fileInput, pngFile);

    const preview = await screen.findByRole('img', { name: /preview of new avatar/i });
    expect(preview).toHaveAttribute('src', 'blob:mock-avatar-preview');
    expect(screen.getByText(/me\.png/i)).toBeInTheDocument();

    // Cancel revokes preview object URL
    await user.click(screen.getByRole('button', { name: /cancel photo selection/i }));
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-avatar-preview');
    expect(screen.queryByRole('img', { name: /preview of new avatar/i })).not.toBeInTheDocument();
    expect(screen.getByLabelText(/aarav sharma's default avatar/i)).toBeInTheDocument();
  });

  it('uploads selected avatar as FormData, guards duplicate submits, updates UI, and refreshes AuthContext', async () => {
    const user = userEvent.setup();
    let resolveUpload;
    const postSpy = vi.spyOn(api, 'post').mockImplementation((url) => {
      if (url === '/profiles/me/avatar') {
        return new Promise((resolve) => {
          resolveUpload = resolve;
        });
      }
      return Promise.reject(new Error(`Unexpected POST ${url}`));
    });

    renderEditProfile();
    await screen.findByRole('button', { name: /upload photo/i });

    const pngFile = new File([new Uint8Array(64)], 'portrait.png', { type: 'image/png' });
    await user.upload(document.getElementById('edit-avatar-input'), pngFile);

    const saveBtn = await screen.findByRole('button', { name: /save photo/i });
    await user.click(saveBtn);
    await user.click(screen.getByRole('button', { name: /uploading/i }));

    expect(postSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledBody] = postSpy.mock.calls[0];
    expect(calledUrl).toBe('/profiles/me/avatar');
    expect(calledBody).toBeInstanceOf(FormData);
    expect(calledBody.get('avatar')).toBe(pngFile);

    const nextUser = {
      ...baseUser,
      profileImage: { url: 'https://res.cloudinary.com/demo/image/upload/v2/portrait.png' },
    };
    currentUser = nextUser;
    resolveUpload({ data: { success: true, data: { user: nextUser } } });

    expect(await screen.findByRole('status')).toHaveTextContent(/profile picture updated/i);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith('blob:mock-avatar-preview');
    expect(screen.getByRole('img', { name: /current avatar/i })).toHaveAttribute(
      'src',
      'https://res.cloudinary.com/demo/image/upload/v2/portrait.png'
    );
  });

  it('keeps preview active and displays error message when upload fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'post').mockRejectedValueOnce({
      response: {
        status: 502,
        data: { error: { code: 'CLOUDINARY_UPLOAD_FAILED', message: 'Upload failed. Try again.' } },
      },
    });

    renderEditProfile();
    await screen.findByRole('button', { name: /upload photo/i });

    const pngFile = new File([new Uint8Array(64)], 'retry.png', { type: 'image/png' });
    await user.upload(document.getElementById('edit-avatar-input'), pngFile);
    await user.click(await screen.findByRole('button', { name: /save photo/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/upload failed\. try again\./i);
    expect(screen.getByRole('img', { name: /preview of new avatar/i })).toBeInTheDocument();
    expect(revokeObjectUrlSpy).not.toHaveBeenCalled();
  });

  it('requires confirmation before removing avatar and falls back to initials on success', async () => {
    const user = userEvent.setup();
    currentUser = {
      ...baseUser,
      profileImage: { url: 'https://res.cloudinary.com/demo/image/upload/v1/aarav.jpg' },
    };

    const deleteSpy = vi.spyOn(api, 'delete').mockImplementation((url) => {
      if (url === '/profiles/me/avatar') {
        currentUser = { ...baseUser, profileImage: { url: '' } };
        return Promise.resolve({ data: { success: true, data: { user: currentUser } } });
      }
      return Promise.reject(new Error(`Unexpected DELETE ${url}`));
    });

    renderEditProfile();
    await user.click(await screen.findByRole('button', { name: /remove photo/i }));
    expect(deleteSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /confirm remove/i }));

    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('/profiles/me/avatar'));
    expect(await screen.findByRole('status')).toHaveTextContent(/profile picture removed/i);
    expect(screen.getByLabelText(/aarav sharma's default avatar/i)).toHaveTextContent('AS');
  });

  it('works cleanly with all five themes on Edit Profile', async () => {
    const user = userEvent.setup();
    renderEditProfile();
    await screen.findByRole('button', { name: /upload photo/i });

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
      expect(screen.getByRole('button', { name: /upload photo/i })).toBeVisible();
    }
  });
});
