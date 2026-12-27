import type { MenuItem, PreparedOrder } from '../types/menu';

export type PreviewDataState = 'data' | 'loading' | 'empty' | 'error';

export interface CustomerOrderStatus {
  status: OrderStatus;
  paymentVerified: boolean;
  orderNumber: string;
}

export interface ApiClient {
  listMenuItems(): Promise<MenuItem[]>;
  getPreparedOrder(): Promise<PreparedOrder | null>;
  getCustomerOrderStatus(orderId: string, accessToken: string): Promise<CustomerOrderStatus | null>;
  savePreparedOrder(order: PreparedOrder): Promise<PreparedOrder>;
  clearPreparedOrder(): Promise<void>;
  listOrders(): Promise<StaffOrder[]>;
  updateOrderStatus(orderId: string, status: Exclude<OrderStatus, 'cancelled'>): Promise<void>;
  cancelOrder(orderId: string, reason: string): Promise<void>;
  verifyOrderPayment(orderId: string, verified: boolean): Promise<void>;
  signInStaff(email: string, password: string): Promise<void>;
  signOutStaff(): Promise<void>;
  getStaffSession(): Promise<StaffSession | null>;
  listAdminMenuItems(): Promise<AdminMenuItem[]>;
  upsertMenuItem(item: Omit<AdminMenuItem, 'availability'> & { availability: 'Available' | 'Popular' }): Promise<string>;
  deleteMenuItem(itemId: string): Promise<void>;
  setMenuItemAvailability(itemId: string, available: boolean): Promise<void>;
  listCategories(): Promise<MenuCategory[]>;
  upsertCategory(category: MenuCategory): Promise<string>;
  deleteCategory(categoryId: string): Promise<void>;
  getRestaurantProfile(): Promise<RestaurantProfile>;
  updateRestaurantProfile(profile: RestaurantProfile): Promise<void>;
  getReports(range: 'today' | 'history'): Promise<AdminReport>;
  listAuditLog(limit?: number): Promise<AuditEntry[]>;
  exportAuditLog(): Promise<AuditEntry[]>;
  exportAllData(): Promise<Record<string, unknown>>;
  hardDeleteOrder(orderId: string): Promise<void>;
  deleteCompletedOrdersBefore(cutoff: string): Promise<number>;
  listStaffAccounts(): Promise<StaffAccount[]>;
  manageStaffAccount(action: 'create' | 'reset_password' | 'block' | 'unblock' | 'change_role' | 'delete', payload: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export type OrderStatus = 'pending' | 'confirmed' | 'payment_received' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export type StaffRole = 'admin' | 'super_admin';

export interface StaffSession {
  userId: string;
  email: string;
  role: StaffRole;
}

export interface StaffOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  orderType: 'eat-in' | 'pickup' | 'delivery';
  paymentMethod: 'momo' | 'venue-cash';
  paymentReference: string | null;
  paymentVerified: boolean;
  address: string | null;
  items: Array<{ name: string; quantity: number; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
}

export interface AdminMenuItem extends MenuItem {
  isActive: boolean;
  sortOrder: number;
}

export interface MenuCategory {
  id: string;
  name: string;
  sortOrder: number;
  isActive: boolean;
}

export interface RestaurantProfile {
  name: string;
  momoNumber: string;
  openingHours: string;
  paidUntil: string | null;
  isActive: boolean;
}

export interface StaffAccount {
  id: string;
  email: string;
  displayName: string;
  role: StaffRole;
  blocked: boolean;
  blockedAt: string | null;
  createdAt: string;
}

export interface AuditEntry {
  id: number;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface AdminReport {
  range: 'today' | 'history';
  orders: number;
  revenue: number;
  pending?: number;
  completed?: number;
  cancelled?: number;
  byStatus?: Record<string, number>;
}
