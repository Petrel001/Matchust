import type { AvatarOptions } from './lib/avatar';
import type {
  Inbox, Notice, Team, TeamMessage, TeamPlan,
  BingyanStatusResponse,
  CampusZone,
  CandidateProfile,
  ComparePairResponse,
  ContractTicket,
  CreatePostResponse,
  LinkedResource,
  MemberProfile,
  Introduction,
  ParseIntentResponse,
  PlazaSimResponse,
  RecommendResponse,
  SceneType,
  UserIntent,
} from './types';

/** 部署时若前后端不同源，设置 VITE_API_BASE_URL；默认走同源 /api。 */
export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

const PROFILE_KEY = 'matchust.profile.key';
let browserKey: string | null = null;

function profileHeaders(create = false): Record<string, string> {
  try {
    if (!browserKey) {
      const saved = localStorage.getItem(PROFILE_KEY);
      if (saved && /^[a-f0-9]{64}$/.test(saved)) browserKey = saved;
    }
  } catch { /* Storage can be disabled. */ }
  if (create && !browserKey) {
    browserKey = Array.from(crypto.getRandomValues(new Uint8Array(32)), (v) => v.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(PROFILE_KEY, browserKey); } catch { /* Session-only profile. */ }
  }
  return browserKey ? { 'X-Matchust-Profile': browserKey } : {};
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const { headers, ...rest } = options;
  const res = await fetch(`${API_BASE}${url}`, {
    ...rest,
    // 只有带请求体时才声明 JSON，避免 GET 触发跨源预检
    headers: { ...(rest.body ? { 'Content-Type': 'application/json' } : {}), ...headers },
  });
  if (res.status === 401 && url === '/api/profile' && browserKey) endSession();
  if (!res.ok) {
    let detail = await res.text();
    try {
      const parsed = JSON.parse(detail);
      if (parsed.detail) detail = Array.isArray(parsed.detail) ? '请检查输入长度和格式' : String(parsed.detail);
    } catch {
      // keep raw text
    }
    throw new Error(detail || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getProfile: () => request<MemberProfile | null>('/api/profile', { headers: profileHeaders() }),

  registerProfile: (nickname: string) => request<MemberProfile>('/api/profile', {
    method: 'POST', headers: profileHeaders(true), body: JSON.stringify({ nickname }),
  }),

  saveIntroduction: (data: Introduction) => request<MemberProfile>('/api/profile/introduction', {
    method: 'PUT', headers: profileHeaders(), body: JSON.stringify(data),
  }),

  saveAvatar: (mode: 'portrait' | 'photo', options: AvatarOptions, photo: string | null) =>
    request<MemberProfile>('/api/profile/avatar', {
      method: 'PUT', headers: profileHeaders(), body: JSON.stringify({ mode, options, photo }),
    }),

  getPlaza: () => request<CandidateProfile[]>('/api/plaza'),

  createPlazaPost: (payload: {
    alias: string;
    scene: SceneType;
    campus: CampusZone;
    major_group: string;
    grade: string;
    headline: string;
    offer_tags?: string[];
    seek_tags?: string[];
    boundary_tags?: string[];
    free_slots?: string[];
    commitment_level?: string;
    social_style?: string;
  }) =>
    request<CreatePostResponse>('/api/plaza', {
      method: 'POST',
      headers: profileHeaders(),
      body: JSON.stringify(payload),
    }),

  parseIntent: (text: string, scene_hint?: SceneType) =>
    request<ParseIntentResponse>('/api/intent/parse', {
      method: 'POST',
      body: JSON.stringify({ text, scene_hint }),
    }),

  recommend: (intent: UserIntent, signal?: AbortSignal) =>
    request<RecommendResponse>('/api/match/recommend?limit=30', {
      method: 'POST',
      headers: profileHeaders(),
      body: JSON.stringify(intent),
      signal,
    }),

  getContracts: (signal?: AbortSignal) => request<ContractTicket[]>('/api/contracts', { headers: profileHeaders(), signal }),

  decideInvite: (id: string, action: 'accept' | 'decline' | 'withdraw') =>
    request<ContractTicket>(`/api/contracts/${id}/decision`, {
      method: 'POST', headers: profileHeaders(), body: JSON.stringify({ action }),
    }),

  createContract: (payload: {
    candidate_id: string;
    user_intent: UserIntent;
    slot_label: string;
    midpoint_location: string;
    overall_score: number;
    relation_type: string;
    initial_message?: string;
    linked_resource: LinkedResource | null;
  }) =>
    request<ContractTicket>('/api/contracts', {
      method: 'POST',
      headers: profileHeaders(),
      body: JSON.stringify(payload),
    }),

  sendMessage: (contractId: string, content: string) =>
    request<ContractTicket>(`/api/contracts/${contractId}/messages`, {
      method: 'POST', headers: profileHeaders(),
      body: JSON.stringify({ content }),
    }),

  checkInContract: (contractId: string, pass_pin: string) =>
    request<ContractTicket>(`/api/contracts/${contractId}/checkin`, {
      method: 'POST', headers: profileHeaders(),
      body: JSON.stringify({ pass_pin }),
    }),

  submitFeedback: (contractId: string, rating: number, tags: string[]) =>
    request<ContractTicket>(`/api/contracts/${contractId}/feedback`, {
      method: 'POST', headers: profileHeaders(),
      body: JSON.stringify({ rating, tags }),
    }),

  schedulePush: (contractId: string) =>
    request<{ ok: boolean; notification_id: string; message: string; ticket: ContractTicket }>(
      `/api/contracts/${contractId}/push`,
      { method: 'POST', headers: profileHeaders(), },
    ),

  applyBadminton: (contractId: string) =>
    request<{ ok: boolean; message: string; ticket: ContractTicket }>(
      `/api/contracts/${contractId}/badminton-apply`,
      { method: 'POST', headers: profileHeaders(), },
    ),

  archiveContract: (contractId: string) =>
    request<{ ok: boolean; ticket: ContractTicket }>(`/api/contracts/${contractId}`, {
      method: 'DELETE', headers: profileHeaders(),
    }),

  comparePair: (payload: {
    scene: SceneType;
    a_offer: string[];
    a_seek: string[];
    a_boundary: string[];
    a_commitment: string;
    a_social: string;
    b_offer: string[];
    b_seek: string[];
    b_boundary: string[];
    b_commitment: string;
    b_social: string;
  }) =>
    request<ComparePairResponse>('/api/lab/compare-pair', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  simulatePlaza: (num_students: number, popular_ratio: number, seed = 1037) =>
    request<PlazaSimResponse>('/api/lab/simulate-plaza', {
      method: 'POST',
      body: JSON.stringify({ num_students, popular_ratio, seed }),
    }),

  bingyanStatus: () => request<BingyanStatusResponse>('/api/bingyan/status', { headers: profileHeaders() }),

  bingyanConnect: (api_key: string) =>
    request<BingyanStatusResponse>('/api/bingyan/connect', {
      headers: profileHeaders(),
      method: 'POST',
      body: JSON.stringify({ api_key }),
    }),

  bingyanDisconnect: () =>
    request<BingyanStatusResponse>('/api/bingyan/disconnect', { headers: profileHeaders(), method: 'POST' }),
};

function memberRequest<T>(path: string, data?: object, signal?: AbortSignal) {
  return request<T>(`/api/${path}`, {
    headers: profileHeaders(), signal,
    ...(data ? { method: 'POST', body: JSON.stringify(data) } : {}),
  });
}

export function endSession() {
  browserKey = null;
  try {
    localStorage.removeItem(PROFILE_KEY);
    localStorage.removeItem('matchust.preferences.v1');
    localStorage.removeItem('matchust.reveal_hustoday_avatar');
  } finally { location.reload(); }
}

export const community = {
  plan: (team: string, signal: AbortSignal) => memberRequest<TeamPlan>(`teams/${team}/plan`, undefined, signal),
  teams: (signal: AbortSignal) => memberRequest<Team[]>('teams', undefined, signal),
  create: (data: object) => memberRequest<{ id: string }>('teams', data),
  update: (team: string, path: string, data = {}) => memberRequest(`teams/${team}/${path}`, data),
  messages: (team: string, signal: AbortSignal) => memberRequest<TeamMessage[]>(`teams/${team}/messages`, undefined, signal),
  devices: () => memberRequest<{ count: number; pairing: boolean }>('devices'),
  code: () => memberRequest<{ code: string; expires: number }>('devices/code', {}),
  revoke: (action: string) => memberRequest(`devices/${action}`, {}),
  login: async (code: string) => {
    const { token } = await request<{ token: string }>('/api/devices/login', { method: 'POST', body: JSON.stringify({ code }) });
    localStorage.setItem(PROFILE_KEY, token);
    location.reload();
  },
  read: (through: number, notice?: Notice) => memberRequest(`notices/read?through=${through}${notice ? `&kind=${notice.kind}&target=${notice.target}` : ''}`, {}),
  inbox: (signal: AbortSignal) => memberRequest<Inbox>('notices', undefined, signal),
  stream: async (signal: AbortSignal, onData: (inbox: Inbox) => void) => {
    const response = await fetch(`${API_BASE}/api/notices/stream`, { headers: profileHeaders(), signal });
    if (response.status === 401) return endSession();
    if (!response.ok || !response.body) throw Error('通知连接不可用');
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = JSON.parse(line.slice(6));
        if (data.revoked) return endSession();
        onData(data);
      }
    }
  },
};
