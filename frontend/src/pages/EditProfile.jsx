import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getMyProfile, updateMyProfile } from '../services/profileService.js';
import { extractApiError } from '../services/api.js';
import { getInitials, validateProfileForm } from '../utils/profileValidation.js';
import LoadingScreen from '../components/common/LoadingScreen.jsx';
import ThemeSelector from '../components/common/ThemeSelector.jsx';
import styles from './EditProfile.module.css';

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

  const profileBackUrl = user?.username ? `/profile/${user.username}` : '/';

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
      const parsed = extractApiError(error, 'Unable to update profile.');
      if (parsed.code === 'DUPLICATE_USERNAME') {
        setErrors({ username: parsed.message });
      } else if (Array.isArray(parsed.details) && parsed.details.length > 0) {
        const nextErrors = {};
        for (const item of parsed.details) {
          if (item.field && item.message) {
            nextErrors[item.field] = item.message;
          }
        }
        setErrors(nextErrors);
      }
      setFormError(parsed.message);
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
            Update your public display name, username, and bio.
          </p>

          <div className={styles.avatarNotice}>
            {user?.profileImage?.url ? (
              <img
                src={user.profileImage.url}
                alt={`${user.name}'s avatar`}
                className={styles.avatar}
              />
            ) : (
              <div className={styles.avatarFallback} aria-hidden="true">
                {getInitials(values.name || user?.name)}
              </div>
            )}
            <p className={styles.avatarNote}>
              Profile photo upload will be available in a later phase.
            </p>
          </div>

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
