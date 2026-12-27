import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, Field, Input, MessageBar, MessageBarBody, Spinner, Title1, Title3, Body1 } from '@fluentui/react-components';
import { ArrowClockwiseRegular, CheckmarkCircleRegular, SignOutRegular } from '@fluentui/react-icons';
import { api } from '../api';
import { isBackendConfigured } from '../api/supabase';
import type { OrderStatus, StaffOrder, StaffSession } from '../api/types';
import { AdminTools } from './AdminTools';

const statusLabels: Record<OrderStatus, string> = { pending: 'New', confirmed: 'Confirmed', payment_received: 'Payment received', preparing: 'Preparing', ready: 'Ready', completed: 'Completed', cancelled: 'Cancelled' };
const money = (amount: number) => `K${amount.toFixed(2).replace(/\.00$/, '')}`;

export function StaffPage() {
  const [session, setSession] = useState<StaffSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [workingOrder, setWorkingOrder] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setOrders(await api.listOrders()); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to load orders.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    void api.getStaffSession().then((current) => { if (active) setSession(current); }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to check staff access.'); }).finally(() => { if (active) setSessionChecked(true); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!session) return;
    void loadOrders();
    const timer = window.setInterval(() => { void loadOrders(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [session, loadOrders]);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api.signInStaff(email, password);
      setSession(await api.getStaffSession());
      setPassword('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to sign in.'); }
    finally { setLoading(false); }
  };

  const updateOrder = async (order: StaffOrder, action: () => Promise<void>) => {
    setWorkingOrder(order.id);
    setError(null);
    try { await action(); await loadOrders(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to update this order.'); }
    finally { setWorkingOrder(null); }
  };

  if (!isBackendConfigured) return <div className="page-stack"><Card className="form-card"><Title1>Staff dashboard</Title1><MessageBar intent="warning"><MessageBarBody>The shared database is not configured yet. Follow the backend setup instructions, then add the Supabase URL and anon key to the GitHub Actions repository secrets.</MessageBarBody></MessageBar></Card></div>;
  if (!sessionChecked) return <div className="staff-loading"><Spinner label="Checking staff access…" /></div>;
  if (!session) return <div className="staff-login-wrap"><Card className="form-card staff-login"><Title1>Staff sign in</Title1><Body1>Sign in with an account that the restaurant administrator has authorized for staff access.</Body1><form className="order-form" onSubmit={(event) => void signIn(event)}><Field label="Staff email" required><Input type="email" autoComplete="username" value={email} onChange={(_, data) => setEmail(data.value)} required /></Field><Field label="Password" required><Input type="password" autoComplete="current-password" value={password} onChange={(_, data) => setPassword(data.value)} required /></Field>{error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}<Button appearance="primary" type="submit" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</Button></form></Card></div>;

  return <div className="page-stack"><div className="page-intro"><p className="eyebrow eyebrow-dark"><span /> Restaurant operations</p><Title1>Staff orders</Title1><Body1>Signed in as {session.email} ({session.role === 'super_admin' ? 'Super Admin' : 'Admin'}). New orders refresh automatically every 30 seconds.</Body1><div className="staff-toolbar"><Button icon={<ArrowClockwiseRegular />} onClick={() => void loadOrders()} disabled={loading}>Refresh orders</Button><Button appearance="subtle" icon={<SignOutRegular />} onClick={() => { void api.signOutStaff().then(() => { setSession(null); setOrders([]); }); }}>Sign out</Button></div></div>
    {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}
    {loading && orders.length === 0 ? <Spinner label="Loading orders…" /> : orders.length === 0 ? <Card className="empty-card"><CheckmarkCircleRegular className="empty-icon" /><Title3>No orders yet</Title3><Body1>Customer orders submitted from the menu will appear here.</Body1></Card> : <div className="staff-order-list">{orders.map((order) => <StaffOrderCard key={order.id} order={order} busy={workingOrder === order.id} superAdmin={session.role === 'super_admin'} onStatus={(status) => void updateOrder(order, () => api.updateOrderStatus(order.id, status))} onCancel={(target, reason) => void updateOrder(target, () => api.cancelOrder(target.id, reason))} onHardDelete={(target) => { if (window.confirm(`Permanently delete order ${target.orderNumber}?`)) void updateOrder(target, () => api.hardDeleteOrder(target.id)); }} />)}</div>}
    <AdminTools session={session} />
  </div>;
}

function StaffOrderCard({ order, busy, superAdmin, onStatus, onCancel, onHardDelete }: { order: StaffOrder; busy: boolean; superAdmin: boolean; onStatus: (status: Exclude<OrderStatus, 'cancelled'>) => void; onCancel: (order: StaffOrder, reason: string) => void; onHardDelete: (order: StaffOrder) => void }) {
  const time = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(order.createdAt));
  return <Card className="staff-order-card"><div className="staff-order-head"><div><span className="overline">Order</span><Title3>{order.orderNumber}</Title3><Body1>{time}</Body1></div><Badge appearance="filled" color={order.status === 'cancelled' ? 'danger' : order.status === 'completed' ? 'success' : 'informative'}>{statusLabels[order.status]}</Badge></div>
    <div className="staff-order-customer"><strong>{order.customerName}</strong><a href={`tel:${order.customerPhone}`}>{order.customerPhone}</a><span>{order.orderType.replace('-', ' ')}</span>{order.address && <span>{order.address}</span>}</div>
    <ul className="staff-order-lines">{order.items.map((item, index) => <li key={`${item.name}-${index}`}><span>{item.quantity} × {item.name}</span><strong>{money(item.lineTotal)}</strong></li>)}</ul>
    <div className="staff-order-total"><span>Subtotal</span><span>{money(order.subtotal)}</span><span>Delivery</span><span>{money(order.deliveryFee)}</span><strong>Total</strong><strong>{money(order.total)}</strong></div>
    <div className="staff-payment"><div><span className="overline">{order.paymentMethod === 'momo' ? 'Mobile money' : 'Venue cash'}</span><strong>{order.paymentReference ? `Customer reference: ${order.paymentReference}` : 'No customer reference supplied'}</strong><Body1>{order.paymentMethod === 'momo' ? `Check the business MoMo transaction history; confirm K${order.total} and its reference.` : 'Confirm cash is physically received at the venue.'}</Body1><Badge color={order.paymentVerified ? 'success' : 'warning'}>{order.paymentVerified ? 'Payment received' : 'Awaiting payment verification'}</Badge></div></div>
    <div className="staff-order-actions">{order.status === 'pending' && <Button appearance="primary" disabled={busy} onClick={() => onStatus('confirmed')}>Confirm order</Button>}{order.status === 'confirmed' && <Button appearance="primary" disabled={busy} onClick={() => onStatus('payment_received')}>{order.paymentMethod === 'momo' ? 'Mark payment received' : 'Confirm cash received'}</Button>}{order.status === 'payment_received' && <Button appearance="primary" disabled={busy} onClick={() => onStatus('preparing')}>Start preparing</Button>}{order.status === 'preparing' && <Button appearance="primary" disabled={busy} onClick={() => onStatus('ready')}>{order.orderType === 'delivery' ? 'Rider on the way' : 'Mark ready'}</Button>}{order.status === 'ready' && <Button appearance="primary" disabled={busy} onClick={() => onStatus('completed')}>Mark completed</Button>}{!['completed', 'cancelled'].includes(order.status) && <Button appearance="subtle" disabled={busy} onClick={() => { const reason = window.prompt(`Why are you cancelling order ${order.orderNumber}?`); if (reason?.trim()) onCancel(order, reason.trim()); }}>Cancel order</Button>}{busy && <Spinner size="tiny" label="Saving…" />}{superAdmin && <Button appearance="secondary" disabled={busy} onClick={() => onHardDelete(order)}>Delete order</Button>}</div>
  </Card>;
}
