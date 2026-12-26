import type { PreviewDataState } from './types';

const validStates: PreviewDataState[] = ['data', 'loading', 'empty', 'error'];
const listeners = new Set<() => void>();

function initialState(): PreviewDataState {
  if (!import.meta.env.DEV) return 'data';
  const query = new URLSearchParams(window.location.search).get('previewState');
  if (query && validStates.includes(query as PreviewDataState)) return query as PreviewDataState;
  const stored = localStorage.getItem('previewState');
  return stored && validStates.includes(stored as PreviewDataState) ? stored as PreviewDataState : 'data';
}

let state = initialState();

export function getPreviewState(): PreviewDataState {
  return import.meta.env.DEV ? state : 'data';
}

export function setPreviewState(next: PreviewDataState): void {
  if (!import.meta.env.DEV) return;
  state = next;
  localStorage.setItem('previewState', next);
  listeners.forEach((listener) => listener());
}

export function subscribePreviewState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
