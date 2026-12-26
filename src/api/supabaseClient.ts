import type { PreparedOrder } from '../types/menu';
import type { ApiClient, OrderStatus, StaffOrder } from './types';
import { menuItems } from '../data/menu';
import { supabase } from './supabase';

function client() {
  if (!supabase) throw new Error('The shared order service is not configured yet. Ask the restaurant administrator to complete the backend setup.');
  return supabase;
}

export const supabaseClient: ApiClient = {
  listMenuItems: async () => {
    const result = await client().from('menu_items').select('id,name,category,price,description,note,availability,image').eq('is_active', true).order('sort_order');
    if (result.error) throw new Error(result.error.message);
    return (result.data ?? []) as typeof menuItems;
  },
  getPreparedOrder: async () => {
    const raw = localStorage.getItem('smart-menu-prepared-order');
    return raw ? JSON.parse(raw) as PreparedOrder : null;
  },
  savePreparedOrder: async (order) => {
    const payload = {
      customer_name: order.customer.name.trim(),
      customer_phone: order.customer.phone.trim(),
      order_type: order.customer.orderType,
      payment_method: order.customer.paymentMethod,
      payment_reference: order.customer.paymentReference.trim() || null,
      delivery_address: order.customer.orderType === 'delivery' ? order.customer.address.trim() : null,
      lines: order.lines.map(({ item, quantity }) => ({ item_id: item.id, quantity })),
    };
    const result = await client().rpc('create_customer_order', { order_payload: payload });
    if (result.error) throw new Error(result.error.message);
    const saved = result.data?.[0];
    if (!saved) throw new Error('The shared order service did not return an order number. Please try again.');
    const prepared = { ...order, id: saved.id, accessToken: saved.access_token, code: saved.order_number };
    localStorage.setItem('smart-menu-prepared-order', JSON.stringify(prepared));
    return prepared;
  },
  clearPreparedOrder: async () => {
    localStorage.removeItem('smart-menu-prepared-order');
  },
  listOrders: async (): Promise<StaffOrder[]> => {
    const result = await client().from('orders').select('id,order_number,customer_name,customer_phone,order_type,payment_method,payment_reference,payment_verified,delivery_address,subtotal,delivery_fee,total,status,created_at,order_lines(item_name,quantity,unit_price,line_total)').order('created_at', { ascending: false }).limit(200);
    if (result.error) throw new Error(result.error.message);
    return (result.data ?? []).map((row) => ({
      id: row.id,
      orderNumber: row.order_number,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      orderType: row.order_type,
      paymentMethod: row.payment_method,
      paymentReference: row.payment_reference,
      paymentVerified: row.payment_verified,
      address: row.delivery_address,
      items: row.order_lines.map((line) => ({ name: line.item_name, quantity: line.quantity, unitPrice: line.unit_price, lineTotal: line.line_total })),
      subtotal: row.subtotal,
      deliveryFee: row.delivery_fee,
      total: row.total,
      status: row.status,
      createdAt: row.created_at,
    }));
  },
  updateOrderStatus: async (orderId: string, status: OrderStatus) => {
    const result = await client().rpc('update_order_status', { target_order_id: orderId, next_status: status });
    if (result.error) throw new Error(result.error.message);
  },
  verifyOrderPayment: async (orderId: string, verified: boolean) => {
    const result = await client().rpc('set_order_payment_verification', { target_order_id: orderId, is_verified: verified });
    if (result.error) throw new Error(result.error.message);
  },
  signInStaff: async (email, password) => {
    const result = await client().auth.signInWithPassword({ email: email.trim(), password });
    if (result.error) throw new Error(result.error.message);
    const role = await client().from('staff_users').select('user_id').eq('user_id', result.data.user.id).maybeSingle();
    if (role.error || !role.data) {
      await client().auth.signOut();
      throw new Error('This account is not authorized for the staff dashboard. Ask an administrator to grant staff access.');
    }
  },
  signOutStaff: async () => {
    const result = await client().auth.signOut();
    if (result.error) throw new Error(result.error.message);
  },
  getStaffSession: async () => {
    if (!supabase) return null;
    const result = await supabase.auth.getSession();
    if (result.error || !result.data.session) return null;
    const role = await supabase.from('staff_users').select('user_id').eq('user_id', result.data.session.user.id).maybeSingle();
    if (role.error || !role.data) return null;
    return { email: result.data.session.user.email ?? '' };
  },
  getCustomerOrderStatus: async (orderId, accessToken) => {
    const result = await client().rpc('get_customer_order_status', {
      target_order_id: orderId,
      target_access_token: accessToken,
    });
    if (result.error) throw new Error(result.error.message);
    const row = result.data?.[0];
    return row ? { status: row.status, paymentVerified: row.payment_verified, orderNumber: row.order_number } : null;
  },
};
