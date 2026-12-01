import { apiRequest } from './client';
export interface CurrentUser { id: string; name: string; email: string; role: 'CUSTOMER' | 'STAFF' | 'ADMIN' }
export function getCurrentUser(signal?: AbortSignal) { return apiRequest<CurrentUser>('/auth/me', { signal }); }
export function isStaff(role?: string) { return role === 'STAFF' || role === 'ADMIN'; }
export function loginDestination(role?: string) { return isStaff(role) ? '/staff' : '/rooms'; }
