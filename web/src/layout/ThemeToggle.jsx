import { Button } from '../design/components/Button.jsx';
import { setTheme, useTheme } from '../design/theme.js';

const icons = {
  dark: <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />,
  light: (
    <>
      <circle cx="12" cy="12" r="5" />
      <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
    </>
  ),
};

export function ThemeToggle() {
  const next = useTheme() === 'dark' ? 'light' : 'dark';

  return (
    <Button variant="ghost" onClick={() => setTheme(next)} aria-label={`Switch to ${next} theme`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {icons[next]}
      </svg>
    </Button>
  );
}
