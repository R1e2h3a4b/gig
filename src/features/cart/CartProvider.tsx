import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import type { CartLine } from '../../types/menu';
import { addItem, cartCount, cartSubtotal, setQuantity } from './cart';
import type { MenuItem } from '../../types/menu';

const CART_KEY = 'smart-menu-cart';
interface CartContextValue {
  lines: CartLine[];
  count: number;
  subtotal: number;
  add: (item: MenuItem) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clear: () => void;
}
const CartContext = createContext<CartContextValue | null>(null);

function readCart(): CartLine[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    return raw ? JSON.parse(raw) as CartLine[] : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: PropsWithChildren) {
  const [lines, setLines] = useState<CartLine[]>(readCart);
  useEffect(() => localStorage.setItem(CART_KEY, JSON.stringify(lines)), [lines]);
  const value = useMemo<CartContextValue>(() => ({
    lines,
    count: cartCount(lines),
    subtotal: cartSubtotal(lines),
    add: (item) => setLines((current) => addItem(current, item.id, item.price)),
    updateQuantity: (itemId, quantity) => setLines((current) => setQuantity(current, itemId, quantity)),
    clear: () => setLines([]),
  }), [lines]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used inside CartProvider.');
  return context;
}
