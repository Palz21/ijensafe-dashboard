import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'light' | 'night';

function readInitialTheme(): ThemeMode {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'night' ? 'night' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(readInitialTheme);

  const applyTheme = useCallback((next: ThemeMode, animate: boolean) => {
    const root = document.documentElement;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (animate && !reducedMotion) {
      root.classList.add('theme-switching');
      window.setTimeout(() => {
        root.classList.remove('theme-switching');
      }, 250);
    }

    root.dataset.theme = next;
    root.style.colorScheme = next === 'night' ? 'dark' : 'light';
    try {
      window.localStorage.setItem('ijensafe-theme', next);
    } catch {
      // Abaikan jika penyimpanan lokal dibatasi
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', next === 'night' ? '#0F1312' : '#1D2422');
    }
    setTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    applyTheme(theme === 'light' ? 'night' : 'light', true);
  }, [applyTheme, theme]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'ijensafe-theme' && (e.newValue === 'light' || e.newValue === 'night')) {
        applyTheme(e.newValue, false);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [applyTheme]);

  return { theme, toggleTheme, setTheme: (m: ThemeMode) => applyTheme(m, true) };
}
