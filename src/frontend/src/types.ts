import type { AvatarOptions } from './lib/avatar';

export interface Portrait {
  seed: string;
  options: AvatarOptions;
  photo_url: string | null;
}

export interface Introduction {
  bio: string;
  seeking: string;
  boundaries: string;
  mbti: string;
  answers: string;
  use_intro: boolean;
  share_intro: boolean;
  use_style: boolean;
}

export interface MemberProfile {
  introduction: Introduction;
  nickname: string;
  avatar: Portrait;
}

export type SceneType = 'team' | 'badminton' | 'study' | 'casual';

export type CampusZone =
  | '韵苑公寓（东校区）'
  | '沁苑公寓（中校区）'
  | '紫菘公寓（西校区）'
  | '同济校区';

export interface UserIntent {
  scene: SceneType;
  raw_query: string;
  offer_tags: string[];
  seek_tags: string[];
  boundary_tags: string[];
  campus: CampusZone;
  major_group: string;
  free_slots: string[];
  commitment_level: string;
  social_style: string;
}

export interface CandidateProfile {
  public_bio?: string;
  id: string;
  alias: string;
  avatar_seed: string;
  avatar?: Portrait | null;
  avatar_color: string;
  scene: SceneType;
  campus: CampusZone;
  major_group: string;
  grade: string;
  verified_bingyan: boolean;
  is_sandbox: boolean;
  headline: string;
  offer_tags: string[];
  seek_tags: string[];
  boundary_tags: string[];
  free_slots: string[];
  commitment_level: string;
  social_style: string;
  reliability_score: number;
  recent_courses: string[];
  popularity_load: number;
}

export interface DialogueTurn {
  speaker: string;
  text: string;
}

export interface LinkedResource {
  kind: 'badminton' | 'wiki' | 'hot';
  id: string;
  title: string;
  subtitle: string;
  action_label: string;
}

export interface MatchRecommendation {
  semantic_similarity?: number | null;
  candidate: CandidateProfile;
  overall_score: number;
  score_a_to_b: number;
  score_b_to_a: number;
  harmony_score: number;
  nsw_adjusted_score: number;
  baseline_cosine: number;
  relation_type: string;
  latency_ms: number;
  common_slots: string[];
  recommended_slot_label: string;
  midpoint_location: string;
  midpoint_note: string;
  why_match: string[];
  friction_warning: string;
  agent_dialogue: DialogueTurn[];
  linked_resource: LinkedResource | null;
}

export interface RecommendResponse {
  funnel_stats: {
    total_pool: number;
    scene_candidates: number;
    time_feasible: number;
    recommended_count: number;
    inference_total_ms: number;
    avg_pair_ms: number;
    privacy_mode: string;
  };
  model_name: string;
  recommendations: MatchRecommendation[];
}

export interface ParseIntentResponse {
  scene: SceneType;
  offer_tags: string[];
  seek_tags: string[];
  boundary_tags: string[];
  commitment_level: string;
  social_style: string;
  extracted_summary: string;
}

export interface ChatMessage {
  id: string;
  sender: 'me' | 'partner' | 'system';
  content: string;
  created_at: string;
}

export interface ContractTicket {
  id: string;
  ticket_code: string;
  candidate_id: string;
  scene: SceneType;
  post_headline?: string | null;
  partner_alias: string;
  partner_avatar_color: string;
  partner_is_sandbox?: boolean | null;
  partner_avatar?: Portrait | null;
  partner_campus: string;
  partner_major: string;
  verified_bingyan: boolean;
  slot_label: string;
  location: string;
  overall_score: number;
  relation_type: string;
  boundary_agreements: string[];
  icebreaker: string;
  direction: 'incoming' | 'outgoing' | 'demo';
  status: 'declined' | 'withdrawn' | 'pending' | 'confirmed' | 'checked_in' | 'archived';
  created_at: string;
  auto_archive_hint: string;
  push_scheduled: boolean;
  push_notification_id: string | null;
  push_preview: string | null;
  badminton_applied: boolean;
  linked_resource: LinkedResource | null;
  checked_in: boolean;
  checked_in_at: string | null;
  feedback_tags: string[];
  feedback_rating: number | null;
  messages: ChatMessage[];
}

export interface CreatePostResponse {
  post: CandidateProfile;
  instant_matches: MatchRecommendation[];
}

export interface ComparePairResponse {
  baseline_cosine: number;
  baseline_verdict: string;
  slm_overall: number;
  slm_a_to_b: number;
  slm_b_to_a: number;
  slm_harmony: number;
  slm_relation_type: string;
  slm_verdict: string;
  slm_latency_ms: number;
  teacher_llm_estimated_ms: number;
  explanation: string;
  key_signals: string[];
}

export interface PlazaEdge {
  source_id: number;
  target_id: number;
  source_role: string;
  target_role: string;
  weight: number;
}

export interface PlazaStrategyMetrics {
  strategy_name: string;
  matched_users: number;
  stranded_users: number;
  match_rate: number;
  avg_pair_quality: number;
  exposure_gini: number;
  blocked_invites: number;
  compute_time_ms: number;
  sample_edges: PlazaEdge[];
}

export interface PlazaSimResponse {
  num_students: number;
  greedy_blocking: PlazaStrategyMetrics;
  matchust_nsw: PlazaStrategyMetrics;
  improvement_summary: string;
}

export interface BingyanStatusResponse {
  connected: boolean;
  mode: 'live' | 'sandbox';
  profile: Record<string, unknown> | null;
  free_slots: string[];
  schedule_synced: boolean;
  free_slots_note: string;
  completed_courses_count: number;
  completed_courses_sample: string[];
  live_badminton_count: number;
  live_wiki_count: number;
  error: string | null;
}

export interface Team {
  id: string;
  captain: string;
  title: string;
  description: string;
  capacity: number;
  closed: number;
  mine: 'joined' | 'pending' | 'invited' | null;
  roster: { avatar: Portrait; member: string; nickname: string; role: string; status: 'joined' | 'pending' | 'invited' }[];
}

export interface TeamMessage {
  id: number;
  created: number;
  nickname: string;
  member: string;
  content: string;
}

export interface Notice {
  id: number;
  title: string;
  created: number;
  unread: number;
  kind: 'team' | 'contract';
  target: string;
}
export interface Inbox { revision: number; unread: number; items: Notice[] }

export interface TeamPlan {
  mine: string[] | null;
  submitted: number;
  common: string[];
  meeting: string | null;
  options: { slot: string; count: number }[];
  choices?: string[];
  goals?: string[];
  current?: string[];
  picks?: {
    post: string; alias: string; role: string; score: number; headline: string;
    reciprocal: number | null; time: boolean | null;
  }[];
}
