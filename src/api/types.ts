import type { MenuItem, PreparedOrder } from '../types/menu';

export type PreviewDataState = 'data' | 'loading' | 'empty' | 'error';

export interface ApiClient {
  listMenuItems(): Promise<MenuItem[]>;
  getPreparedOrder(): Promise<PreparedOrder | null>;
  savePreparedOrder(order: PreparedOrder): Promise<void>;
  clearPreparedOrder(): Promise<void>;
}
