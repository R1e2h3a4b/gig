import { useMemo, useState, type FormEvent } from 'react';
import { Badge, Button, Card, Field, Input, MessageBar, MessageBarBody, Radio, RadioGroup, Select, Textarea, Title1, Title3, Body1, Divider } from '@fluentui/react-components';
import { ArrowRightRegular, CartRegular, PersonRegular, ShieldCheckmarkRegular } from '@fluentui/react-icons';
import { useNavigate } from 'react-router-dom';
import { business } from '../config/business';
import { api } from '../api';
import { isBackendConfigured } from '../api/supabaseConfig';
import { CartSummary } from '../components/CartSummary';
import { EmptyState, ErrorState, LoadingCards } from '../components/DataStates';
import { useCart } from '../features/cart/CartProvider';
import { useMenu } from '../features/menu/useMenu';
import { calculateTotal, createPreparedOrder, currentMenuSubtotal, eligiblePayments, unavailableCartItemIds, validateOrder } from '../features/order/policy';
import type { CustomerDetails, OrderType, PaymentMethod } from '../types/menu';

const initialDetails: CustomerDetails = { name: '', phone: '', orderType: 'delivery', paymentMethod: 'momo', paymentReference: '', address: '' };

export function OrderPage() {
  const navigate = useNavigate();
  const { lines, updateQuantity } = useCart();
  const { items, loading, error, reload } = useMenu();
  const [details, setDetails] = useState<CustomerDetails>(initialDetails);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const unavailableItemIds = unavailableCartItemIds(lines, items);
  const subtotal = currentMenuSubtotal(lines, items);
  const total = calculateTotal(subtotal, details.orderType);
  const orderServiceAvailable = import.meta.env.DEV || isBackendConfigured;
  const paymentOptions = useMemo(() => eligiblePayments(details.orderType), [details.orderType]);
  const set = <K extends keyof CustomerDetails>(key: K, value: CustomerDetails[K]) => setDetails((current) => ({ ...current, [key]: value }));

  const onOrderTypeChange = (next: OrderType) => {
    setDetails((current) => ({ ...current, orderType: next, paymentMethod: next === 'eat-in' ? current.paymentMethod : 'momo' }));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validation = validateOrder(details, subtotal);
    if (unavailableItemIds.length > 0) { setFormError('Remove unavailable items from your basket before preparing the order.'); return; }
    if (validation) { setFormError(validation); return; }
    setSubmitting(true);
    setFormError(null);
    try {
      const order = createPreparedOrder(lines, items, details);
      await api.savePreparedOrder(order);
      navigate('/order-ready');
    } catch (reason) {
      setFormError(reason instanceof Error ? reason.message : 'Unable to prepare the order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return <div className="page-stack">
    <div className="page-intro"><p className="eyebrow eyebrow-dark"><span /> Made fresh in Lusaka</p><Title1>Your order</Title1><Body1>Take a moment to check everything looks right. We’ll help get it to you just the way you like.</Body1></div>
    <div className="order-layout">
      <section className="section-stack" aria-labelledby="basket-title">
        <div className="section-heading"><div className="section-title"><CartRegular /><div><Title3 id="basket-title">In your basket</Title3> <Badge appearance="tint">{lines.reduce((count, line) => count + line.quantity, 0)} items</Badge></div></div><Button appearance="subtle" onClick={() => navigate('/')}>Add more</Button></div>
        {loading ? <LoadingCards /> : error ? <ErrorState message={error} retry={() => void reload()} /> : lines.length === 0 ? <EmptyState title="Your basket is waiting" body="Browse the menu and add a favourite to get started." action={<Button onClick={() => navigate('/')} appearance="primary">Browse the menu</Button>} /> : <CartSummary lines={lines} menu={items} updateQuantity={updateQuantity} />}
        {!loading && !error && unavailableItemIds.length > 0 && <MessageBar intent="warning"><MessageBarBody>Some items in your saved basket are no longer on the menu. Remove them before continuing. <Button appearance="subtle" onClick={() => unavailableItemIds.forEach((itemId) => updateQuantity(itemId, 0))}>Remove unavailable items</Button></MessageBarBody></MessageBar>}
        <Card className="totals-card"><div><span>Subtotal</span><strong>K{subtotal}</strong></div><div><span>Delivery fee</span><strong>K{details.orderType === 'delivery' ? business.deliveryFee : 0}</strong></div><Divider /><div className="grand-total"><span>Total</span><strong>K{total}</strong></div><p>Maximum order K{business.maximumOrderTotal}</p></Card>
      </section>

      <section className="section-stack" aria-labelledby="details-title">
        <Card className="form-card">
          <div className="section-title"><PersonRegular /><div><Title3 id="details-title">How should we get it to you?</Title3><Body1>Your details help our team prepare your order.</Body1></div></div>
          <form onSubmit={submit} className="order-form">
            <Field label="Your name" required><Input autoComplete="name" value={details.name} onChange={(_, data) => set('name', data.value)} /></Field>
            <Field label="Phone number" required hint="Include your country code; we’ll use this if we need to reach you."><Input type="tel" autoComplete="tel" value={details.phone} onChange={(_, data) => set('phone', data.value)} /></Field>
            <Field label="Order type"><Select value={details.orderType} onChange={(event) => onOrderTypeChange(event.target.value as OrderType)}><option value="eat-in">Eat-in / in-room counter</option><option value="pickup">Takeaway pickup</option><option value="delivery">Delivery</option></Select></Field>
            <Field label="Payment method" hint="MoMo is required for takeaway pickup and delivery. Venue cash is available for eat-in orders only." validationState={details.orderType !== 'eat-in' ? 'warning' : 'none'} validationMessage={details.orderType !== 'eat-in' ? 'Remote orders must be paid directly to the business by MoMo; payment is not verified here.' : undefined}>
              <RadioGroup value={details.paymentMethod} onChange={(_, data) => set('paymentMethod', data.value as PaymentMethod)} layout="horizontal">
                {paymentOptions.map((option) => <Radio key={option} value={option} label={option === 'momo' ? 'Mobile Money (MoMo)' : 'Cash at venue'} />)}
              </RadioGroup>
            </Field>
            {details.paymentMethod === 'momo' && <Field label="MoMo transaction reference (optional)" hint="Enter the reference only after paying. Staff will independently verify it against the business account."><Input autoComplete="off" value={details.paymentReference} onChange={(_, data) => set('paymentReference', data.value.slice(0, 80))} /></Field>}
            {details.orderType === 'delivery' && <Field label="Delivery address in Lusaka" required><Textarea rows={3} autoComplete="street-address" placeholder="Building, street and area in Lusaka" value={details.address} onChange={(_, data) => set('address', data.value)} /></Field>}
            {formError && <MessageBar intent="error"><MessageBarBody>{formError}</MessageBarBody></MessageBar>}
            {orderServiceAvailable ? <MessageBar intent="info"><ShieldCheckmarkRegular /><MessageBarBody><strong>Before we prepare your order</strong><br />Remote MoMo payments are not verified online. Staff will confirm payment before preparing your order. Orders are capped at K500.</MessageBarBody></MessageBar> : <MessageBar intent="warning"><MessageBarBody>Online ordering is not available yet because the shared order service has not been configured. <a href={`https://wa.me/${business.whatsappNumber}`} target="_blank" rel="noreferrer">Contact the restaurant on WhatsApp</a>.</MessageBarBody></MessageBar>}
            <Button appearance="primary" type="submit" icon={<ArrowRightRegular />} disabled={!orderServiceAvailable || loading || submitting || error !== null || lines.length === 0 || unavailableItemIds.length > 0}>{submitting ? 'Preparing your order…' : 'Prepare WhatsApp order'}</Button>
          </form>
        </Card>
      </section>
    </div>
    <p className="fine-print">No payment is taken or verified here. Your prepared order is stored in this browser; on a shared device, clear the order details after use. {paymentOptions.includes('venue-cash') ? 'Venue cash is only available for eat-in orders.' : 'Remote orders use MoMo only.'}</p>
  </div>;
}
