import styles from './FeedToolbar.module.css';

export const FEED_SORT_OPTIONS = Object.freeze([
  { value: 'newest', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'popular', label: 'Most liked' },
]);

export const FEED_TYPE_OPTIONS = Object.freeze([
  { value: 'all', label: 'All posts' },
  { value: 'text', label: 'Text posts' },
  { value: 'image', label: 'Image posts' },
]);

export default function FeedToolbar({
  sort,
  type,
  onSortChange,
  onTypeChange,
}) {
  return (
    <div className={styles.toolbar} role="region" aria-label="Feed filters and sorting">
      <div className={styles.control}>
        <label htmlFor="feed-type-select" className={styles.label}>
          Show
        </label>
        <select
          id="feed-type-select"
          className={styles.select}
          value={type}
          onChange={(event) => onTypeChange(event.target.value)}
        >
          {FEED_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.control}>
        <label htmlFor="feed-sort-select" className={styles.label}>
          Sort by
        </label>
        <select
          id="feed-sort-select"
          className={styles.select}
          value={sort}
          onChange={(event) => onSortChange(event.target.value)}
        >
          {FEED_SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
