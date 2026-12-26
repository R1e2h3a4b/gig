import { business } from '../../config/business';
import type { OrderStatus } from '../../api/types';

export interface CustomerStatusCopy {
  title: string;
  message: string;
}

export function customerStatusCopy(status: OrderStatus, orderNumber: string, total: number, orderType: 'eat-in' | 'pickup' | 'delivery', paymentMethod: 'momo' | 'venue-cash'): CustomerStatusCopy {
  const amount = `K${total}`;
  switch (status) {
    case 'pending':
      return { title: 'We received your order', message: 'We are waiting for the restaurant to confirm it.' };
    case 'confirmed':
      return paymentMethod === 'momo'
        ? { title: 'Confirmed — payment needed', message: `Please send ${amount} to ${business.momoDisplayNumber} using MoMo. Use reference ${orderNumber}. Staff will confirm once payment is received.` }
        : { title: 'Confirmed', message: `Your order is confirmed. Please pay ${amount} in cash at the venue. Reference: ${orderNumber}.` };
    case 'payment_received':
      return { title: 'Payment received', message: 'Thank you. The restaurant will start preparing your order shortly.' };
    case 'preparing':
      return { title: 'Being prepared', message: 'Your food is being prepared.' };
    case 'ready':
      return orderType === 'delivery'
        ? { title: 'Ready', message: 'Your food is ready and the rider is on the way.' }
        : { title: 'Ready for pickup', message: 'Your order is ready. Please collect it from the restaurant.' };
    case 'completed':
      return { title: 'Completed', message: 'Your order is complete. Enjoy your meal!' };
    case 'cancelled':
      return { title: 'Order cancelled', message: 'This order was cancelled. Contact the restaurant if you need help.' };
  }
}
