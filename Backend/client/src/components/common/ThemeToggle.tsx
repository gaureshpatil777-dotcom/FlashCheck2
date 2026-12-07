import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

export function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Toggle Dark and Light Mode"
      onClick={toggleTheme}
      className={`relative w-[56px] h-[28px] rounded-full p-[3px] flex items-center cursor-pointer transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-primary-container/40 ${
        isDark
          ? 'bg-surface-container-high border border-primary/30'
          : 'bg-surface-container-high border border-outline-variant'
      }`}
    >
      <span
        className={`theme-orb w-[20px] h-[20px] rounded-full flex items-center justify-center ${
          isDark
            ? 'translate-x-[28px] bg-secondary text-on-secondary shadow-[0_0_12px_rgba(93,230,255,0.65)]'
            : 'translate-x-0 bg-surface-container-lowest text-primary shadow-sm ring-1 ring-primary/30'
        }`}
      >
        {isDark ? <Moon className="w-3 h-3" /> : <Sun className="w-3 h-3" />}
      </span>
    </button>
  );
}
