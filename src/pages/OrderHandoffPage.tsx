import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, MessageBar, MessageBarBody, Skeleton, SkeletonItem, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Title1, Title3, Body1, Divider } from '@fluentui/react-components';
import { ArrowClockwiseRegular, CheckmarkCircleRegular, ChatRegular, WarningRegular } from '@fluentui/react-icons';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { business } from '../config/business';
import { EmptyState, ErrorState } from '../components/DataStates';
import type { PreparedOrder } from '../types/menu';
import type { CustomerOrderStatus } from '../api/types';
import { customerStatusCopy } from '../features/order/customerStatus';

const statusLabels = {
  pending: 'New — awaiting staff',
  confirmed: 'Confirmed by staff',
  payment_received: 'Payment received',
  preparing: 'Being prepared',
  ready: 'Ready for collection/delivery',
  completed: 'Completed',
  cancelled: 'Cancelled',
} as const;

export function OrderHandoffPage() {
  const navigate = useNavigate();
  const [order, setOrder] = useState<PreparedOrder | null>(null);
  const [customerStatus, setCustomerStatus] = useState<CustomerOrderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOrder = async () => {
    setLoading(true);
    setError(null);
    try { setOrder(await api.getPreparedOrder()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to load your prepared order.'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void loadOrder(); }, []);

  useEffect(() => {
    if (!order?.id || !order.accessToken) return;
    let active = true;
    const refreshStatus = async () => {
      try {
        const status = await api.getCustomerOrderStatus(order.id!, order.accessToken!);
        if (active) setCustomerStatus(status);
      } catch {
        // Keep the locally prepared slip visible if status polling is temporarily unavailable.
      }
    };
    void refreshStatus();
    const timer = window.setInterval(() => void refreshStatus(), 10_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [order?.id, order?.accessToken]);

  const message = useMemo(() => {
    if (!order) return '';
    const lines = order.lines.map(({ item, quantity, lineTotal }) => `• ${item.name} × ${quantity} — K${lineTotal}`);
    return [
      `Order request for ${business.name}`,
      `Order number: ${order.code}`,
      `Customer: ${order.customer.name}`,
      `Phone: ${order.customer.phone}`,
      `Order type: ${order.customer.orderType}`,
      ...(order.customer.orderType === 'delivery' ? [`Delivery address: ${order.customer.address}`] : []),
      `Payment: ${order.customer.paymentMethod === 'momo' ? 'MoMo — pay the business directly' : 'Cash at venue'}`,
      ...(order.customer.paymentReference.trim() ? [`Customer-provided MoMo reference (not yet verified): ${order.customer.paymentReference.trim()}`] : []),
      ...lines,
      `Items total: K${order.subtotal}`,
      `Delivery fee: K${order.deliveryFee}`,
      `Total: K${order.total}`,
      'Payment has not been verified online. Please confirm with the business.',
    ].join('\n');
  }, [order]);
  const whatsappUrl = order ? `https://wa.me/${business.whatsappNumber}?text=${encodeURIComponent(message)}` : '#';
  const liveStatusCopy = order && customerStatus ? customerStatusCopy(customerStatus.status, customerStatus.orderNumber, order.total, order.customer.orderType, order.customer.paymentMethod) : null;

  if (loading) return <div className="page-stack"><Skeleton><SkeletonItem size={32} /><SkeletonItem className="handoff-skeleton" /><SkeletonItem size={24} /></Skeleton></div>;
  if (error) return <div className="page-stack"><ErrorState message={error} retry={() => void loadOrder()} /></div>;
  if (!order) return <div className="page-stack"><EmptyState title="No order slip yet" body="Build your order first, then come back here to share the prepared details with the restaurant." action={<Button onClick={() => navigate('/')} appearance="primary">Browse the menu</Button>} /></div>;

  return <div className="page-stack">
    <Card className="hero-card handoff-hero"><svg className="hero-mesh" aria-hidden="true" viewBox="0 0 800 400" preserveAspectRatio="none"><defs><radialGradient id="handoff-glow"><stop offset="0" stopColor="var(--brand-accent)" stopOpacity=".5" /><stop offset="1" stopColor="var(--brand-accent)" stopOpacity="0" /></radialGradient></defs><rect width="800" height="400" fill="url(#handoff-glow)" /></svg><div className="hero-content"><p className="eyebrow"><span /> A little taste of Lusaka</p><Title1>Your order is ready to share</Title1><Body1>Review the details below, then send your order to {business.name} on WhatsApp. The restaurant will confirm it with you.</Body1></div></Card>

    <Card className="slip-card">
      <div className="section-heading"><div className="section-title"><ChatRegular /><Title3>Order slip</Title3></div><Badge appearance="tint">{order.customer.orderType}</Badge></div>
      <div className="order-identity-grid"><div><span className="overline">Order number</span><strong className="demo-code">{order.code}</strong></div><div><span className="overline">Customer</span><strong>{order.customer.name}</strong><span>{order.customer.phone}</span></div></div>
      <div className="table-scroll"><Table aria-label="Prepared order items"><TableHeader><TableRow><TableHeaderCell>Item</TableHeaderCell><TableHeaderCell>Qty</TableHeaderCell><TableHeaderCell>Amount</TableHeaderCell></TableRow></TableHeader><TableBody>{order.lines.map(({ item, quantity, lineTotal }) => <TableRow key={item.id}><TableCell>{item.name}</TableCell><TableCell>{quantity}</TableCell><TableCell>K{lineTotal}</TableCell></TableRow>)}</TableBody></Table></div>
      <div className="slip-totals"><div><span>Items total</span><strong>K{order.subtotal}</strong></div><div><span>Delivery fee</span><strong>K{order.deliveryFee}</strong></div><Divider /><div className="grand-total"><span>Total</span><strong>K{order.total}</strong></div></div>
      <div className="order-identity-grid payment-status"><div><span className="overline">Payment method</span><strong>{order.customer.paymentMethod === 'momo' ? 'MoMo · pay the business' : 'Cash at venue'}</strong></div><div><span className="overline">Payment status</span><Badge color={customerStatus?.paymentVerified ? 'success' : 'warning'} icon={customerStatus?.paymentVerified ? <CheckmarkCircleRegular /> : <WarningRegular />}>{customerStatus?.paymentVerified ? 'Verified by staff' : 'Awaiting staff verification'}</Badge></div></div>
      {order.id && <div className="customer-order-status"><div><span className="overline">Live order status</span><Badge appearance="filled" color={customerStatus?.status === 'cancelled' ? 'danger' : customerStatus?.status === 'completed' || customerStatus?.status === 'payment_received' ? 'success' : 'informative'}>{customerStatus ? statusLabels[customerStatus.status] : 'Connecting to restaurant…'}</Badge></div>{liveStatusCopy && <div><strong>{liveStatusCopy.title}</strong><p>{liveStatusCopy.message}</p></div>}</div>}
    </Card>

    <MessageBar intent="warning"><WarningRegular /><MessageBarBody><strong>Payment is verified by restaurant staff.</strong> A customer-provided MoMo reference is not proof of payment. Staff checks the business transaction history before preparing the order.</MessageBarBody></MessageBar>
    <Card className="payment-note"><div className="section-title"><CheckmarkCircleRegular /><Title3>Payment reminder</Title3></div><Body1>{order.customer.paymentMethod === 'momo' ? `Pay K${order.total} to the business using MoMo, then share your payment reference. Staff must verify remote payments before preparing your order.` : `Please pay K${order.total} at the venue. Staff will confirm your order in person.`}</Body1><Body1>Business WhatsApp: {business.whatsappDisplayNumber}.</Body1></Card>

    <div className="handoff-actions"><Button as="a" href={whatsappUrl} target="_blank" rel="noreferrer" appearance="primary" icon={<ChatRegular />}>Open WhatsApp to send order</Button><Button appearance="secondary" icon={<ArrowClockwiseRegular />} onClick={() => window.open(whatsappUrl, '_blank', 'noopener,noreferrer')}>Retry WhatsApp</Button><Button appearance="subtle" onClick={() => { void api.clearPreparedOrder().then(() => navigate('/')); }}>Clear order details</Button></div>
    <p className="fine-print">If WhatsApp does not open, contact {business.name} directly and share the order details above. Sending this message does not guarantee acceptance.</p>
  </div>;
}
