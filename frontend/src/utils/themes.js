export const THEME_STORAGE_KEY = 'postearn_theme';

export const DEFAULT_THEME = 'light';

export const THEMES = [
  {
    id: 'light',
    name: 'Light',
    description: 'Clean white canvas with crisp blue accents',
    isDark: false,
    preview: {
      bg: '#f4f6f9',
      surface: '#ffffff',
      accent: '#2563eb',
    },
  },
  {
    id: 'dark',
    name: 'Dark',
    description: 'Deep charcoal surfaces with balanced light text',
    isDark: true,
    preview: {
      bg: '#111317',
      surface: '#161a20',
      accent: '#60a5fa',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight Blue',
    description: 'Deep navy palette with bright blue highlights',
    isDark: true,
    preview: {
      bg: '#070d1c',
      surface: '#0d172c',
      accent: '#5aa9ff',
    },
  },
  {
    id: 'emerald',
    name: 'Emerald',
    description: 'Dark forest green with luminous emerald accents',
    isDark: true,
    preview: {
      bg: '#061410',
      surface: '#0a1f18',
      accent: '#34d399',
    },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Warm cream canvas with coral-orange accents',
    isDark: false,
    preview: {
      bg: '#fdf4ee',
      surface: '#fffcf9',
      accent: '#c2410c',
    },
  },
];

export const VALID_THEME_IDS = new Set(THEMES.map((t) => t.id));

export function isValidTheme(themeId) {
  return typeof themeId === 'string' && VALID_THEME_IDS.has(themeId);
}

export function getThemeById(themeId) {
  return THEMES.find((t) => t.id === themeId) || THEMES[0];
}

export function readStoredTheme() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_THEME;
    }
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(stored) ? stored : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function persistTheme(themeId) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
    }
  } catch {
    // Storage unavailable (e.g. private browsing restrictions); keep in-memory state
  }
}

export function applyThemeToDocument(themeId) {
  if (typeof document === 'undefined' || !document.documentElement) {
    return;
  }
  const safeTheme = isValidTheme(themeId) ? themeId : DEFAULT_THEME;
  document.documentElement.setAttribute('data-theme', safeTheme);
}
