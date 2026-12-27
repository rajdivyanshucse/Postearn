import PostCard from './PostCard.jsx';
import styles from './PostList.module.css';

function FeedSkeleton() {
  return (
    <div className={styles.list} role="status" aria-label="Loading posts" aria-busy="true">
      {[0, 1, 2].map((idx) => (
        <div key={idx} className={styles.skeletonCard} aria-hidden="true">
          <div className={styles.skeletonHeader}>
            <div className={styles.skeletonCircle} />
            <div className={styles.skeletonLines}>
              <div className={`${styles.skeletonLine} ${styles.skeletonShort}`} />
              <div className={`${styles.skeletonLine} ${styles.skeletonMedium}`} />
            </div>
          </div>
          <div className={`${styles.skeletonLine} ${styles.skeletonFull}`} />
          <div className={`${styles.skeletonLine} ${styles.skeletonMedium}`} />
        </div>
      ))}
    </div>
  );
}

export default function PostList({
  posts,
  currentUserId,
  isInitialLoading,
  initialError,
  onRetryInitial,
  hasMore,
  isLoadingMore,
  loadMoreError,
  onLoadMore,
  pendingLikeIds = new Set(),
  likeErrors = {},
  onToggleLike,
  commentsByPost = {},
  onToggleComments,
  onRetryComments,
  onLoadMoreComments,
  onAddComment,
  onDeleteComment,
  onEditPost,
  onDeletePost,
  emptyTitle = 'No posts yet',
  emptyMessage = 'Be the first to share an update using the composer above.',
}) {
  if (isInitialLoading) {
    return <FeedSkeleton />;
  }

  if (initialError) {
    return (
      <section className={styles.stateCard} role="alert">
        <h2 className={styles.stateTitle}>Unable to load feed</h2>
        <p className={styles.stateText}>{initialError}</p>
        <button type="button" className={styles.retryButton} onClick={onRetryInitial}>
          Try Again
        </button>
      </section>
    );
  }

  if (posts.length === 0) {
    return (
      <section className={styles.stateCard}>
        <h2 className={styles.stateTitle}>{emptyTitle}</h2>
        <p className={styles.stateText}>{emptyMessage}</p>
      </section>
    );
  }

  return (
    <div className={styles.list} aria-label="Social feed posts">
      {posts.map((post) => (
        <PostCard
          key={post._id}
          post={post}
          currentUserId={currentUserId}
          isLikePending={pendingLikeIds.has(post._id)}
          likeError={likeErrors[post._id] || ''}
          onToggleLike={onToggleLike}
          commentState={commentsByPost[post._id]}
          onToggleComments={onToggleComments}
          onRetryComments={onRetryComments}
          onLoadMoreComments={onLoadMoreComments}
          onAddComment={onAddComment}
          onDeleteComment={onDeleteComment}
          onEditPost={onEditPost}
          onDeletePost={onDeletePost}
        />
      ))}

      <div className={styles.paginationArea}>
        {loadMoreError ? (
          <div className={styles.loadMoreError} role="alert">
            <span>{loadMoreError}</span>
            <button type="button" className={styles.inlineRetry} onClick={onLoadMore}>
              Retry
            </button>
          </div>
        ) : null}

        {hasMore ? (
          <button
            type="button"
            className={styles.loadMoreButton}
            onClick={onLoadMore}
            disabled={isLoadingMore}
            aria-busy={isLoadingMore}
          >
            {isLoadingMore ? 'Loading...' : 'Load More'}
          </button>
        ) : (
          <p className={styles.caughtUp}>You&apos;re all caught up.</p>
        )}
      </div>
    </div>
  );
}
