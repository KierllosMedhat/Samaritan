import { computed, effect, Injectable, signal } from '@angular/core';
import { isNativeMobile, nativePlugins } from './native-bridge';

export type ThemeMode = 'light' | 'dark';
const STORAGE_KEY = 'samaritan.theme';

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {}
  return 'light';
}

@Injectable({ providedIn: 'root' })
export class Theme {
  readonly mode = signal<ThemeMode>(readInitialTheme());
  readonly isDark = computed(() => this.mode() === 'dark');

  constructor() {
    effect(() => {
      const current = this.mode();
      document.documentElement.setAttribute('data-theme', current);
      document.documentElement.style.colorScheme = current;
      const color = current === 'dark' ? '#0c1412' : '#174c43';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', color);
      if (isNativeMobile()) {
        const statusBar = nativePlugins()?.StatusBar;
        void statusBar?.setBackgroundColor({ color }).catch(() => {});
        void statusBar?.setStyle({ style: 'DARK' }).catch(() => {});
      }
      try { localStorage.setItem(STORAGE_KEY, current); } catch {}
    });
  }

  toggle(): void {
    this.mode.update(m => (m === 'dark' ? 'light' : 'dark'));
  }

  set(mode: ThemeMode): void {
    this.mode.set(mode);
  }
}
