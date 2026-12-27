import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_THEME,
  THEMES,
  applyThemeToDocument,
  getThemeById,
  isValidTheme,
  persistTheme,
  readStoredTheme,
} from '../utils/themes.js';

export const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => readStoredTheme());

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Keep multiple tabs synchronized when the user switches theme in another tab
  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key !== 'postearn_theme') {
        return;
      }
      const nextTheme = isValidTheme(event.newValue) ? event.newValue : DEFAULT_THEME;
      setThemeState(nextTheme);
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const setTheme = useCallback((nextThemeId) => {
    const safeTheme = isValidTheme(nextThemeId) ? nextThemeId : DEFAULT_THEME;
    setThemeState(safeTheme);
    applyThemeToDocument(safeTheme);
    persistTheme(safeTheme);
  }, []);

  const value = useMemo(
    () => ({
      theme,
      currentTheme: getThemeById(theme),
      themes: THEMES,
      setTheme,
    }),
    [theme, setTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
