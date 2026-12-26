import { Button, Card, Subtitle1, Body1 } from '@fluentui/react-components';
import { AddRegular, SubtractRegular, DeleteRegular } from '@fluentui/react-icons';
import type { CartLine, MenuItem } from '../types/menu';

export function CartSummary({ lines, menu, updateQuantity }: { lines: CartLine[]; menu: MenuItem[]; updateQuantity: (itemId: string, quantity: number) => void }) {
  const resolved = lines.map((line) => ({ line, item: menu.find((entry) => entry.id === line.itemId) })).filter((entry) => entry.item);
  return <div className="cart-list">
    {resolved.map(({ line, item }) => item && (
      <Card key={line.itemId} className="cart-line">
        <img src={item.image} alt="" loading="lazy" />
        <div className="cart-line-info"><Subtitle1>{item.name}</Subtitle1><Body1>{item.description}</Body1><span>Qty {line.quantity} · K{item.price} each</span></div>
        <strong className="cart-line-price">K{line.quantity * item.price}</strong>
        <div className="quantity-controls" aria-label={`${item.name} quantity`}>
          <Button size="small" appearance="subtle" icon={line.quantity === 1 ? <DeleteRegular /> : <SubtractRegular />} aria-label={`Remove one ${item.name}`} onClick={() => updateQuantity(item.id, line.quantity - 1)} />
          <span>{line.quantity}</span>
          <Button size="small" appearance="subtle" icon={<AddRegular />} aria-label={`Add one ${item.name}`} onClick={() => updateQuantity(item.id, line.quantity + 1)} />
        </div>
      </Card>
    ))}
  </div>;
}
