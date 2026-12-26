import { describe, expect, it } from 'vitest';
import { customerStatusCopy } from './customerStatus';

describe('customer order status copy', () => {
  it('shows the customer the received/pending message', () => {
    expect(customerStatusCopy('pending', 'LLH-000452', 185, 'pickup', 'momo')).toEqual({
      title: 'We received your order',
      message: 'We are waiting for the restaurant to confirm it.',
    });
  });

  it('shows confirmed MoMo amount, recipient, and order reference', () => {
    expect(customerStatusCopy('confirmed', 'LLH-000452', 185, 'pickup', 'momo').message).toContain('K185 to 0973926587 using MoMo. Use reference LLH-000452');
  });

  it('uses the delivery rider wording for ready delivery orders', () => {
    expect(customerStatusCopy('ready', 'LLH-000452', 185, 'delivery', 'momo').message).toContain('rider is on the way');
  });
});
