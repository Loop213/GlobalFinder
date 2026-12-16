'use client';

import React, { useEffect, useState } from 'react';
import { Moon, Sun, Monitor } from 'lucide-react';

type ThemeMode = 'system' | 'light' | 'dark';

export function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>('system');

  useEffect(() => {
    try {
      const stored = localStorage.getItem('color-scheme');
      if (stored === 'light' || stored === 'dark') {
        setMode(stored);
      } else {
        setMode('system');
      }
    } catch {
      setMode('system');
    }

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      const stored = localStorage.getItem('color-scheme');
      if (!stored) {
        document.documentElement.classList.toggle('dark', mq.matches);
      }
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const applyMode = (next: ThemeMode) => {
    setMode(next);
    const meta = document.querySelector('meta[name="color-scheme"]');
    try {
      if (next === 'system') {
        localStorage.removeItem('color-scheme');
        if (meta) meta.setAttribute('content', 'light dark');
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        document.documentElement.classList.toggle('dark', prefersDark);
      } else {
        localStorage.setItem('color-scheme', next);
        if (meta) meta.setAttribute('content', next);
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
    } catch {
      // Ignore storage failures
    }
  };

  const nextMode: ThemeMode = mode === 'system' ? 'light' : mode === 'light' ? 'dark' : 'system';
  const label =
    mode === 'system' ? 'Theme: System' : mode === 'light' ? 'Theme: Light' : 'Theme: Dark';

  return (
    <button
      type="button"
      onClick={() => applyMode(nextMode)}
      aria-label={`${label}. Click to switch theme`}
      title={label}
      className="inline-flex items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent min-h-[34px]"
    >
      {mode === 'dark' ? (
        <Moon className="h-4 w-4 text-indigo-400" aria-hidden="true" />
      ) : mode === 'light' ? (
        <Sun className="h-4 w-4 text-amber-500" aria-hidden="true" />
      ) : (
        <Monitor className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
      )}
      <span className="hidden sm:inline capitalize">{mode}</span>
    </button>
  );
}
