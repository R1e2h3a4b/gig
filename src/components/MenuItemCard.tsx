import { Button, Card, CardFooter, CardHeader, CardPreview, Badge, Subtitle1, Body1 } from '@fluentui/react-components';
import { AddRegular } from '@fluentui/react-icons';
import { motion, useReducedMotion } from 'framer-motion';
import type { MenuItem } from '../types/menu';

export function MenuItemCard({ item, onAdd }: { item: MenuItem; onAdd: (item: MenuItem) => void }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div whileHover={reduceMotion ? undefined : { y: -3 }} transition={{ duration: 0.18 }}>
      <Card className="menu-card">
        <CardPreview className="food-photo"><img src={item.image} alt={item.name} loading="lazy" /></CardPreview>
        <div className="menu-card-badges"><Badge appearance="tint">{item.category}</Badge><Badge color={item.availability === 'Popular' ? 'warning' : 'success'}>{item.availability}</Badge></div>
        <CardHeader header={<Subtitle1>{item.name}</Subtitle1>} description={<Body1>{item.description}</Body1>} />
        <div className="menu-card-meta"><strong>K{item.price}</strong><span>{item.note}</span></div>
        <CardFooter><Button appearance="secondary" icon={<AddRegular />} onClick={() => onAdd(item)}>Add to order</Button></CardFooter>
      </Card>
    </motion.div>
  );
}
