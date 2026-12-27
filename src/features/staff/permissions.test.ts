import { describe, expect, it } from 'vitest';
import {
  canCreateProduct,
  canEditProduct,
  canExportAllData,
  canExportAudit,
  canHardDeleteOrders,
  canManageAccounts,
  canManageCategories,
  canManageOrders,
  canManageProductAvailability,
  canManageSettings,
  canMutateProductPrice,
  canRetainData,
  canVerifyOrderPayment,
  canViewAudit,
  canViewReports,
} from './permissions';

describe('Admin and Super Admin capability matrix', () => {
  it('allows both roles to operate orders and view reports/audit', () => {
    for (const role of ['admin', 'super_admin'] as const) {
      expect(canManageOrders(role)).toBe(true);
      expect(canVerifyOrderPayment(role)).toBe(true);
      expect(canEditProduct(role)).toBe(true);
      expect(canManageProductAvailability(role)).toBe(true);
      expect(canViewReports(role)).toBe(true);
      expect(canViewAudit(role)).toBe(true);
    }
  });

  it('allows both roles to create products but limits price changes to Admin', () => {
    expect(canCreateProduct('admin')).toBe(true);
    expect(canMutateProductPrice('admin')).toBe(true);
    expect(canCreateProduct('super_admin')).toBe(true);
    expect(canMutateProductPrice('super_admin')).toBe(false);
  });

  it('limits destructive and platform settings capabilities to Super Admin', () => {
    expect(canManageCategories('super_admin')).toBe(true);
    expect(canManageSettings('super_admin')).toBe(true);
    expect(canManageAccounts('super_admin')).toBe(true);
    expect(canHardDeleteOrders('super_admin')).toBe(true);
    expect(canRetainData('super_admin')).toBe(true);
    expect(canExportAudit('super_admin')).toBe(true);
    expect(canExportAllData('super_admin')).toBe(true);

    for (const capability of [
      canManageCategories,
      canManageSettings,
      canManageAccounts,
      canHardDeleteOrders,
      canRetainData,
      canExportAudit,
      canExportAllData,
    ]) {
      expect(capability('admin')).toBe(false);
    }
  });
});
