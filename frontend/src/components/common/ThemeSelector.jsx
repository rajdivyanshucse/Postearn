import { useEffect, useId, useRef, useState } from 'react';
import useTheme from '../../hooks/useTheme.js';
import styles from './ThemeSelector.module.css';

function ThemeSwatch({ preview, size = 'md' }) {
  return (
    <span
      className={`${styles.swatch} ${size === 'sm' ? styles.swatchSm : ''}`}
      aria-hidden="true"
    >
      <span className={styles.swatchBg} style={{ backgroundColor: preview.bg }} />
      <span className={styles.swatchSurface} style={{ backgroundColor: preview.surface }} />
      <span className={styles.swatchAccent} style={{ backgroundColor: preview.accent }} />
    </span>
  );
}

export default function ThemeSelector({ compact = false, align = 'right' }) {
  const { theme, currentTheme, themes, setTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);

  const containerRef = useRef(null);
  const triggerRef = useRef(null);
  const optionRefs = useRef([]);
  const listboxId = useId();

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const activeIndex = Math.max(
      0,
      themes.findIndex((t) => t.id === theme)
    );
    const frameId = requestAnimationFrame(() => {
      optionRefs.current[activeIndex]?.focus();
    });

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);

    return () => {
      cancelAnimationFrame(frameId);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, theme, themes]);

  const handleSelect = (themeId) => {
    setTheme(themeId);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
    }
  };

  const handleOptionKeyDown = (event, index) => {
    const lastIndex = themes.length - 1;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = index === lastIndex ? 0 : index + 1;
      optionRefs.current[next]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = index === 0 ? lastIndex : index - 1;
      optionRefs.current[prev]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      optionRefs.current[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      optionRefs.current[lastIndex]?.focus();
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      handleSelect(themes[index].id);
    }
  };

  return (
    <div className={styles.container} ref={containerRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.trigger} ${compact ? styles.triggerCompact : ''}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={`Theme: ${currentTheme.name}. Change theme`}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={handleTriggerKeyDown}
      >
        <ThemeSwatch preview={currentTheme.preview} size="sm" />
        <span className={compact ? styles.compactLabel : styles.label}>Theme</span>
        <span className={styles.caret} aria-hidden="true">
          &#9662;
        </span>
      </button>

      {isOpen ? (
        <ul
          id={listboxId}
          role="listbox"
          aria-label="Select application theme"
          className={`${styles.menu} ${align === 'left' ? styles.menuLeft : styles.menuRight}`}
        >
          {themes.map((item, index) => {
            const isSelected = item.id === theme;
            const nameId = `${listboxId}-${item.id}-name`;
            const descId = `${listboxId}-${item.id}-desc`;
            return (
              <li
                key={item.id}
                role="option"
                aria-selected={isSelected}
                aria-labelledby={nameId}
                aria-describedby={descId}
                tabIndex={-1}
                ref={(el) => {
                  optionRefs.current[index] = el;
                }}
                data-theme-option={item.id}
                className={`${styles.option} ${isSelected ? styles.optionSelected : ''}`}
                onClick={() => handleSelect(item.id)}
                onKeyDown={(event) => handleOptionKeyDown(event, index)}
              >
                <ThemeSwatch preview={item.preview} />
                <span className={styles.optionText}>
                  <span id={nameId} className={styles.optionName}>
                    {item.name}
                  </span>
                  <span id={descId} className={styles.optionDesc}>
                    {item.description}
                  </span>
                </span>
                {isSelected ? (
                  <span className={styles.activeBadge} aria-hidden="true">
                    &#10003; Active
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
