export type StaffRole = 'admin' | 'super_admin';

export function canManageOrders(role: StaffRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function canVerifyOrderPayment(role: StaffRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function canMutateProductPrice(role: StaffRole): boolean {
  return role === 'admin';
}

export function canCreateProduct(role: StaffRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function canEditProduct(role: StaffRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function canManageProductAvailability(role: StaffRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function canManageCategories(role: StaffRole): boolean {
  return role === 'super_admin';
}

export function canManageSettings(role: StaffRole): boolean {
  return role === 'super_admin';
}

export function canManageAccounts(role: StaffRole): boolean {
  return role === 'super_admin';
}

export function canViewReports(role: StaffRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function canViewAudit(role: StaffRole): boolean {
  return role === 'admin' || role === 'super_admin';
}

export function canExportAudit(role: StaffRole): boolean {
  return role === 'super_admin';
}

export function canExportAllData(role: StaffRole): boolean {
  return role === 'super_admin';
}

export function canHardDeleteOrders(role: StaffRole): boolean {
  return role === 'super_admin';
}

export function canRetainData(role: StaffRole): boolean {
  return role === 'super_admin';
}
