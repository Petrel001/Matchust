import type {
  BingyanStatusResponse,
  CampusZone,
  CandidateProfile,
  ComparePairResponse,
  ContractTicket,
  CreatePostResponse,
  LinkedResource,
  ParseIntentResponse,
  PlazaSimResponse,
  RecommendResponse,
  SceneType,
  UserIntent,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    let detail = await res.text();
    try {
      const parsed = JSON.parse(detail);
      if (parsed.detail) detail = String(parsed.detail);
    } catch {
      // keep raw text
    }
    throw new Error(detail || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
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
      body: JSON.stringify(payload),
    }),

  parseIntent: (text: string, scene_hint?: SceneType) =>
    request<ParseIntentResponse>('/api/intent/parse', {
      method: 'POST',
      body: JSON.stringify({ text, scene_hint }),
    }),

  recommend: (intent: UserIntent) =>
    request<RecommendResponse>('/api/match/recommend', {
      method: 'POST',
      body: JSON.stringify(intent),
    }),

  getContracts: () => request<ContractTicket[]>('/api/contracts'),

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
      body: JSON.stringify(payload),
    }),

  sendMessage: (contractId: string, content: string) =>
    request<ContractTicket>(`/api/contracts/${contractId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  checkInContract: (contractId: string, pass_pin: string) =>
    request<ContractTicket>(`/api/contracts/${contractId}/checkin`, {
      method: 'POST',
      body: JSON.stringify({ pass_pin }),
    }),

  submitFeedback: (contractId: string, rating: number, tags: string[]) =>
    request<ContractTicket>(`/api/contracts/${contractId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ rating, tags }),
    }),

  schedulePush: (contractId: string) =>
    request<{ ok: boolean; notification_id: string; message: string; ticket: ContractTicket }>(
      `/api/contracts/${contractId}/push`,
      { method: 'POST' },
    ),

  applyBadminton: (contractId: string) =>
    request<{ ok: boolean; message: string; ticket: ContractTicket }>(
      `/api/contracts/${contractId}/badminton-apply`,
      { method: 'POST' },
    ),

  archiveContract: (contractId: string) =>
    request<{ ok: boolean; ticket: ContractTicket }>(`/api/contracts/${contractId}`, {
      method: 'DELETE',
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

  bingyanStatus: () => request<BingyanStatusResponse>('/api/bingyan/status'),

  bingyanConnect: (api_key: string) =>
    request<BingyanStatusResponse>('/api/bingyan/connect', {
      method: 'POST',
      body: JSON.stringify({ api_key }),
    }),

  bingyanDisconnect: () =>
    request<BingyanStatusResponse>('/api/bingyan/disconnect', { method: 'POST' }),
};
