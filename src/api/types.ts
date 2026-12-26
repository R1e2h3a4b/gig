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
  updateOrderStatus(orderId: string, status: OrderStatus): Promise<void>;
  verifyOrderPayment(orderId: string, verified: boolean): Promise<void>;
  signInStaff(email: string, password: string): Promise<void>;
  signOutStaff(): Promise<void>;
  getStaffSession(): Promise<StaffSession | null>;
}

export type OrderStatus = 'pending' | 'confirmed' | 'payment_received' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export interface StaffSession {
  email: string;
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
