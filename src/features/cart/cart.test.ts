import { describe, expect, it } from 'vitest';
import { addItem, cartCount, cartSubtotal, setQuantity } from './cart';

describe('cart calculations', () => {
  it('adds and increments items and calculates the ZMW subtotal', () => {
    const lines = addItem(addItem([], 'nshima-chicken', 85), 'nshima-chicken', 85);
    expect(cartCount(lines)).toBe(2);
    expect(cartSubtotal(lines)).toBe(170);
  });

  it('removes a line when its quantity reaches zero', () => {
    expect(setQuantity([{ itemId: 'maheu-original', quantity: 1, unitPrice: 15 }], 'maheu-original', 0)).toEqual([]);
  });
});
