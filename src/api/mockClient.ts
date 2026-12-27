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
    if (!import.meta.env.DEV) throw new Error('Online ordering is temporarily unavailable because the shared order service has not been configured. Please contact the restaurant directly.');
    localStorage.setItem(ORDER_KEY, JSON.stringify(order));
    return order;
  },
  clearPreparedOrder: async () => {
    localStorage.removeItem(ORDER_KEY);
  },
  listOrders: async () => { throw new Error('The shared staff dashboard requires the configured shared order service.'); },
  updateOrderStatus: async () => { throw new Error('The shared staff dashboard requires the configured shared order service.'); },
  cancelOrder: async () => { throw new Error('Order cancellation requires the configured shared order service.'); },
  verifyOrderPayment: async () => { throw new Error('Payment verification requires the configured shared order service.'); },
  signInStaff: async () => { throw new Error('Staff sign-in requires the configured shared order service.'); },
  signOutStaff: async () => undefined,
  getStaffSession: async () => null,
  getCustomerOrderStatus: async (orderId) => {
    const stored = localStorage.getItem(ORDER_KEY);
    if (!stored) return null;
    const order = JSON.parse(stored) as PreparedOrder;
    return order.id === orderId ? { status: 'pending', paymentVerified: false, orderNumber: order.code } : null;
  },
  listAdminMenuItems: async () => [],
  upsertMenuItem: async () => { throw new Error('Admin product management requires the configured shared order service.'); },
  deleteMenuItem: async () => { throw new Error('Admin product management requires the configured shared order service.'); },
  setMenuItemAvailability: async () => { throw new Error('Admin product management requires the configured shared order service.'); },
  listCategories: async () => [],
  upsertCategory: async () => { throw new Error('Category management requires the configured shared order service.'); },
  deleteCategory: async () => { throw new Error('Category management requires the configured shared order service.'); },
  getRestaurantProfile: async () => ({ name: 'Restaurant', momoNumber: '', openingHours: '', paidUntil: null, isActive: true }),
  updateRestaurantProfile: async () => { throw new Error('Restaurant settings require the configured shared order service.'); },
  getReports: async (range) => ({ range, orders: 0, revenue: 0, pending: 0, completed: 0, cancelled: 0 }),
  listAuditLog: async () => [],
  exportAuditLog: async () => [],
  exportAllData: async () => ({}),
  hardDeleteOrder: async () => { throw new Error('Hard deletion requires the configured shared order service.'); },
  deleteCompletedOrdersBefore: async () => 0,
  listStaffAccounts: async () => [],
  manageStaffAccount: async () => ({ ok: false }),
};

export { ORDER_KEY };
