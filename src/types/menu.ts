export type MenuCategory = 'Mains' | 'Sides' | 'Drinks';

export interface MenuItem {
  id: string;
  name: string;
  category: MenuCategory;
  price: number;
  description: string;
  note: string;
  availability: 'Available' | 'Popular';
  image: string;
}

export interface CartLine {
  itemId: string;
  quantity: number;
  unitPrice: number;
}

export type OrderType = 'eat-in' | 'pickup' | 'delivery';
export type PaymentMethod = 'momo' | 'venue-cash';

export interface CustomerDetails {
  name: string;
  phone: string;
  orderType: OrderType;
  paymentMethod: PaymentMethod;
  paymentReference: string;
  address: string;
}

export interface PreparedOrder {
  id?: string;
  accessToken?: string;
  status?: 'pending' | 'confirmed' | 'payment_received' | 'preparing' | 'ready' | 'completed' | 'cancelled';
  paymentVerified?: boolean;
  code: string;
  customer: CustomerDetails;
  lines: Array<{ item: MenuItem; quantity: number; lineTotal: number }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  createdAt: string;
}
