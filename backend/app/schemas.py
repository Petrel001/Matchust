from __future__ import annotations

from enum import Enum
from typing import Annotated, Dict, List, Literal, Optional
from pydantic import BaseModel, Field, StringConstraints


class SceneType(str, Enum):
    team = "team"
    badminton = "badminton"
    study = "study"
    casual = "casual"


class CampusZone(str, Enum):
    yunyuan = "韵苑公寓（东校区）"
    qinyuan = "沁苑公寓（中校区）"
    zisong = "紫菘公寓（西校区）"
    tongji = "同济校区"


class UserIntent(BaseModel):
    scene: SceneType = SceneType.team
    raw_query: str = ""
    offer_tags: List[str] = Field(default_factory=list)
    seek_tags: List[str] = Field(default_factory=list)
    boundary_tags: List[str] = Field(default_factory=list)
    campus: CampusZone = CampusZone.yunyuan
    major_group: str = "计算机学院"
    free_slots: List[str] = Field(default_factory=list)
    commitment_level: str = "认真投入"
    social_style: str = "偏I安静高效"


Color = Annotated[str, StringConstraints(pattern=r"^#[a-fA-F0-9]{6}$")]


class AvatarOptions(BaseModel):
    hairStyle: Optional[int] = Field(default=None, ge=0, le=7)
    collar: Optional[int] = Field(default=None, ge=0, le=4)
    glasses: Optional[int] = Field(default=None, ge=0, le=2)
    bg: Optional[Color] = None
    top: Optional[Color] = None


class Portrait(BaseModel):
    seed: str
    options: AvatarOptions = Field(default_factory=AvatarOptions)
    photo_url: Optional[str] = None


class Introduction(BaseModel):
    bio: Annotated[str, StringConstraints(strip_whitespace=True, max_length=360)] = ''
    seeking: Annotated[str, StringConstraints(strip_whitespace=True, max_length=160)] = ''
    boundaries: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] = ''
    mbti: Annotated[str, StringConstraints(pattern=r'^(?:[IE][NS][FT][JP])?$')] = ''
    answers: Annotated[str, StringConstraints(pattern=r'^[-012]{8}$')] = '--------'
    use_intro: bool = False
    share_intro: bool = False
    use_style: bool = False

    def preferences(self):
        if not self.use_style:
            return ()
        pairs = (self.answers[i:i + 2] for i in range(0, 8, 2))
        return tuple(0 if '-' in pair else pair.count('1') - pair.count('2') for pair in pairs)


class MemberProfile(BaseModel):
    introduction: Introduction = Field(default_factory=Introduction)
    nickname: str
    avatar: Portrait


class RegisterProfile(BaseModel):
    nickname: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)]


class UpdateAvatar(BaseModel):
    mode: Literal["portrait", "photo"]
    options: AvatarOptions = Field(default_factory=AvatarOptions)
    photo: Optional[str] = Field(default=None, max_length=150000)


class CandidateProfile(BaseModel):
    public_bio: str = ''
    style_axes: tuple[int, ...] = Field(default=(), exclude=True)
    id: str
    alias: str
    avatar_seed: str
    avatar: Optional[Portrait] = None
    avatar_color: str
    scene: SceneType
    campus: CampusZone
    major_group: str
    grade: str
    verified_bingyan: bool = True
    is_sandbox: bool = True
    headline: str
    offer_tags: List[str]
    seek_tags: List[str]
    boundary_tags: List[str]
    free_slots: List[str]
    commitment_level: str
    social_style: str
    reliability_score: float = 0.96
    recent_courses: List[str] = Field(default_factory=list)
    linked_badminton_match_id: Optional[str] = None
    linked_wiki_topic: Optional[str] = None
    popularity_load: int = 1


class DialogueTurn(BaseModel):
    speaker: str
    text: str


class LinkedResource(BaseModel):
    kind: str  # "badminton" | "wiki" | "hot"
    id: str
    title: str
    subtitle: str
    action_label: str


class MatchRecommendation(BaseModel):
    semantic_similarity: Optional[float] = None
    candidate: CandidateProfile
    overall_score: float
    score_a_to_b: float
    score_b_to_a: float
    harmony_score: float
    nsw_adjusted_score: float
    baseline_cosine: float
    relation_type: str
    latency_ms: float
    common_slots: List[str]
    recommended_slot_label: str
    midpoint_location: str
    midpoint_note: str
    why_match: List[str]
    friction_warning: str
    agent_dialogue: List[DialogueTurn]
    linked_resource: Optional[LinkedResource] = None


class RecommendResponse(BaseModel):
    funnel_stats: Dict[str, int | float | str]
    model_name: str
    recommendations: List[MatchRecommendation]


class ParseIntentRequest(BaseModel):
    text: str
    scene_hint: Optional[SceneType] = None


class ParseIntentResponse(BaseModel):
    scene: SceneType
    offer_tags: List[str]
    seek_tags: List[str]
    boundary_tags: List[str]
    commitment_level: str
    social_style: str
    extracted_summary: str


class ChatMessage(BaseModel):
    id: str
    sender: str  # "me" | "partner" | "system"
    content: str
    created_at: str


class SendMessageRequest(BaseModel):
    content: str


class CheckInRequest(BaseModel):
    pass_pin: str


class FeedbackRequest(BaseModel):
    rating: int = Field(default=5, ge=1, le=5)
    tags: List[str] = Field(default_factory=list)  # e.g. ["准时不鸽", "边界舒服", "高效合拍"]


class CreateContractRequest(BaseModel):
    candidate_id: str
    user_intent: UserIntent
    slot_label: str
    midpoint_location: str
    overall_score: float
    relation_type: str
    initial_message: str = ""
    linked_resource: Optional[LinkedResource] = None


class InviteDecision(BaseModel):
    action: Literal['accept', 'decline', 'withdraw']


class ContractTicket(BaseModel):
    direction: Literal['incoming', 'outgoing', 'demo'] = 'demo'
    id: str
    ticket_code: str
    candidate_id: str = ""
    scene: SceneType
    post_headline: Optional[str] = None
    partner_alias: str
    partner_avatar_color: str
    partner_is_sandbox: Optional[bool] = None
    partner_avatar: Optional[Portrait] = None
    partner_campus: str
    partner_major: str
    verified_bingyan: bool
    slot_label: str
    location: str
    overall_score: float
    relation_type: str
    boundary_agreements: List[str]
    icebreaker: str
    status: Literal['pending', 'confirmed', 'checked_in', 'archived', 'declined', 'withdrawn']
    created_at: str
    auto_archive_hint: str
    push_scheduled: bool = False
    push_notification_id: Optional[str] = None
    push_preview: Optional[str] = None
    badminton_applied: bool = False
    linked_resource: Optional[LinkedResource] = None
    checked_in: bool = False
    checked_in_at: Optional[str] = None
    feedback_tags: List[str] = Field(default_factory=list)
    feedback_rating: Optional[int] = None
    messages: List[ChatMessage] = Field(default_factory=list)


class ComparePairRequest(BaseModel):
    scene: SceneType = SceneType.team
    a_offer: List[str]
    a_seek: List[str]
    a_boundary: List[str]
    a_commitment: str = "冲奖爆肝"
    a_social: str = "偏I安静高效"
    b_offer: List[str]
    b_seek: List[str]
    b_boundary: List[str]
    b_commitment: str = "冲奖爆肝"
    b_social: str = "偏I安静高效"


class ComparePairResponse(BaseModel):
    baseline_cosine: float
    baseline_verdict: str
    slm_overall: float
    slm_a_to_b: float
    slm_b_to_a: float
    slm_harmony: float
    slm_relation_type: str
    slm_verdict: str
    slm_latency_ms: float
    teacher_llm_estimated_ms: float
    explanation: str
    key_signals: List[str]


class PlazaSimRequest(BaseModel):
    num_students: int = Field(default=60, ge=20, le=200)
    popular_ratio: float = Field(default=0.15, ge=0.05, le=0.4)
    seed: int = 1037


class PlazaEdge(BaseModel):
    source_id: int
    target_id: int
    source_role: str
    target_role: str
    weight: float


class PlazaStrategyMetrics(BaseModel):
    strategy_name: str
    matched_users: int
    stranded_users: int
    match_rate: float
    avg_pair_quality: float
    exposure_gini: float
    blocked_invites: int
    compute_time_ms: float
    sample_edges: List[PlazaEdge]


class PlazaSimResponse(BaseModel):
    num_students: int
    greedy_blocking: PlazaStrategyMetrics
    matchust_nsw: PlazaStrategyMetrics
    improvement_summary: str


class BingyanConnectRequest(BaseModel):
    api_key: str


class CreatePostRequest(BaseModel):
    alias: str = "东校区寻找搭子的同学"
    scene: SceneType = SceneType.team
    campus: CampusZone = CampusZone.yunyuan
    major_group: str = "计算机学院"
    grade: str = "大三"
    headline: str
    offer_tags: List[str] = Field(default_factory=list)
    seek_tags: List[str] = Field(default_factory=list)
    boundary_tags: List[str] = Field(default_factory=list)
    free_slots: List[str] = Field(default_factory=list)
    commitment_level: str = "认真投入"
    social_style: str = "偏I安静高效"


class CreatePostResponse(BaseModel):
    post: CandidateProfile
    instant_matches: List[MatchRecommendation] = Field(default_factory=list)


class BingyanStatusResponse(BaseModel):
    connected: bool
    mode: str  # "live" | "sandbox"
    profile: Optional[Dict] = None
    free_slots: List[str] = Field(default_factory=list)
    schedule_synced: bool = False
    free_slots_note: str = ""
    completed_courses_count: int = 0
    completed_courses_sample: List[str] = Field(default_factory=list)
    live_badminton_count: int = 0
    live_wiki_count: int = 0
    error: Optional[str] = None
