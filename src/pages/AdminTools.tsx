import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Field, Input, MessageBar, MessageBarBody, Spinner, Tab, TabList, Textarea, Title3 } from '@fluentui/react-components';
import { api } from '../api';
import type { AdminMenuItem, AdminReport, AuditEntry, MenuCategory, RestaurantProfile, StaffAccount, StaffSession } from '../api/types';
import { canCreateProduct, canExportAllData, canExportAudit, canManageAccounts, canManageCategories, canManageProductAvailability, canManageSettings, canMutateProductPrice, canRetainData, canViewAudit, type StaffRole } from '../features/staff/permissions';

const money = (amount: number) => `K${amount.toFixed(2).replace(/\.00$/, '')}`;

function downloadCsv(filename: string, rows: Record<string, unknown>[]) {
  const keys = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const escape = (value: unknown) => {
    const text = String(value ?? '');
    const safeText = /^[\t\r ]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safeText.replace(/"/g, '""')}"`;
  };
  const csv = [keys.map(escape).join(','), ...rows.map((row) => keys.map((key) => escape(row[key])).join(','))].join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url);
}

function downloadAllDataCsv(filename: string, data: Record<string, unknown>) {
  const rows: Record<string, unknown>[] = [];
  for (const [collection, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      for (const record of value) {
        rows.push(typeof record === 'object' && record !== null
          ? { collection, ...(record as Record<string, unknown>) }
          : { collection, value: record });
      }
    } else if (value !== null && typeof value === 'object') {
      rows.push({ collection, ...(value as Record<string, unknown>) });
    } else if (value !== undefined) {
      rows.push({ collection, value });
    }
  }
  downloadCsv(filename, rows);
}

export function AdminTools({ session }: { session: StaffSession }) {
  const superAdmin = session.role === 'super_admin';
  const [tab, setTab] = useState('products');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [items, setItems] = useState<AdminMenuItem[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [profile, setProfile] = useState<RestaurantProfile>({ name: '', momoNumber: '', openingHours: '', paidUntil: null, isActive: true });
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [accounts, setAccounts] = useState<StaffAccount[]>([]);
  const [reportToday, setReportToday] = useState<AdminReport | null>(null);
  const [reportHistory, setReportHistory] = useState<AdminReport | null>(null);
  const [cutoff, setCutoff] = useState(() => new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10));

  useEffect(() => {
    void api.listAdminMenuItems().then(setItems).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load products'));
    void api.listCategories().then(setCategories).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load categories'));
    void api.getReports('today').then((value) => setReportToday(value)).catch(() => undefined);
    void api.getReports('history').then((value) => setReportHistory(value)).catch(() => undefined);
    void api.listAuditLog(200).then(setAudit).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!superAdmin) return;
    if (tab === 'categories') void api.listCategories().then(setCategories).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load categories'));
    if (tab === 'settings') void api.getRestaurantProfile().then(setProfile).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load profile'));
    if (tab === 'accounts') void api.listStaffAccounts().then(setAccounts).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to load accounts'));
  }, [superAdmin, tab]);

  const run = async (operation: () => Promise<unknown>, success?: () => void) => {
    setBusy(true); setError(null);
    try { await operation(); success?.(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The operation could not be completed.'); }
    finally { setBusy(false); }
  };

  const refreshProducts = () => void api.listAdminMenuItems().then(setItems).catch((reason) => setError(reason instanceof Error ? reason.message : 'Unable to refresh products'));
  const exportJson = async (name: string, data: Record<string, unknown>) => downloadAllDataCsv(name, data);

  return <Card className="admin-tools"><div className="admin-tools-head"><div><p className="overline">Administration</p><Title3>{superAdmin ? 'Super Admin controls' : 'Admin controls'}</Title3></div><TabList selectedValue={tab} onTabSelect={(_, data) => setTab(String(data.value))}>
    <Tab value="products">Products</Tab><Tab value="reports">Reports</Tab>{canViewAudit(session.role) && <Tab value="audit">Audit</Tab>}
    {superAdmin && <><Tab value="categories">Categories</Tab><Tab value="settings">Shop</Tab><Tab value="accounts">Accounts</Tab><Tab value="data">Data</Tab></>}
  </TabList></div>
  {error && <MessageBar intent="error"><MessageBarBody>{error}</MessageBarBody></MessageBar>}

  {tab === 'products' && <ProductsPanel items={items} role={session.role} busy={busy} refresh={refreshProducts} run={run} categories={categories} />}
  {tab === 'reports' && <Card className="admin-subcard"><Title3>Reports</Title3><div className="report-grid"><ReportCard title="Today" report={reportToday} /><ReportCard title="History" report={reportHistory} /></div>{canExportAllData(session.role) && <Button appearance="primary" disabled={busy} onClick={() => void run(async () => { const data = await api.exportAllData(); exportJson('restaurant-all-data.csv', data); })}>Export all data CSV</Button>}</Card>}
  {tab === 'audit' && <Card className="admin-subcard"><Title3>Audit log</Title3><div className="audit-toolbar"><Button disabled={busy} onClick={() => void run(async () => { if (canExportAudit(session.role)) { const entries = await api.exportAuditLog(); setAudit(entries); downloadCsv('audit-log.csv', entries.map((entry) => ({ id: entry.id, actorUserId: entry.actorUserId, action: entry.action, entityType: entry.entityType, entityId: entry.entityId, metadata: JSON.stringify(entry.metadata), createdAt: entry.createdAt }))); } else setAudit(await api.listAuditLog(1000)); })}>{canExportAudit(session.role) ? 'Refresh and export all' : 'Refresh'}</Button></div><div className="table-scroll"><table className="admin-table"><thead><tr><th>Time</th><th>Action</th><th>Entity</th><th>Metadata</th></tr></thead><tbody>{audit.map((entry) => <tr key={entry.id}><td data-label="Time">{new Date(entry.createdAt).toLocaleString()}</td><td data-label="Action">{entry.action}</td><td data-label="Entity">{entry.entityType} {entry.entityId ?? ''}</td><td data-label="Metadata">{JSON.stringify(entry.metadata)}</td></tr>)}</tbody></table></div></Card>}
  {canManageCategories(session.role) && tab === 'categories' && <CategoriesPanel categories={categories} busy={busy} run={run} refresh={() => void api.listCategories().then(setCategories)} />}
  {canManageSettings(session.role) && tab === 'settings' && <SettingsPanel profile={profile} busy={busy} run={run} onChange={setProfile} />}
  {canManageAccounts(session.role) && tab === 'accounts' && <AccountsPanel accounts={accounts} currentUserId={session.userId} busy={busy} run={run} refresh={() => void api.listStaffAccounts().then(setAccounts)} />}
  {canRetainData(session.role) && tab === 'data' && <Card className="admin-subcard"><Title3>Data retention</Title3><Field label="Delete completed orders created before"><Input type="date" value={cutoff} onChange={(_, data) => setCutoff(data.value)} /></Field><Button appearance="secondary" disabled={busy} onClick={() => void run(async () => { const count = await api.deleteCompletedOrdersBefore(`${cutoff}T00:00:00.000Z`); setError(`${count} completed orders deleted.`); })}>Delete old completed orders</Button></Card>}
  </Card>;
}

function ReportCard({ title, report }: { title: string; report: AdminReport | null }) {
  return <Card className="report-card"><Title3>{title}</Title3>{report ? <div><strong>{String(report.orders ?? 0)}</strong><span> orders</span><p>Completed revenue: {money(Number(report.revenue ?? 0))}</p><p>By status: {Object.entries(report.byStatus ?? {}).map(([status, count]) => `${status.replaceAll('_', ' ')} ${count}`).join(' · ') || `Pending ${report.pending ?? '—'} · Completed ${report.completed ?? '—'} · Cancelled ${report.cancelled ?? '—'}`}</p></div> : <Spinner size="tiny" />}</Card>;
}

function ProductsPanel({ items, role, busy, refresh, run, categories }: { items: AdminMenuItem[]; role: StaffRole; busy: boolean; refresh: () => void; run: (operation: () => Promise<unknown>, success?: () => void) => Promise<void>; categories: MenuCategory[] }) {
  const superAdmin = role === 'super_admin';
  const [editing, setEditing] = useState<AdminMenuItem | null>(null);
  const blank: AdminMenuItem = { id: '', name: '', category: 'Mains', price: 0, description: '', note: '', availability: 'Available', image: '', isActive: true, sortOrder: 0 };
  const save = (event: FormEvent) => { event.preventDefault(); if (!editing) return; void run(() => api.upsertMenuItem(editing), () => { setEditing(null); refresh(); }); };
  return <Card className="admin-subcard"><div className="admin-section-head"><Title3>Products</Title3>{canCreateProduct(role) && <Button appearance="primary" onClick={() => setEditing({ ...blank, isActive: !superAdmin })}>Add product</Button>}</div>
    {editing && <form className="admin-form" onSubmit={save}><Field label="Name"><Input value={editing.name} onChange={(_,d) => setEditing({ ...editing, name:d.value })} required /></Field><Field label="Category"><select value={editing.category} onChange={(event) => setEditing({ ...editing, category:event.target.value as AdminMenuItem['category'] })} required>{categories.filter((category) => category.isActive).map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}</select></Field><Field label={superAdmin && !editing.id ? 'Price (set by Admin after creation)' : 'Price (ZMW)'}><Input type="number" min="0" disabled={!canMutateProductPrice(role)} value={String(editing.price)} onChange={(_,d) => setEditing({ ...editing, price:Number(d.value) })} required /></Field><Field label="Description"><Textarea value={editing.description} onChange={(_,d) => setEditing({ ...editing, description:d.value })} /></Field><Field label="Image URL"><Input value={editing.image} onChange={(_,d) => setEditing({ ...editing, image:d.value })} /></Field><div className="admin-actions"><Button type="submit" appearance="primary" disabled={busy}>Save</Button><Button type="button" appearance="subtle" onClick={() => setEditing(null)}>Cancel</Button></div></form>}
    <div className="table-scroll"><table className="admin-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Available</th><th>Actions</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td data-label="Product">{item.name}</td><td data-label="Category">{item.category}</td><td data-label="Price">{money(item.price)}</td><td data-label="Available">{item.isActive ? 'Yes' : 'No'}</td><td data-label="Actions"><Button size="small" onClick={() => setEditing({ ...item })}>Edit</Button>{canManageProductAvailability(role) && <Button size="small" onClick={() => void run(() => api.setMenuItemAvailability(item.id,!item.isActive), refresh)}>{item.isActive ? 'Hide' : 'Show'}</Button>}{canCreateProduct(role) && <Button size="small" appearance="subtle" onClick={() => void run(() => api.deleteMenuItem(item.id), refresh)}>Delete</Button>}</td></tr>)}</tbody></table></div>
  </Card>;
}

function CategoriesPanel({ categories, busy, run, refresh }: { categories: MenuCategory[]; busy: boolean; run: (operation: () => Promise<unknown>, success?: () => void) => Promise<void>; refresh: () => void }) {
  const [draft, setDraft] = useState<MenuCategory>({ id: '', name: '', sortOrder: 0, isActive: true });
  const save = (event: FormEvent) => { event.preventDefault(); void run(() => api.upsertCategory(draft), () => { setDraft({ id: '', name: '', sortOrder: 0, isActive: true }); refresh(); }); };
  return <Card className="admin-subcard"><Title3>Categories</Title3><form className="admin-form" onSubmit={save}><Field label="Category name"><Input value={draft.name} onChange={(_,d) => setDraft({ ...draft, name:d.value })} required /></Field><Field label="Sort order"><Input type="number" value={String(draft.sortOrder)} onChange={(_,d) => setDraft({ ...draft, sortOrder:Number(d.value) })} /></Field><Field label="Status"><select value={draft.isActive ? 'active' : 'inactive'} onChange={(event) => setDraft({ ...draft, isActive:event.target.value==='active' })}><option value="active">Active</option><option value="inactive">Inactive</option></select></Field><Button type="submit" appearance="primary" disabled={busy}>Save category</Button></form><ul className="simple-list">{categories.map((category) => <li key={category.id}><Button appearance="subtle" onClick={() => setDraft(category)}>{category.name} · {category.isActive ? 'Active' : 'Inactive'}</Button><Button size="small" appearance="subtle" disabled={busy} onClick={() => { if(window.confirm(`Delete category ${category.name}?`)) void run(() => api.deleteCategory(category.id), refresh); }}>Delete</Button></li>)}</ul></Card>;
}

function SettingsPanel({ profile, busy, run, onChange }: { profile: RestaurantProfile; busy: boolean; run: (operation: () => Promise<unknown>, success?: () => void) => Promise<void>; onChange: (profile: RestaurantProfile) => void }) {
  const save = (event: FormEvent) => { event.preventDefault(); void run(() => api.updateRestaurantProfile(profile)); };
  return <Card className="admin-subcard"><Title3>Restaurant shop settings</Title3><form className="admin-form" onSubmit={save}><Field label="Restaurant name"><Input value={profile.name} onChange={(_,d) => onChange({ ...profile, name:d.value })} /></Field><Field label="MoMo number"><Input value={profile.momoNumber} onChange={(_,d) => onChange({ ...profile, momoNumber:d.value })} /></Field><Field label="Opening hours"><Textarea value={profile.openingHours} onChange={(_,d) => onChange({ ...profile, openingHours:d.value })} /></Field><Field label="Paid until"><Input type="datetime-local" value={profile.paidUntil ? profile.paidUntil.slice(0,16) : ''} onChange={(_,d) => onChange({ ...profile, paidUntil:d.value ? new Date(d.value).toISOString() : null })} /></Field><Field label="Shop status"><select value={profile.isActive ? 'active' : 'suspended'} onChange={(event) => onChange({ ...profile, isActive:event.target.value==='active' })}><option value="active">Active</option><option value="suspended">Suspended</option></select></Field><Button type="submit" appearance="primary" disabled={busy}>Save settings</Button></form></Card>;
}

function AccountsPanel({ accounts, currentUserId, busy, run, refresh }: { accounts: StaffAccount[]; currentUserId: string; busy: boolean; run: (operation: () => Promise<unknown>, success?: () => void) => Promise<void>; refresh: () => void }) {
  const [draft, setDraft] = useState({ email: '', displayName: '', password: '', role: 'admin' as 'admin' | 'super_admin' });
  const create = (event: FormEvent) => { event.preventDefault(); void run(() => api.manageStaffAccount('create',{ email:draft.email,displayName:draft.displayName,password:draft.password,role:draft.role }), () => { setDraft({ email:'',displayName:'',password:'',role:'admin' }); refresh(); }); };
  return <Card className="admin-subcard"><Title3>Staff accounts</Title3><form className="admin-form" onSubmit={create}><Field label="Email"><Input type="email" value={draft.email} onChange={(_,d) => setDraft({ ...draft,email:d.value })} required /></Field><Field label="Display name"><Input value={draft.displayName} onChange={(_,d) => setDraft({ ...draft,displayName:d.value })} required /></Field><Field label="Initial password"><Input type="password" value={draft.password} onChange={(_,d) => setDraft({ ...draft,password:d.value })} required /></Field><Field label="Role"><select value={draft.role} onChange={(event) => setDraft({ ...draft,role:event.target.value as 'admin' | 'super_admin' })}><option value="admin">Admin</option><option value="super_admin">Super Admin</option></select></Field><Button type="submit" appearance="primary" disabled={busy}>Create account</Button></form>
    <div className="table-scroll"><table className="admin-table"><thead><tr><th>Email</th><th>Name</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead><tbody>{accounts.map((account) => { const isCurrent = account.id === currentUserId; return <tr key={account.id}><td data-label="Email">{account.email}</td><td data-label="Name">{account.displayName}</td><td data-label="Role">{account.role}</td><td data-label="Status">{account.blocked ? 'Blocked' : 'Active'}</td><td data-label="Actions"><Button size="small" disabled={busy || isCurrent} onClick={() => void run(() => api.manageStaffAccount('change_role',{userId:account.id,role:account.role==='admin'?'super_admin':'admin'}),refresh)}>{account.role==='admin'?'Promote':'Demote'}</Button><Button size="small" disabled={busy || isCurrent} onClick={() => void run(() => api.manageStaffAccount(account.blocked?'unblock':'block',{userId:account.id}),refresh)}>{account.blocked?'Unblock':'Block'}</Button><Button size="small" appearance="subtle" disabled={busy} onClick={() => { const password=window.prompt('Enter a new password (8+ characters)'); if(password) void run(() => api.manageStaffAccount('reset_password',{userId:account.id,password}),refresh); }}>Reset password</Button><Button size="small" appearance="subtle" disabled={busy || isCurrent} onClick={() => { if(window.confirm(`Delete ${account.email}?`)) void run(() => api.manageStaffAccount('delete',{userId:account.id}),refresh); }}>Delete</Button></td></tr>; })}</tbody></table></div>
  </Card>;
}
