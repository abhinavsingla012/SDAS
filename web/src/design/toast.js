import { useSyncExternalStore } from 'react';

const DISMISS_AFTER_MS = 6000;
const MAX_VISIBLE = 4;

let toasts = [];
let nextId = 1;
const listeners = new Set();

function emit() {
  listeners.forEach((listener) => listener());
}

export function dismissToast(id) {
  toasts = toasts.filter((item) => item.id !== id);
  emit();
}

export function toast({ title, message, tone = 'info' }) {
  const id = nextId++;
  toasts = [...toasts, { id, title, message, tone }].slice(-MAX_VISIBLE);
  emit();
  setTimeout(() => dismissToast(id), DISMISS_AFTER_MS);
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useToasts = () => useSyncExternalStore(subscribe, () => toasts);
