import { describe, expect, it } from 'vitest';
import { calculateTotal, eligiblePayments, validateOrder } from './policy';
import type { CustomerDetails } from '../../types/menu';

const validCustomer: CustomerDetails = {
  name: 'Mwaka Phiri', phone: '+260 97 000 0000', orderType: 'delivery', paymentMethod: 'momo', address: 'Plot 12, Kabulonga Road, Kabulonga',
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
});
