import type { ApiClient } from './types';
import { mockClient } from './mockClient';
import { isBackendConfigured } from './supabaseConfig';

let clientPromise: Promise<ApiClient> | undefined;
function getClient(): Promise<ApiClient> {
	if (!clientPromise) {
		clientPromise = isBackendConfigured
			? import('./supabaseClient').then(({ supabaseClient }) => supabaseClient)
			: Promise.resolve(mockClient);
	}
	return clientPromise;
}

export const api: ApiClient = {
	listMenuItems: async () => (await getClient()).listMenuItems(),
	getPreparedOrder: async () => (await getClient()).getPreparedOrder(),
	savePreparedOrder: async (order) => (await getClient()).savePreparedOrder(order),
	clearPreparedOrder: async () => (await getClient()).clearPreparedOrder(),
	listOrders: async () => (await getClient()).listOrders(),
	updateOrderStatus: async (orderId, status) => (await getClient()).updateOrderStatus(orderId, status),
	cancelOrder: async (orderId, reason) => (await getClient()).cancelOrder(orderId, reason),
	verifyOrderPayment: async (orderId, verified) => (await getClient()).verifyOrderPayment(orderId, verified),
	signInStaff: async (email, password) => (await getClient()).signInStaff(email, password),
	signOutStaff: async () => (await getClient()).signOutStaff(),
	getStaffSession: async () => (await getClient()).getStaffSession(),
	getCustomerOrderStatus: async (orderId, accessToken) => (await getClient()).getCustomerOrderStatus(orderId, accessToken),
	listAdminMenuItems: async () => (await getClient()).listAdminMenuItems(),
	upsertMenuItem: async (item) => (await getClient()).upsertMenuItem(item),
	deleteMenuItem: async (itemId) => (await getClient()).deleteMenuItem(itemId),
	setMenuItemAvailability: async (itemId, available) => (await getClient()).setMenuItemAvailability(itemId, available),
	listCategories: async () => (await getClient()).listCategories(),
	upsertCategory: async (category) => (await getClient()).upsertCategory(category),
	deleteCategory: async (categoryId) => (await getClient()).deleteCategory(categoryId),
	getRestaurantProfile: async () => (await getClient()).getRestaurantProfile(),
	updateRestaurantProfile: async (profile) => (await getClient()).updateRestaurantProfile(profile),
	getReports: async (range) => (await getClient()).getReports(range),
	listAuditLog: async (limit) => (await getClient()).listAuditLog(limit),
	exportAuditLog: async () => (await getClient()).exportAuditLog(),
	exportAllData: async () => (await getClient()).exportAllData(),
	hardDeleteOrder: async (orderId) => (await getClient()).hardDeleteOrder(orderId),
	deleteCompletedOrdersBefore: async (cutoff) => (await getClient()).deleteCompletedOrdersBefore(cutoff),
	listStaffAccounts: async () => (await getClient()).listStaffAccounts(),
	manageStaffAccount: async (action, payload) => (await getClient()).manageStaffAccount(action, payload),
};
export type { ApiClient } from './types';
