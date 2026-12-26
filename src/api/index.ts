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
	verifyOrderPayment: async (orderId, verified) => (await getClient()).verifyOrderPayment(orderId, verified),
	signInStaff: async (email, password) => (await getClient()).signInStaff(email, password),
	signOutStaff: async () => (await getClient()).signOutStaff(),
	getStaffSession: async () => (await getClient()).getStaffSession(),
	getCustomerOrderStatus: async (orderId, accessToken) => (await getClient()).getCustomerOrderStatus(orderId, accessToken),
};
export type { ApiClient } from './types';
