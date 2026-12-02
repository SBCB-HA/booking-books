import { apiRequest } from './client';
export interface CurrentUser { id: string; name: string; email: string; role: 'CUSTOMER' | 'STAFF' | 'ADMIN' }
export function getCurrentUser(signal?: AbortSignal) { return apiRequest<CurrentUser>('/auth/me', { signal }); }
export function isStaff(role?: string) { return role === 'STAFF' || role === 'ADMIN'; }
export function loginDestination(role?: string) { return isStaff(role) ? '/staff' : '/rooms'; }

export function requestPasswordReset(email: string) { return apiRequest<{ message: string }>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) }); }
export function resetPassword(token: string, password: string) { return apiRequest<{ message: string }>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password }) }); }
