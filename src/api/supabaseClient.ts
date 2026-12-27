import type { PreparedOrder } from '../types/menu';
import type { ApiClient, OrderStatus, StaffOrder } from './types';
import type { AdminMenuItem, AdminReport, AuditEntry, MenuCategory, RestaurantProfile, StaffAccount } from './types';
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
  updateOrderStatus: async (orderId: string, status: Exclude<OrderStatus, 'cancelled'>) => {
    const result = await client().rpc('update_order_status', { target_order_id: orderId, next_status: status });
    if (result.error) throw new Error(result.error.message);
  },
  cancelOrder: async (orderId, reason) => {
    const result = await client().rpc('cancel_order', { target_order_id: orderId, reason });
    if (result.error) throw new Error(result.error.message);
  },
  verifyOrderPayment: async (orderId: string, verified: boolean) => {
    const result = await client().rpc('set_order_payment_verification', { target_order_id: orderId, is_verified: verified });
    if (result.error) throw new Error(result.error.message);
  },
  signInStaff: async (email, password) => {
    const result = await client().auth.signInWithPassword({ email: email.trim(), password });
    if (result.error) throw new Error(result.error.message);
    const role = await client().from('staff_users').select('user_id, role, blocked, deleted_at').eq('user_id', result.data.user.id).maybeSingle();
    if (role.error || !role.data || role.data.blocked || role.data.deleted_at) {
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
    const role = await supabase.from('staff_users').select('user_id, role, blocked, deleted_at').eq('user_id', result.data.session.user.id).maybeSingle();
    if (role.error || !role.data || role.data.blocked || role.data.deleted_at) return null;
    return { userId: result.data.session.user.id, email: result.data.session.user.email ?? '', role: (role.data.role as 'admin' | 'super_admin') ?? 'admin' };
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
  listAdminMenuItems: async (): Promise<AdminMenuItem[]> => {
    const result = await client().from('menu_items').select('id,name,category,price,description,note,availability,image,is_active,sort_order').order('sort_order');
    if (result.error) throw new Error(result.error.message);
    return (result.data ?? []).map((row) => ({ id: row.id, name: row.name, category: row.category, price: row.price, description: row.description, note: row.note, availability: row.availability, image: row.image, isActive: row.is_active, sortOrder: row.sort_order })) as AdminMenuItem[];
  },
  upsertMenuItem: async (item) => {
    const result = await client().rpc('upsert_menu_item', { payload: { id: item.id, name: item.name, category: item.category, price: item.price, description: item.description, note: item.note, availability: item.availability, image: item.image, is_active: item.isActive, sort_order: item.sortOrder } });
    if (result.error) throw new Error(result.error.message);
    return String(result.data);
  },
  deleteMenuItem: async (itemId) => { const result = await client().rpc('delete_menu_item', { target_id: itemId }); if (result.error) throw new Error(result.error.message); },
  setMenuItemAvailability: async (itemId, available) => { const result = await client().rpc('set_menu_item_availability', { target_id: itemId, available }); if (result.error) throw new Error(result.error.message); },
  listCategories: async (): Promise<MenuCategory[]> => {
    const result = await client().from('menu_categories').select('id,name,sort_order,is_active').order('sort_order');
    if (result.error) throw new Error(result.error.message);
    return (result.data ?? []).map((row) => ({ id: row.id, name: row.name, sortOrder: row.sort_order, isActive: row.is_active }));
  },
  upsertCategory: async (category) => { const result = await client().rpc('upsert_menu_category', { payload: { id: category.id, name: category.name, sort_order: category.sortOrder, is_active: category.isActive } }); if (result.error) throw new Error(result.error.message); return String(result.data); },
  deleteCategory: async (categoryId) => { const result = await client().rpc('delete_menu_category', { target_id: categoryId }); if (result.error) throw new Error(result.error.message); },
  getRestaurantProfile: async (): Promise<RestaurantProfile> => {
    const result = await client().from('restaurant_profile').select('name,momo_number,opening_hours,paid_until,is_active').eq('id', true).maybeSingle();
    if (result.error) throw new Error(result.error.message);
    return { name: result.data?.name ?? 'Restaurant', momoNumber: result.data?.momo_number ?? '', openingHours: result.data?.opening_hours ?? '', paidUntil: result.data?.paid_until ?? null, isActive: result.data?.is_active ?? true };
  },
  updateRestaurantProfile: async (profile) => { const result = await client().rpc('update_restaurant_profile', { payload: { name: profile.name, momo_number: profile.momoNumber, opening_hours: profile.openingHours, paid_until: profile.paidUntil, is_active: profile.isActive } }); if (result.error) throw new Error(result.error.message); },
  getReports: async (range): Promise<AdminReport> => { const result = await client().rpc('get_admin_reports', { range_name: range }); if (result.error) throw new Error(result.error.message); return result.data as AdminReport; },
  listAuditLog: async (limit = 200): Promise<AuditEntry[]> => {
    const result = await client().rpc('list_audit_log', { limit_count: limit });
    if (result.error) throw new Error(result.error.message);
    const rows = (result.data ?? []) as Array<{ id: number; actor_user_id: string | null; action: string; entity_type: string; entity_id: string | null; metadata: Record<string, unknown>; created_at: string }>;

    return rows.map((row) => ({ id: row.id, actorUserId: row.actor_user_id, action: row.action, entityType: row.entity_type, entityId: row.entity_id, metadata: row.metadata ?? {}, createdAt: row.created_at }));
  },
  exportAuditLog: async (): Promise<AuditEntry[]> => {
    const result = await client().rpc('export_audit_log');
    if (result.error) throw new Error(result.error.message);
    const rows = (result.data ?? []) as Array<{ id: number; actor_user_id: string | null; action: string; entity_type: string; entity_id: string | null; metadata: Record<string, unknown>; created_at: string }>;
    return rows.map((row) => ({ id: row.id, actorUserId: row.actor_user_id, action: row.action, entityType: row.entity_type, entityId: row.entity_id, metadata: row.metadata ?? {}, createdAt: row.created_at }));
  },
  exportAllData: async () => { const result = await client().rpc('export_all_data'); if (result.error) throw new Error(result.error.message); return result.data as Record<string, unknown>; },
  hardDeleteOrder: async (orderId) => { const result = await client().rpc('hard_delete_order', { target_order_id: orderId }); if (result.error) throw new Error(result.error.message); },
  deleteCompletedOrdersBefore: async (cutoff) => { const result = await client().rpc('delete_completed_orders_before', { cutoff }); if (result.error) throw new Error(result.error.message); return Number(result.data ?? 0); },
  listStaffAccounts: async (): Promise<StaffAccount[]> => {
    const result = await client().functions.invoke('admin-accounts', { body: { action: 'list' } });
    if (result.error) throw new Error(result.error.message);
    return ((result.data as { accounts?: StaffAccount[] } | null)?.accounts ?? []);
  },
  manageStaffAccount: async (action, payload) => {
    const result = await client().functions.invoke('admin-accounts', { body: { action, ...payload } });
    if (result.error) throw new Error(result.error.message);
    return (result.data ?? {}) as Record<string, unknown>;
  },
};
