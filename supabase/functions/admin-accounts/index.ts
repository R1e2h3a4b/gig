import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.121.0';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !anonKey || !serviceKey) return json({ error: 'Server configuration missing' }, 500);

  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Authentication required' }, 401);

  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } } });
  const adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return json({ error: 'Invalid session' }, 401);

  const { data: membership, error: membershipError } = await userClient
    .from('staff_users')
    .select('role,blocked,deleted_at')
    .eq('user_id', authData.user.id)
    .maybeSingle();
  if (membershipError || !membership || membership.role !== 'super_admin' || membership.blocked || membership.deleted_at) {
    return json({ error: 'Super Admin access required' }, 403);
  }

  let body: Record<string, unknown>;
  try { body = await request.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); }
  const action = String(body.action ?? '');

  try {
    if (action === 'list') {
      const { data: usersResult, error } = await adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (error) throw error;
      const { data: staff, error: staffError } = await adminClient.from('staff_users').select('user_id,display_name,role,blocked,blocked_at,deleted_at,created_at').is('deleted_at', null).order('created_at', { ascending: true });
      if (staffError) throw staffError;
      const byId = new Map((staff ?? []).map((row) => [row.user_id, row]));
      const accounts = (usersResult?.users ?? []).map((user) => {
        const row = byId.get(user.id);
        return row ? { id: user.id, email: user.email ?? '', displayName: row.display_name, role: row.role, blocked: row.blocked, blockedAt: row.blocked_at, createdAt: row.created_at } : null;
      }).filter(Boolean);
      return json({ accounts });
    }

    if (action === 'create') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const displayName = String(body.displayName ?? '').trim();
      const role = String(body.role ?? 'admin');
      if (!email.includes('@') || password.length < 8 || !displayName || !['admin','super_admin'].includes(role)) {
        return json({ error: 'Provide a valid email, 8+ character password, display name, and role' }, 400);
      }
      const { data, error } = await adminClient.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { display_name: displayName } });
      if (error) throw error;
      if (!data.user) throw new Error('Auth account was not created');
      const membership = await userClient.rpc('create_staff_membership', { target_user_id: data.user.id, display_name: displayName, next_role: role });
      if (membership.error) throw membership.error;
      return json({ account: { id: data.user.id, email, displayName, role, blocked: false } });
    }

    if (action === 'reset_password') {
      const targetUserId = String(body.userId ?? '');
      const password = String(body.password ?? '');
      if (!targetUserId || password.length < 8) return json({ error: 'Provide a user ID and 8+ character password' }, 400);
      const { error } = await adminClient.auth.admin.updateUserById(targetUserId, { password });
      if (error) throw error;
      await userClient.rpc('write_audit', { action_name: 'staff_password_reset', entity_type: 'staff_account', entity_id: targetUserId, metadata: {} });
      return json({ ok: true });
    }

    if (action === 'block' || action === 'unblock') {
      const targetUserId = String(body.userId ?? '');
      if (!targetUserId) return json({ error: 'User ID required' }, 400);
      const blocked = action === 'block';
      const rpc = await userClient.rpc('set_staff_blocked', { target_user_id: targetUserId, blocked });
      if (rpc.error) throw rpc.error;
      const { error: authError } = await adminClient.auth.admin.updateUserById(targetUserId, {
        ban_duration: blocked ? '876000h' : '0s',
      });
      if (authError) throw authError;
      return json({ ok: true });
    }

    if (action === 'change_role') {
      const targetUserId = String(body.userId ?? '');
      const role = String(body.role ?? '');
      if (!targetUserId || !['admin','super_admin'].includes(role)) return json({ error: 'Invalid role change' }, 400);
      const rpc = await userClient.rpc('change_staff_role', { target_user_id: targetUserId, next_role: role });
      if (rpc.error) throw rpc.error;
      return json({ ok: true });
    }

    if (action === 'delete') {
      const targetUserId = String(body.userId ?? '');
      if (!targetUserId) return json({ error: 'User ID required' }, 400);
      if (targetUserId === authData.user.id) return json({ error: 'You cannot delete your own account' }, 400);
      const { data: target } = await adminClient.from('staff_users').select('role,blocked').eq('user_id', targetUserId).maybeSingle();
      if (!target) return json({ error: 'Staff account not found' }, 404);
      if (target.role === 'super_admin') {
        const { count } = await adminClient.from('staff_users').select('user_id',{ count:'exact', head:true }).eq('role','super_admin').eq('blocked',false).is('deleted_at',null);
        if ((count ?? 0) <= 1) return json({ error: 'At least one Super Admin must remain active' }, 400);
      }
      const audit = await userClient.rpc('write_audit', { action_name: 'staff_deleted', entity_type: 'staff_account', entity_id: targetUserId, metadata: { role: target.role } });
      if (audit.error) throw audit.error;
      const { error } = await adminClient.auth.admin.deleteUser(targetUserId);
      if (error) throw error;
      return json({ ok: true });
    }

    return json({ error: 'Unknown action' }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ error: message }, 400);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}
