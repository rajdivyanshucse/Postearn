import { useContext } from 'react';
import { ThemeContext } from '../context/ThemeContext.jsx';
import { DEFAULT_THEME, THEMES, getThemeById } from '../utils/themes.js';

const FALLBACK_THEME_CONTEXT = {
  theme: DEFAULT_THEME,
  currentTheme: getThemeById(DEFAULT_THEME),
  themes: THEMES,
  setTheme: () => {},
};

export default function useTheme() {
  const context = useContext(ThemeContext);
  return context || FALLBACK_THEME_CONTEXT;
}
