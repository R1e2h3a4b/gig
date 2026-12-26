import type { CartLine } from '../../types/menu';

export function addItem(lines: CartLine[], itemId: string, unitPrice: number): CartLine[] {
  const existing = lines.find((line) => line.itemId === itemId);
  return existing
    ? lines.map((line) => line.itemId === itemId ? { ...line, quantity: line.quantity + 1 } : line)
    : [...lines, { itemId, quantity: 1, unitPrice }];
}

export function setQuantity(lines: CartLine[], itemId: string, quantity: number): CartLine[] {
  if (quantity <= 0) return lines.filter((line) => line.itemId !== itemId);
  return lines.map((line) => line.itemId === itemId ? { ...line, quantity } : line);
}

export function cartSubtotal(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
}

export function cartCount(lines: CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}
