import { apiRequest } from './client';

export interface ManagedProvider {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  isActive: boolean;
}
export type ProviderInput = Pick<ManagedProvider, 'name' | 'email' | 'phone' | 'address' | 'description'> & {
  latitude?: number | null;
  longitude?: number | null;
};

export function listProviders(page: number, q: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), pageSize: '10', sortBy: 'name', sortOrder: 'asc' });
  if (q.trim()) params.set('q', q.trim());
  return apiRequest<{ items: ManagedProvider[]; total: number }>(`/providers?${params}`, { signal });
}
export function createProvider(input: ProviderInput) {
  return apiRequest<ManagedProvider>('/providers', { method: 'POST', body: JSON.stringify(input) });
}
export function updateProvider(id: string, input: ProviderInput) {
  return apiRequest<ManagedProvider>(`/providers/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
}
export function deactivateProvider(id: string) {
  return apiRequest<void>(`/providers/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
