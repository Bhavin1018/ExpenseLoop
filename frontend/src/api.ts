import { storage } from '@/src/utils/storage';

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = 'auth_token';

export type User = {
  id: string;
  email: string;
  name: string;
  default_currency: string;
  avatar_color?: string;
};

export type OcrReceiptResult = {
  description: string;
  amount: number;
  currency: string;
  category: string;
};

async function getToken(): Promise<string | null> {
  return await storage.secureGet<string>(TOKEN_KEY, '');
}

export async function setToken(t: string | null): Promise<void> {
  if (t) await storage.secureSet(TOKEN_KEY, t);
  else await storage.secureRemove(TOKEN_KEY);
}

async function request<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE}/api${path}`, { ...init, headers });
  const text = await res.text();
  const data = text ? safeJson(text) : null;
  if (!res.ok) {
    const detail = (data && (data.detail || data.message)) || `HTTP ${res.status}`;
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
  return data as T;
}

function safeJson(s: string): any {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}

export const api = {
  // auth
  register: (body: { email: string; password: string; name: string; default_currency?: string }) =>
    request<{ token: string; user: User }>(`/auth/register`, { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request<{ token: string; user: User }>(`/auth/login`, { method: 'POST', body: JSON.stringify(body) }),
  me: () => request<User>(`/auth/me`),
  updateMe: (body: { name?: string; default_currency?: string }) =>
    request<User>(`/auth/me`, { method: 'PATCH', body: JSON.stringify(body) }),

  // groups
  groups: () => request<any[]>(`/groups`),
  createGroup: (body: { name: string; type: string; currency: string; cover_url?: string }) =>
    request<any>(`/groups`, { method: 'POST', body: JSON.stringify(body) }),
  group: (id: string) => request<any>(`/groups/${id}`),
  addMember: (id: string, email: string) =>
    request<any>(`/groups/${id}/members`, { method: 'POST', body: JSON.stringify({ email }) }),
  deleteGroup: (id: string) => request<any>(`/groups/${id}`, { method: 'DELETE' }),
  balances: (id: string) => request<any>(`/groups/${id}/balances`),

  // expenses
  expenses: (groupId?: string) =>
    request<any[]>(`/expenses${groupId ? `?group_id=${groupId}` : ''}`),
  createExpense: (body: any) => request<any>(`/expenses`, { method: 'POST', body: JSON.stringify(body) }),
  expense: (id: string) => request<any>(`/expenses/${id}`),
  deleteExpense: (id: string) => request<any>(`/expenses/${id}`, { method: 'DELETE' }),

  // settlements
  createSettlement: (body: any) =>
    request<any>(`/settlements`, { method: 'POST', body: JSON.stringify(body) }),
  settlements: (groupId: string) => request<any[]>(`/settlements?group_id=${groupId}`),

  // notifications
  notifications: () => request<{ items: any[]; unread: number }>(`/notifications`),
  markRead: (id: string) => request<any>(`/notifications/${id}/read`, { method: 'POST' }),
  markAllRead: () => request<any>(`/notifications/read-all`, { method: 'POST' }),

  // push
  registerPush: (token: string, platform?: string) =>
    request<any>(`/push/register-token`, { method: 'POST', body: JSON.stringify({ token, platform }) }),

  // fx
  fxRates: (base = 'USD') => request<{ base: string; rates: Record<string, number> }>(`/fx/rates?base=${base}`),

  // invites
  pendingInvites: (groupId: string) => request<any[]>(`/groups/${groupId}/invites`),
  cancelInvite: (groupId: string, inviteId: string) =>
    request<any>(`/groups/${groupId}/invites/${inviteId}`, { method: 'DELETE' }),

  // dashboard / activity / ai
  dashboard: () => request<any>(`/dashboard`),
  activity: () => request<any[]>(`/activity`),
  categorize: (description: string, amount?: number) =>
    request<{ category: string }>(`/ai/categorize`, { method: 'POST', body: JSON.stringify({ description, amount }) }),
  insights: () => request<{ insights: { title: string; body: string }[]; summary?: any }>(`/ai/insights`),
  ocrReceipt: (image_base64: string, mime_type = 'image/jpeg') =>
    request<OcrReceiptResult>(`/ai/ocr-receipt`, { method: 'POST', body: JSON.stringify({ image_base64, mime_type }) }),

  // password reset
  forgotPassword: (email: string) =>
    request<{ token: string | null; message: string }>(`/auth/forgot-password`, { method: 'POST', body: JSON.stringify({ email }) }),
  resetPassword: (token: string, new_password: string) =>
    request<{ ok: boolean }>(`/auth/reset-password`, { method: 'POST', body: JSON.stringify({ token, new_password }) }),

  // account deletion
  deleteAccount: () => request<{ ok: boolean }>(`/auth/me`, { method: 'DELETE' }),

  // leave group
  leaveGroup: (id: string) => request<{ ok: boolean }>(`/groups/${id}/members/me`, { method: 'DELETE' }),

  // edit expense
  updateExpense: (id: string, body: any) =>
    request<any>(`/expenses/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),

  // invite loop
  inviteLink: (groupId: string) =>
    request<{ code: string; deep_link: string }>(`/groups/${groupId}/invite-link`, { method: 'POST' }),
  joinGroup: (code: string) =>
    request<any>(`/groups/join`, { method: 'POST', body: JSON.stringify({ code }) }),
  myPendingInvites: () => request<any[]>(`/invites/pending`),
  acceptInvite: (inviteId: string) =>
    request<{ ok: boolean; group_id: string }>(`/invites/${inviteId}/accept`, { method: 'POST' }),
  declineInvite: (inviteId: string) =>
    request<{ ok: boolean }>(`/invites/${inviteId}/decline`, { method: 'POST' }),

  // settle all
  settleAll: (groupId: string) =>
    request<{ ok: boolean; settlements: any[] }>(`/groups/${groupId}/settle-all`, { method: 'POST' }),

  // comments
  comments: (expenseId: string) => request<any[]>(`/expenses/${expenseId}/comments`),
  addComment: (expenseId: string, body: string) =>
    request<any>(`/expenses/${expenseId}/comments`, { method: 'POST', body: JSON.stringify({ body }) }),

  // recurring
  createRecurring: (body: any) =>
    request<any>(`/recurring`, { method: 'POST', body: JSON.stringify(body) }),
  recurring: (groupId?: string) =>
    request<any[]>(`/recurring${groupId ? `?group_id=${groupId}` : ''}`),
  deleteRecurring: (id: string) => request<{ ok: boolean }>(`/recurring/${id}`, { method: 'DELETE' }),

  // insights v2 + drill-down
  insightsV2: () => request<any>(`/ai/insights/v2`),
  expensesByCategory: (category: string, days = 60) =>
    request<any[]>(`/expenses/by-category?category=${encodeURIComponent(category)}&days=${days}`),
};
