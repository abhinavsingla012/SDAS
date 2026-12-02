import { useSyncExternalStore } from 'react';

function subscribe(callback) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

const getTheme = () => document.documentElement.dataset.theme;

export const useTheme = () => useSyncExternalStore(subscribe, getTheme);

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem('theme', theme);
}

export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
