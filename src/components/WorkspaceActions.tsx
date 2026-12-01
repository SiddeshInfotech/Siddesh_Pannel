'use client';

import { useEffect, useState } from 'react';
import { LogOut, Moon, Sun } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

const buttonClass = 'inline-flex size-8 items-center justify-center rounded-[10px] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-violet';

export default function WorkspaceActions() {
  const { logout } = useAuth();
  const [isDark, setIsDark] = useState(true);

  useEffect(() => {
    const theme = localStorage.getItem('theme') ?? 'dark';
    document.documentElement.classList.toggle('light', theme !== 'dark');
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsDark(theme === 'dark');
  }, []);

  const toggleTheme = () => {
    document.documentElement.classList.toggle('light', isDark);
    localStorage.setItem('theme', isDark ? 'light' : 'dark');
    setIsDark(!isDark);
  };

  const themeLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <>
      <button
        type="button"
        onClick={toggleTheme}
        title={themeLabel}
        aria-label={themeLabel}
        className={`${buttonClass} hover:bg-accent-violet/10`}
      >
        {isDark ? <Sun className="size-4 text-amber-500" /> : <Moon className="size-4 text-slate-800" />}
      </button>
      <button
        type="button"
        onClick={logout}
        title="Logout"
        aria-label="Logout"
        className={`${buttonClass} text-rose-500 hover:bg-rose-500/10`}
      >
        <LogOut className="size-4" />
      </button>
    </>
  );
}
