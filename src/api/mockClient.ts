import { menuItems } from '../data/menu';
import type { PreparedOrder } from '../types/menu';
import type { ApiClient } from './types';
import { getPreviewState } from './previewState';

const ORDER_KEY = 'smart-menu-prepared-order';

async function applyPreviewState<T>(data: T, emptyValue: T): Promise<T> {
  const state = getPreviewState();
  if (state === 'loading') return new Promise<T>(() => undefined);
  if (state === 'error') throw new Error('The menu service is taking a short break. Please try again.');
  await new Promise((resolve) => window.setTimeout(resolve, 180));
  return state === 'empty' ? emptyValue : data;
}

export const mockClient: ApiClient = {
  listMenuItems: () => applyPreviewState(menuItems, []),
  getPreparedOrder: async () => {
    const stored = localStorage.getItem(ORDER_KEY);
    const order = stored ? JSON.parse(stored) as PreparedOrder : null;
    return applyPreviewState(order, null);
  },
  savePreparedOrder: async (order) => {
    localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  },
  clearPreparedOrder: async () => {
    localStorage.removeItem(ORDER_KEY);
  },
};

export { ORDER_KEY };
