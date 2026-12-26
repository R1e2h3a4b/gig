import { business } from '../../config/business';
import type { CartLine, CustomerDetails, MenuItem, OrderType, PaymentMethod, PreparedOrder } from '../../types/menu';

export function unavailableCartItemIds(lines: CartLine[], menu: MenuItem[]): string[] {
  return lines.filter((line) => !menu.some((item) => item.id === line.itemId)).map((line) => line.itemId);
}

export function currentMenuSubtotal(lines: CartLine[], menu: MenuItem[]): number {
  return lines.reduce((sum, line) => sum + (menu.find((item) => item.id === line.itemId)?.price ?? 0) * line.quantity, 0);
}

export function eligiblePayments(orderType: OrderType): PaymentMethod[] {
  return orderType === 'eat-in' ? ['momo', 'venue-cash'] : ['momo'];
}

export function deliveryFeeFor(orderType: OrderType): number {
  return orderType === 'delivery' ? business.deliveryFee : 0;
}

export function calculateTotal(subtotal: number, orderType: OrderType): number {
  return subtotal + deliveryFeeFor(orderType);
}

export function validateOrder(customer: CustomerDetails, subtotal: number): string | null {
  if (!customer.name.trim()) return 'Enter your name to prepare the order.';
  if (!/^\+?[\d\s()-]{8,20}$/.test(customer.phone.trim())) return 'Enter a valid phone number, including your country code.';
  if (customer.orderType === 'delivery' && !customer.address.trim()) return 'Add a delivery address in Lusaka.';
  if (!eligiblePayments(customer.orderType).includes(customer.paymentMethod)) return 'Cash at venue is only available for eat-in orders.';
  if (subtotal <= 0) return 'Add at least one menu item to your order.';
  if (calculateTotal(subtotal, customer.orderType) > business.maximumOrderTotal) return `Orders are capped at K${business.maximumOrderTotal}. Remove an item to continue.`;
  return null;
}

export function createPreparedOrder(lines: CartLine[], menu: MenuItem[], customer: CustomerDetails): PreparedOrder {
  const orderLines = lines.flatMap((line) => {
    const item = menu.find((entry) => entry.id === line.itemId);
    return item ? [{ item, quantity: line.quantity, lineTotal: item.price * line.quantity }] : [];
  });
  const subtotal = orderLines.reduce((sum, line) => sum + line.lineTotal, 0);
  return {
    code: String(Math.floor(1000 + Math.random() * 9000)),
    customer,
    lines: orderLines,
    subtotal,
    deliveryFee: deliveryFeeFor(customer.orderType),
    total: calculateTotal(subtotal, customer.orderType),
    createdAt: new Date().toISOString(),
  };
}
