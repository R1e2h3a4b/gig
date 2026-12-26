import { describe, expect, it } from 'vitest';
import { calculateTotal, createPreparedOrder, currentMenuSubtotal, eligiblePayments, unavailableCartItemIds, validateOrder } from './policy';
import type { CartLine, CustomerDetails, MenuItem } from '../../types/menu';

const validCustomer: CustomerDetails = {
  name: 'Mwaka Phiri', phone: '+260 97 000 0000', orderType: 'delivery', paymentMethod: 'momo', paymentReference: '', address: 'Plot 12, Kabulonga Road, Kabulonga',
};

describe('order policy', () => {
  it('adds delivery fee and keeps remote orders MoMo-only', () => {
    expect(calculateTotal(235, 'delivery')).toBe(260);
    expect(eligiblePayments('pickup')).toEqual(['momo']);
  });

  it('allows venue cash only for eat-in and rejects over-cap orders', () => {
    expect(validateOrder({ ...validCustomer, orderType: 'pickup', paymentMethod: 'venue-cash' }, 100)).toContain('only available');
    expect(validateOrder(validCustomer, 500)).toContain('capped');
  });

  it('uses current menu prices for saved cart lines and identifies removed items', () => {
    const menu: MenuItem[] = [{ id: 'meal', name: 'Meal', category: 'Mains', price: 100, description: '', note: '', availability: 'Available', image: '' }];
    const lines: CartLine[] = [{ itemId: 'meal', quantity: 2, unitPrice: 75 }, { itemId: 'removed', quantity: 1, unitPrice: 20 }];

    expect(currentMenuSubtotal(lines, menu)).toBe(200);
    expect(unavailableCartItemIds(lines, menu)).toEqual(['removed']);
  });

  it('creates an order using current menu prices rather than saved cart prices', () => {
    const menu: MenuItem[] = [{ id: 'meal', name: 'Meal', category: 'Mains', price: 100, description: '', note: '', availability: 'Available', image: '' }];
    const lines: CartLine[] = [{ itemId: 'meal', quantity: 2, unitPrice: 75 }];
    const order = createPreparedOrder(lines, menu, validCustomer);

    expect(order.subtotal).toBe(200);
    expect(order.total).toBe(225);
  });
});
