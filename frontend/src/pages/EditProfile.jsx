import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  deleteMyAvatar,
  getMyProfile,
  updateMyProfile,
  uploadMyAvatar,
} from '../services/profileService.js';
import { extractApiError } from '../services/api.js';
import { getInitials, validateProfileForm } from '../utils/profileValidation.js';
import { validateImageFile } from '../utils/postValidation.js';
import LoadingScreen from '../components/common/LoadingScreen.jsx';
import ThemeSelector from '../components/common/ThemeSelector.jsx';
import styles from './EditProfile.module.css';

const formatFileSize = (bytes) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export default function EditProfile() {
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [values, setValues] = useState({
    name: user?.name || '',
    username: user?.username || '',
    bio: user?.bio || '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Profile picture state (kept independent so photo actions never clobber unsaved text edits)
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState(user?.profileImage?.url || '');
  const [avatarLoadError, setAvatarLoadError] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const [avatarSuccess, setAvatarSuccess] = useState('');
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [isRemovingAvatar, setIsRemovingAvatar] = useState(false);
  const [isConfirmingRemove, setIsConfirmingRemove] = useState(false);

  const fileInputRef = useRef(null);
  const previewUrlRef = useRef('');
  const avatarPendingRef = useRef(false);

  const profileBackUrl = user?.username ? `/profile/${user.username}` : '/';

  const revokePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = '';
    }
  };

  useEffect(() => {
    return () => {
      revokePreview();
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadCurrent = async () => {
      try {
        const data = await getMyProfile();
        if (active && data.user) {
          setValues({
            name: data.user.name || '',
            username: data.user.username || '',
            bio: data.user.bio || '',
          });
          setCurrentAvatarUrl(data.user.profileImage?.url || '');
          setAvatarLoadError(false);
        }
      } catch (error) {
        if (active) {
          const parsed = extractApiError(error, 'Could not load your current profile.');
          setFormError(parsed.message);
        }
      } finally {
        if (active) {
          setIsLoadingProfile(false);
        }
      }
    };

    loadCurrent();
    return () => {
      active = false;
    };
  }, []);

  const resetFileInput = () => {
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAvatarFileChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setAvatarError('');
    setAvatarSuccess('');
    setIsConfirmingRemove(false);

    const validationError = validateImageFile(file);
    if (validationError) {
      setAvatarError(validationError);
      resetFileInput();
      return;
    }

    revokePreview();
    const objectUrl = URL.createObjectURL(file);
    previewUrlRef.current = objectUrl;
    setSelectedFile(file);
    setPreviewUrl(objectUrl);
  };

  const handleCancelPreview = () => {
    revokePreview();
    setSelectedFile(null);
    setPreviewUrl('');
    setAvatarError('');
    resetFileInput();
  };

  const handleChoosePhotoClick = () => {
    if (isUploadingAvatar || isRemovingAvatar) {
      return;
    }
    setAvatarError('');
    setAvatarSuccess('');
    fileInputRef.current?.click();
  };

  const handleSaveAvatar = async () => {
    if (!selectedFile || avatarPendingRef.current) {
      return;
    }

    avatarPendingRef.current = true;
    setIsUploadingAvatar(true);
    setAvatarError('');
    setAvatarSuccess('');

    try {
      const data = await uploadMyAvatar(selectedFile);
      const nextUrl = data.user?.profileImage?.url || '';
      setCurrentAvatarUrl(nextUrl);
      setAvatarLoadError(false);
      revokePreview();
      setSelectedFile(null);
      setPreviewUrl('');
      resetFileInput();
      setAvatarSuccess(
        data.mediaCleanupPending
          ? 'Profile picture updated. Old image cleanup is queued.'
          : 'Profile picture updated successfully.'
      );
      await refreshUser().catch(() => {});
    } catch (error) {
      const parsed = extractApiError(error, 'Could not upload profile picture. Please try again.');
      setAvatarError(parsed.message);
    } finally {
      avatarPendingRef.current = false;
      setIsUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!currentAvatarUrl || avatarPendingRef.current) {
      return;
    }

    avatarPendingRef.current = true;
    setIsRemovingAvatar(true);
    setAvatarError('');
    setAvatarSuccess('');

    try {
      const data = await deleteMyAvatar();
      setCurrentAvatarUrl(data.user?.profileImage?.url || '');
      setAvatarLoadError(false);
      setIsConfirmingRemove(false);
      setAvatarSuccess(
        data.mediaCleanupPending
          ? 'Profile picture removed. Storage cleanup is queued.'
          : 'Profile picture removed successfully.'
      );
      await refreshUser().catch(() => {});
    } catch (error) {
      const parsed = extractApiError(error, 'Could not remove profile picture. Please try again.');
      setAvatarError(parsed.message);
    } finally {
      avatarPendingRef.current = false;
      setIsRemovingAvatar(false);
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (formError) {
      setFormError('');
    }
    if (successMessage) {
      setSuccessMessage('');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSaving) {
      return;
    }

    const validationErrors = validateProfileForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setFormError('');
      return;
    }

    setErrors({});
    setFormError('');
    setSuccessMessage('');
    setIsSaving(true);

    try {
      const data = await updateMyProfile(values);
      const updatedUser = data.user;
      await refreshUser();
      setSuccessMessage('Profile updated successfully.');
      const nextUsername = updatedUser?.username || values.username.trim().toLowerCase();
      navigate(`/profile/${nextUsername}`, {
        replace: true,
        state: { profileUpdatedMessage: 'Profile updated successfully.' },
      });
    } catch (error) {
      const parsed = extractApiError(error, 'Could not update profile. Please try again.');
      if (parsed.code === 'DUPLICATE_USERNAME') {
        setErrors({ username: parsed.message });
      } else {
        setFormError(parsed.message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    navigate(profileBackUrl);
  };

  if (isLoadingProfile) {
    return <LoadingScreen message="Loading your profile..." />;
  }

  const bioLength = values.bio.length;
  const counterClass =
    bioLength > 200
      ? `${styles.counter} ${styles.counterError}`
      : bioLength >= 180
        ? `${styles.counter} ${styles.counterWarn}`
        : styles.counter;

  const displayedAvatarUrl = previewUrl || (!avatarLoadError ? currentAvatarUrl : '');
  const isAvatarBusy = isUploadingAvatar || isRemovingAvatar;
  const displayName = values.name || user?.name || 'User';

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <div className={styles.topBar}>
          <Link to={profileBackUrl} className={styles.backLink}>
            &larr; Back to Profile
          </Link>
          <ThemeSelector compact />
        </div>

        <section className={styles.card}>
          <h1 className={styles.title}>Edit Profile</h1>
          <p className={styles.subtitle}>
            Update your profile picture, public display name, username, and bio.
          </p>

          <section className={styles.avatarSection} aria-label="Profile picture">
            <div className={styles.avatarRow}>
              <div className={styles.avatarFrame}>
                {displayedAvatarUrl ? (
                  <img
                    src={displayedAvatarUrl}
                    alt={
                      previewUrl
                        ? `Preview of new avatar for ${displayName}`
                        : `${displayName}'s current avatar`
                    }
                    className={styles.avatar}
                    onError={() => {
                      if (!previewUrl) {
                        setAvatarLoadError(true);
                      }
                    }}
                  />
                ) : (
                  <div
                    className={styles.avatarFallback}
                    aria-label={`${displayName}'s default avatar`}
                  >
                    {getInitials(displayName)}
                  </div>
                )}
              </div>

              <div className={styles.avatarDetails}>
                <h2 className={styles.avatarHeading}>Profile picture</h2>
                <p className={styles.avatarNote}>
                  JPEG, PNG, or WebP up to 5 MB. Cropped cleanly to a square avatar.
                </p>

                {selectedFile ? (
                  <p className={styles.selectedFileMeta}>
                    Selected: <strong>{selectedFile.name}</strong> ({formatFileSize(selectedFile.size)})
                  </p>
                ) : null}

                <input
                  ref={fileInputRef}
                  id="edit-avatar-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className={styles.hiddenFileInput}
                  onChange={handleAvatarFileChange}
                  disabled={isAvatarBusy}
                />

                <div className={styles.avatarActions}>
                  {selectedFile ? (
                    <>
                      <button
                        type="button"
                        className={styles.savePhotoButton}
                        onClick={handleSaveAvatar}
                        disabled={isAvatarBusy}
                        aria-busy={isUploadingAvatar}
                      >
                        {isUploadingAvatar ? 'Uploading...' : 'Save Photo'}
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryAvatarButton}
                        onClick={handleCancelPreview}
                        disabled={isAvatarBusy}
                        aria-label="Cancel photo selection"
                      >
                        Cancel Preview
                      </button>
                    </>
                  ) : isConfirmingRemove ? (
                    <>
                      <button
                        type="button"
                        className={styles.confirmRemoveButton}
                        onClick={handleRemoveAvatar}
                        disabled={isAvatarBusy}
                        aria-busy={isRemovingAvatar}
                      >
                        {isRemovingAvatar ? 'Removing...' : 'Confirm Remove'}
                      </button>
                      <button
                        type="button"
                        className={styles.secondaryAvatarButton}
                        onClick={() => setIsConfirmingRemove(false)}
                        disabled={isAvatarBusy}
                        aria-label="Keep current photo"
                      >
                        Keep Photo
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={styles.secondaryAvatarButton}
                        onClick={handleChoosePhotoClick}
                        disabled={isAvatarBusy}
                      >
                        {currentAvatarUrl ? 'Change Photo' : 'Upload Photo'}
                      </button>
                      {currentAvatarUrl ? (
                        <button
                          type="button"
                          className={styles.removePhotoButton}
                          onClick={() => {
                            setAvatarError('');
                            setAvatarSuccess('');
                            setIsConfirmingRemove(true);
                          }}
                          disabled={isAvatarBusy}
                        >
                          Remove Photo
                        </button>
                      ) : null}
                    </>
                  )}
                </div>
              </div>
            </div>

            {avatarError ? (
              <div className={styles.alertError} role="alert">
                {avatarError}
              </div>
            ) : null}
            {avatarSuccess ? (
              <div className={styles.alertSuccess} role="status">
                {avatarSuccess}
              </div>
            ) : null}
          </section>

          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            {formError ? (
              <div className={styles.alertError} role="alert">
                {formError}
              </div>
            ) : null}
            {successMessage ? (
              <div className={styles.alertSuccess} role="status">
                {successMessage}
              </div>
            ) : null}

            <div className={styles.field}>
              <label className={styles.label} htmlFor="edit-name">
                Name
              </label>
              <input
                id="edit-name"
                name="name"
                type="text"
                value={values.name}
                onChange={handleChange}
                disabled={isSaving}
                aria-invalid={Boolean(errors.name)}
                className={`${styles.input} ${errors.name ? styles.inputError : ''}`}
              />
              {errors.name ? (
                <p className={styles.errorText} role="alert">
                  {errors.name}
                </p>
              ) : null}
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="edit-username">
                Username
              </label>
              <input
                id="edit-username"
                name="username"
                type="text"
                value={values.username}
                onChange={handleChange}
                disabled={isSaving}
                aria-invalid={Boolean(errors.username)}
                className={`${styles.input} ${errors.username ? styles.inputError : ''}`}
              />
              {errors.username ? (
                <p className={styles.errorText} role="alert">
                  {errors.username}
                </p>
              ) : (
                <p className={styles.hint}>
                  3–30 characters: lowercase letters, numbers, and underscores.
                </p>
              )}
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="edit-bio">
                Bio
              </label>
              <textarea
                id="edit-bio"
                name="bio"
                value={values.bio}
                onChange={handleChange}
                disabled={isSaving}
                placeholder="Tell people a little about yourself"
                aria-invalid={Boolean(errors.bio)}
                className={`${styles.textarea} ${errors.bio ? styles.inputError : ''}`}
              />
              <div className={styles.metaRow}>
                {errors.bio ? (
                  <p className={styles.errorText} role="alert">
                    {errors.bio}
                  </p>
                ) : (
                  <p className={styles.hint}>Optional short bio shown on your profile.</p>
                )}
                <p className={counterClass}>{bioLength}/200</p>
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="edit-email-readonly">
                Email (read-only)
              </label>
              <input
                id="edit-email-readonly"
                type="email"
                value={user?.email || ''}
                disabled
                readOnly
                className={styles.input}
              />
            </div>

            <div className={styles.actions}>
              <button
                type="button"
                className={styles.cancelButton}
                onClick={handleCancel}
                disabled={isSaving}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={styles.saveButton}
                disabled={isSaving}
                aria-busy={isSaving}
              >
                {isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
