import { useMemo, useState } from 'react';
import { Badge, Button, Card, MessageBar, MessageBarBody, Tab, TabList, Title1, Body1, Subtitle1 } from '@fluentui/react-components';
import { ArrowRightRegular, FoodRegular, ShieldCheckmarkRegular } from '@fluentui/react-icons';
import { useNavigate } from 'react-router-dom';
import { MenuItemCard } from '../components/MenuItemCard';
import { EmptyState, ErrorState, LoadingCards } from '../components/DataStates';
import { useMenu } from '../features/menu/useMenu';
import { useCart } from '../features/cart/CartProvider';
import type { MenuCategory } from '../types/menu';

const categories = ['All', 'Mains', 'Sides', 'Drinks'] as const;
type CategoryFilter = typeof categories[number];

export function MenuPage() {
  const navigate = useNavigate();
  const { items, loading, error, reload } = useMenu();
  const { add } = useCart();
  const [category, setCategory] = useState<CategoryFilter>('All');
  const filtered = useMemo(() => category === 'All' ? items : items.filter((item) => item.category === category as MenuCategory), [category, items]);

  return (
    <div className="page-stack">
      <Card className="hero-card">
        <svg className="hero-mesh" aria-hidden="true" viewBox="0 0 800 400" preserveAspectRatio="none"><defs><radialGradient id="glow-a"><stop offset="0" stopColor="var(--brand-accent)" stopOpacity=".52" /><stop offset="1" stopColor="var(--brand-accent)" stopOpacity="0" /></radialGradient><radialGradient id="glow-b"><stop offset="0" stopColor="var(--brand-primary)" stopOpacity=".55" /><stop offset="1" stopColor="var(--brand-primary)" stopOpacity="0" /></radialGradient></defs><rect width="800" height="400" fill="url(#glow-a)" /><rect width="800" height="400" fill="url(#glow-b)" /></svg>
        <div className="hero-content"><p className="eyebrow"><span /> A good meal, made easy</p><Title1>Lusaka flavours, ready when you are.</Title1><Body1>Scan, choose a favourite and place your order from your phone. Enjoy it at the counter, collect takeaway, or have it delivered around Lusaka.</Body1><div className="hero-actions"><Button onClick={() => navigate('/order')} appearance="primary" icon={<ArrowRightRegular />}>Build your order</Button><Button as="a" href="#menu" appearance="secondary">Explore the menu</Button></div><p className="hero-footnote">Prices in ZMW · Delivery K25 · Orders up to K500</p></div>
      </Card>

      <section id="menu" className="section-stack" aria-labelledby="menu-heading">
        <div className="section-heading"><div className="section-title"><FoodRegular /><div><Subtitle1 id="menu-heading">From our kitchen</Subtitle1><p>Fresh picks, priced in kwacha</p></div></div><Badge appearance="tint" color="success">Made fresh in Lusaka</Badge></div>
        <TabList selectedValue={category} onTabSelect={(_, data) => setCategory(data.value as CategoryFilter)} className="category-tabs">{categories.map((entry) => <Tab key={entry} value={entry}>{entry}</Tab>)}</TabList>
        {loading ? <LoadingCards /> : error ? <ErrorState message={error} retry={() => void reload()} /> : filtered.length === 0 ? <EmptyState title="No dishes in this category yet" body="Choose another category or check back soon for fresh favourites." action={<Button appearance="primary" onClick={() => setCategory('All')}>Show all dishes</Button>} /> : <div className="menu-grid">{filtered.map((item) => <MenuItemCard key={item.id} item={item} onAdd={add} />)}</div>}
      </section>

      <Card className="policy-card"><ShieldCheckmarkRegular /><div><strong>Simple, secure handoff</strong><MessageBar intent="info"><MessageBarBody>Remote pickup and delivery orders are MoMo-only. Eat-in at the counter accepts cash or MoMo. Delivery is K25; the maximum order total is K500. Staff verify remote MoMo before preparing your order—demo codes do not confirm payment.</MessageBarBody></MessageBar></div></Card>
    </div>
  );
}
