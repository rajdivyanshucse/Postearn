import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { getProfileByUsername } from '../services/profileService.js';
import { followUserRequest, unfollowUserRequest } from '../services/followService.js';
import { extractApiError } from '../services/api.js';
import { formatJoinedDate, getInitials } from '../utils/profileValidation.js';
import LoadingScreen from '../components/common/LoadingScreen.jsx';
import FollowListModal from '../components/profile/FollowListModal.jsx';
import styles from './Profile.module.css';

export default function Profile() {
  const { username } = useParams();
  const location = useLocation();
  const { user: currentUser, refreshUser } = useAuth();

  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'not_found' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const [imageError, setImageError] = useState(false);

  const [isFollowPending, setIsFollowPending] = useState(false);
  const [followError, setFollowError] = useState('');
  const [activeListModal, setActiveListModal] = useState(null); // null | 'followers' | 'following'
  const followPendingRef = useRef(false);

  const successMessage = location.state?.profileUpdatedMessage || '';

  const loadProfile = useCallback(async () => {
    if (!username) {
      setStatus('not_found');
      return;
    }

    setStatus('loading');
    setErrorMessage('');
    setImageError(false);
    setFollowError('');
    setActiveListModal(null);

    try {
      const data = await getProfileByUsername(username);
      if (!data.user) {
        setProfile(null);
        setStatus('not_found');
        return;
      }
      setProfile(data.user);
      setStatus('ready');
    } catch (error) {
      const parsed = extractApiError(error, 'Could not load profile.');
      setProfile(null);
      if (parsed.status === 404) {
        setStatus('not_found');
      } else {
        setErrorMessage(parsed.message);
        setStatus('error');
      }
    }
  }, [username]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  if (status === 'loading') {
    return <LoadingScreen message="Loading profile..." />;
  }

  if (status === 'not_found') {
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <section className={styles.stateCard}>
            <h1 className={styles.name}>User not found</h1>
            <p className={styles.placeholderText}>
              No account exists for @{username}. It may have been renamed or removed.
            </p>
            <Link to="/" className={styles.primaryLink}>
              Back to Home
            </Link>
          </section>
        </div>
      </main>
    );
  }

  if (status === 'error') {
    return (
      <main className={styles.page}>
        <div className={styles.container}>
          <section className={styles.stateCard} role="alert">
            <h1 className={styles.name}>Unable to load profile</h1>
            <p className={styles.placeholderText}>{errorMessage}</p>
            <button type="button" className={styles.retryButton} onClick={loadProfile}>
              Try Again
            </button>
          </section>
        </div>
      </main>
    );
  }

  const isOwnProfile = Boolean(currentUser?._id && profile?._id && currentUser._id === profile._id);
  const isFollowing = Boolean(profile?.isFollowing);
  const avatarUrl = profile.profileImage?.url && !imageError ? profile.profileImage.url : '';
  const joinedLabel = formatJoinedDate(profile.createdAt);

  const handleToggleFollow = async () => {
    if (!profile?._id || isOwnProfile || followPendingRef.current) {
      return;
    }

    followPendingRef.current = true;
    setIsFollowPending(true);
    setFollowError('');

    try {
      const data = isFollowing
        ? await unfollowUserRequest(profile._id)
        : await followUserRequest(profile._id);

      // Update UI strictly after confirmed server response
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: typeof data.isFollowing === 'boolean' ? data.isFollowing : !isFollowing,
              followersCount:
                typeof data.followersCount === 'number' ? data.followersCount : prev.followersCount,
            }
          : prev
      );

      // Keep authenticated user's own followingCount fresh
      refreshUser().catch(() => {});
    } catch (error) {
      const parsed = extractApiError(error, 'Could not update follow status. Please try again.');
      setFollowError(parsed.message);
    } finally {
      followPendingRef.current = false;
      setIsFollowPending(false);
    }
  };

  return (
    <main className={styles.page}>
      <div className={styles.container}>
        <nav className={styles.topBar} aria-label="Profile navigation">
          <Link to="/" className={styles.backLink}>
            &larr; Back to Home
          </Link>
        </nav>

        {successMessage ? (
          <div className={styles.successBanner} role="status">
            {successMessage}
          </div>
        ) : null}

        <section className={styles.card} aria-label="Profile summary">
          <div className={styles.headerRow}>
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={`${profile.name}'s avatar`}
                className={styles.avatar}
                onError={() => setImageError(true)}
              />
            ) : (
              <div className={styles.avatarFallback} aria-label={`${profile.name}'s default avatar`}>
                {getInitials(profile.name)}
              </div>
            )}

            {isOwnProfile ? (
              <Link to="/profile/edit" className={styles.editButton}>
                Edit Profile
              </Link>
            ) : (
              <button
                type="button"
                className={`${styles.followButton} ${isFollowing ? styles.followingButton : ''}`}
                onClick={handleToggleFollow}
                disabled={isFollowPending}
                aria-busy={isFollowPending}
                aria-pressed={isFollowing}
              >
                {isFollowPending
                  ? isFollowing
                    ? 'Unfollowing...'
                    : 'Following...'
                  : isFollowing
                    ? 'Following'
                    : 'Follow'}
              </button>
            )}
          </div>

          {followError ? (
            <p className={styles.followError} role="alert">
              {followError}
            </p>
          ) : null}

          <div className={styles.identity}>
            <h1 className={styles.name}>{profile.name}</h1>
            <p className={styles.username}>@{profile.username}</p>
            {profile.bio ? (
              <p className={styles.bio}>{profile.bio}</p>
            ) : isOwnProfile ? (
              <p className={styles.bioPlaceholder}>No bio yet. Add a short bio in Edit Profile.</p>
            ) : null}
            {joinedLabel ? <p className={styles.joined}>Joined {joinedLabel}</p> : null}
          </div>

          <div className={styles.statsRow} aria-label="Profile statistics">
            <button
              type="button"
              className={styles.statButton}
              onClick={() => setActiveListModal('followers')}
            >
              <strong className={styles.statValue}>{profile.followersCount ?? 0}</strong>{' '}
              Followers
            </button>
            <button
              type="button"
              className={styles.statButton}
              onClick={() => setActiveListModal('following')}
            >
              <strong className={styles.statValue}>{profile.followingCount ?? 0}</strong>{' '}
              Following
            </button>
          </div>
        </section>

        <section className={styles.card} aria-label="User posts">
          <h2 className={styles.sectionTitle}>Posts</h2>
          <div className={styles.placeholderBox}>
            <p className={styles.placeholderTitle}>No posts to display yet</p>
            <p className={styles.placeholderText}>
              Posts will appear here once posting and feed features are implemented.
            </p>
          </div>
        </section>
      </div>

      {activeListModal ? (
        <FollowListModal
          userId={profile._id}
          profileName={profile.name}
          listType={activeListModal}
          onClose={() => setActiveListModal(null)}
        />
      ) : null}
    </main>
  );
}
