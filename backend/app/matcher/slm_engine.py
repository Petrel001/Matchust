from __future__ import annotations

import math
import os
import random
import re
import time
from collections import Counter
from functools import lru_cache
from typing import Dict, List, Optional, Set, Tuple

import numpy as np

from app.data.hust_sandbox import (
    SANDBOX_BADMINTON_MATCHES,
    SANDBOX_WIKI_PACKS,
    SLOT_LABELS,
    get_fair_midpoint,
)
from app.matcher.semantic import retrieve, split_team
from app.schemas import (
    CandidateProfile,
    ComparePairRequest,
    ComparePairResponse,
    DialogueTurn,
    LinkedResource,
    MatchRecommendation,
    ParseIntentResponse,
    PlazaEdge,
    PlazaSimRequest,
    PlazaSimResponse,
    PlazaStrategyMetrics,
    SceneType,
    UserIntent,
)

# Concept groups for the current reciprocal rule-based scorer.
CONCEPT_GROUPS: Dict[str, List[str]] = {
    "backend": ["后端", "api", "django", "redis", "服务接口", "服务器", "python", "golang", "node.js", "go", "java", "fastapi", "数据库", "服务端", "c++", "全栈"],
    "ai_ml": ["ai", "模型", "算法", "大模型", "agent", "算力", "训练", "微调", "机器学习", "深度学习"],
    "frontend": ["前端", "网页开发", "网页交互", "页面开发", "交互页面", "react", "vue", "css", "html", "next", "ts", "typescript", "h5", "移动端", "客户端", "安卓", "javascript", "ios", "小程序", "web", "全栈"],
    "design": ["ui", "设计", "figma", "交互", "动效", "视觉", "海报", "可视化", "canvas", "原型"],
    "product": ["产品", "ppt", "路演", "答辩", "调研", "商业", "运营", "文档"],
    "hardware_math": ["硬件", "嵌入式", "数模", "数学建模", "latex", "数据分析"],
    "bm_beginner": ["新手", "萌新", "菜鸟", "养生", "出汗", "入门", "轻松", "不嫌弃", "初级", "结伴进局"],
    "bm_mentor": ["老带新", "陪练", "高远球", "带萌新", "带新手", "两把拍子", "新手偏进阶"],
    "bm_pro": ["高阶", "竞技", "院队", "扣杀", "暴汗对抗", "4级", "4.5", "双打轮转", "不接新手"],
    "running": ["夜跑", "配速", "跑步", "操场"],
    "study_quiet": ["静音", "安静", "不闲聊", "不玩手机", "番茄钟", "互相监督", "准时到馆", "1037wiki", "刷题"],
    "study_chat": ["边学边聊", "讨论", "话痨", "讲题", "喝奶茶", "随时讨论", "情绪价值"],
    "course_signals": ["信号与系统", "信号", "拉普拉斯"],
    "course_net": ["计算机网络", "计网", "协议"],
    "course_math": ["微积分", "高数"],
    "course_probability": ["概率论", "概率"],
    "course_algebra": ["线代", "线性代数"],
    "course_phy": ["大学物理", "大物", "电磁"],
    "casual_food": ["拼饭", "烤鱼", "干锅", "食堂", "探店", "干饭", "吃饭"],
    "casual_walk": ["徒步", "喻家山", "摄影", "胶片", "散心", "慢节奏"],
    "casual_tech": ["独立开发", "咖啡", "ai产品", "同好交流", "脑洞"],
    "boundary_no_flake": ["不咕咕", "不鸽", "准时", "靠谱", "守时", "拒绝拖延"],
    "boundary_onetime": ["事完即散", "不尬聊", "aa", "免聊", "边界"],
}

COMMITMENT_SCALE: Dict[str, int] = {
    "佛系体验": 1,
    "适度认真": 2,
    "认真投入": 3,
    "冲奖爆肝": 4,
}

SOCIAL_SCALE: Dict[str, int] = {
    "静音免聊": 1,
    "偏I安静高效": 2,
    "适度交流": 3,
    "偏E活跃": 4,
}


ROLE_NAMES = {
    'backend': '后端开发', 'frontend': '前端开发', 'design': 'UI与交互设计',
    'ai_ml': 'AI模型与算法', 'product': '产品与路演', 'hardware_math': '硬件与数模',
}


def _keyword(word: str) -> str:
    escaped = re.escape(word)
    return rf'(?<![a-z0-9]){escaped}(?![a-z0-9])' if word.isascii() else escaped


PATTERNS = {key: re.compile('|'.join(map(_keyword, words))) for key, words in CONCEPT_GROUPS.items()}


def _extract_concepts(tags: List[str]) -> Set[str]:
    return _concepts(' '.join(tags).casefold())


@lru_cache(maxsize=2048)
def _concepts(joined):
    return {key for key, pattern in PATTERNS.items() if pattern.search(joined)}


def roles(tags):
    concepts = _extract_concepts(tags)
    return [name for key, name in ROLE_NAMES.items() if key in concepts]


def features(tags):
    # Keep exact custom tags (e.g. Rust) even if the vocabulary has no synonym.
    result = set()
    for tag in tags:
        value = ''.join(tag.casefold().split())
        if value:
            result.update(_extract_concepts([tag]) or {value})
    return result


def corpus_weights(pool):
    # One document per registered author. Demo records never change live weights.
    documents = {}
    for candidate in pool:
        if candidate.avatar and not candidate.is_sandbox:
            documents.setdefault(candidate.avatar_seed, set()).update(features(candidate.offer_tags))
    df = Counter(term for doc in documents.values() for term in doc)
    df[None] = 0
    return {term: 1 + math.log((1 + len(documents)) / (1 + count)) for term, count in df.items()}


def coverage(wanted, available, weights):
    if not wanted:
        return 0.5
    def mass(items):
        return math.fsum(weights.get(item, weights.get(None, 1.0)) for item in items)
    return mass(wanted & available) / mass(wanted)


def _char_ngrams(text: str) -> Dict[str, float]:
    clean = "".join(ch for ch in text.lower() if ch.isalnum() or "\u4e00" <= ch <= "\u9fff")
    counts: Dict[str, float] = {}
    if not clean:
        return counts
    for n in (2, 3):
        for i in range(max(0, len(clean) - n + 1)):
            gram = clean[i : i + n]
            counts[gram] = counts.get(gram, 0.0) + 1.0
    for ch in clean:
        counts[ch] = counts.get(ch, 0.0) + 0.35
    return counts


@lru_cache(maxsize=2048)
def compute_baseline_cosine(text_a: str, text_b: str) -> float:
    """Cosine of character n-gram counts for the lab's lexical baseline."""
    va = _char_ngrams(text_a)
    vb = _char_ngrams(text_b)
    if not va or not vb:
        return 0.0
    dot = sum(val * vb.get(k, 0.0) for k, val in va.items())
    norm_a = math.sqrt(sum(v * v for v in va.values()))
    norm_b = math.sqrt(sum(v * v for v in vb.values()))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    raw = dot / (norm_a * norm_b)
    return round(raw, 4)


def parse_natural_intent(text: str, scene_hint: Optional[SceneType] = None) -> ParseIntentResponse:
    low = text.lower()
    # Infer scene if not explicitly locked
    scene = scene_hint
    if scene is None:
        if any(k in low for k in ["羽", "打球", "西体", "光谷", "夜跑", "球友", "运动"]):
            scene = SceneType.badminton
        elif any(k in low for k in ["自习", "图书馆", "期末", "微积分", "信号", "计网", "大物", "概率", "刷题", "wiki"]):
            scene = SceneType.study
        elif any(k in low for k in ["拼饭", "吃饭", "烤鱼", "徒步", "喻家山", "咖啡", "散心", "摄影"]):
            scene = SceneType.casual
        else:
            scene = SceneType.team

    offer_tags: List[str] = []
    seek_tags: List[str] = []
    boundary_tags: List[str] = []

    if scene == SceneType.team:
        offered, wanted, denied = split_team(text)
        excluded = roles([denied])
        offer_tags = [role for role in roles([offered]) if role not in excluded]
        seek_tags = roles([wanted])
    else:
        prefixes = {SceneType.study: ('course_', 'study_'), SceneType.badminton: ('bm_', 'running'),
                    SceneType.casual: ('casual_',)}[scene]
        for key, words in CONCEPT_GROUPS.items():
            if key.startswith(prefixes) and (match := PATTERNS[key].search(low)):
                offer_tags.append(match.group())
        seek_tags = offer_tags.copy()
        if scene == SceneType.badminton:
            if re.search(r'(找|求|需要|想要|希望).{0,6}(陪练|带我|教我|高手)', low):
                offer_tags = ['新手'] if 'bm_beginner' in _extract_concepts(offer_tags) else []
                seek_tags = ['陪练']
            elif 'bm_mentor' in _extract_concepts(offer_tags):
                offer_tags = ['陪练']
                seek_tags = ['新手']

    # Extract boundaries, commitment, social style
    commitment = "认真投入"
    if any(k in low for k in ["冲奖", "爆肝", "拿奖", "国奖", "竞技", "高强度"]):
        commitment = "冲奖爆肝"
        boundary_tags.append("冲奖目标对齐")
    elif any(k in low for k in ["佛系", "随便", "躺平", "混"]):
        commitment = "佛系体验"
        boundary_tags.append("佛系无压力")
    elif any(k in low for k in ["养生", "轻松", "拼饭", "散心"]):
        commitment = "适度认真"

    social = "偏I安静高效"
    if any(k in low for k in ["静音", "不闲聊", "不说话", "戴耳机"]):
        social = "静音免聊"
        boundary_tags.append("静音免聊")
    elif any(k in low for k in ["不尬聊", "社恐", "安静", "异步"]):
        social = "偏I安静高效"
        boundary_tags.append("异步/不尬聊")
    elif any(k in low for k in ["话痨", "e人", "唠嗑", "边学边聊", "活跃"]):
        social = "偏E活跃"
        boundary_tags.append("偏E活跃交流")
    else:
        social = "适度交流"

    if any(k in low for k in ["不鸽", "不咕", "准时", "靠谱"]):
        boundary_tags.append("准时不鸽")
    if any(k in low for k in ["事完即散", "打完就散", "吃完各回", "单次"]):
        boundary_tags.append("事完即散")
    if "aa" in low:
        boundary_tags.append("AA制")

    # Deduplicate preserving order
    offer_tags = list(dict.fromkeys(offer_tags))
    seek_tags = list(dict.fromkeys(seek_tags))
    boundary_tags = list(dict.fromkeys(boundary_tags))

    summary = f"已将自然语言解析为非对称槽位：提供「{'/'.join(offer_tags[:3])}」· 寻找「{'/'.join(seek_tags[:3])}」· 边界「{social} / {commitment}」"
    return ParseIntentResponse(
        scene=scene,
        offer_tags=offer_tags,
        seek_tags=seek_tags,
        boundary_tags=boundary_tags,
        commitment_level=commitment,
        social_style=social,
        extracted_summary=summary,
    )


def _directed_fulfillment(wanted, offered, own, scene, weights):
    if scene == SceneType.badminton and 'bm_beginner' in own and 'bm_mentor' in offered:
        return 1.0, '老带新适配', ['新手与陪练互补']
    if scene == SceneType.study and 'study_quiet' in wanted and 'study_chat' in offered and 'study_quiet' not in offered:
        return 0.0, '存在预期冲突', ['静音和讨论偏好不一致']
    if not wanted:
        return 0.5, '需求待确认', ['缺少需求标签，标签分取中性值']
    if not offered:
        return 0.5, '需求待确认', ['缺少供给标签，标签分取中性值']
    hits = wanted & offered
    ratio = coverage(wanted, offered, weights)
    relation = '异质技能互补' if scene == SceneType.team else '同频水平对等'
    if scene == SceneType.casual:
        relation = '轻量兴趣同好'
    if not hits:
        return 0.0, '存在预期冲突', ['没有匹配到已填写的需求']
    return ratio, relation, [f'匹配 {len(hits)}/{len(wanted)} 项，加权覆盖 {ratio:.0%}']


def _harmony_score(
    commit_a: str,
    social_a: str,
    bound_a: List[str],
    commit_b: str,
    social_b: str,
    bound_b: List[str],
) -> Tuple[float, str]:
    c_diff = abs(COMMITMENT_SCALE.get(commit_a, 3) - COMMITMENT_SCALE.get(commit_b, 3))
    s_diff = abs(SOCIAL_SCALE.get(social_a, 2) - SOCIAL_SCALE.get(social_b, 2))

    # Commitment penalty (e.g. 冲奖爆肝(4) vs 佛系体验(1) -> huge friction!)
    c_score = {0: 0.98, 1: 0.89, 2: 0.62, 3: 0.28}.get(c_diff, 0.5)
    # Social boundary penalty (e.g. 静音免聊(1) vs 偏E活跃(4) -> huge friction!)
    s_score = {0: 0.98, 1: 0.90, 2: 0.65, 3: 0.30}.get(s_diff, 0.5)

    # Bonus for shared boundary covenants ("事完即散", "准时不鸽")
    cb_a = _extract_concepts(bound_a)
    cb_b = _extract_concepts(bound_b)
    shared_covenants = len(cb_a & cb_b)
    harmony = 0.55 * c_score + 0.45 * s_score + min(0.05, 0.025 * shared_covenants)
    harmony = round(min(0.99, max(0.15, harmony)), 4)

    if c_diff >= 2:
        warning = f"投入度落差预警：你偏「{commit_a}」，对方偏「{commit_b}」，建议开局前明确预期底线。"
    elif s_diff >= 2:
        warning = f"社交电量差异：你偏「{social_a}」，对方偏「{social_b}」，建议提前约定沟通静音规则。"
    elif c_diff == 1:
        warning = f"轻微节奏差：投入度略有梯度（{commit_a} vs {commit_b}），先做一次短局试水最稳妥。"
    elif s_diff == 1:
        warning = f"沟通小提示：交流风格小幅差异（{social_a} vs {social_b}），开局花 3 分钟对齐节奏即可。"
    else:
        warning = "当前节奏偏好相同，建议先确认实际投入时间。"

    return harmony, warning


def score_bilateral_pair(
    scene: SceneType,
    a_offer: List[str],
    a_seek: List[str],
    a_bound: List[str],
    a_commit: str,
    a_social: str,
    b_offer: List[str],
    b_seek: List[str],
    b_bound: List[str],
    b_commit: str,
    b_social: str,
    weights=None,
) -> Dict:
    t0 = time.perf_counter()

    c_a_offer = features(a_offer)
    c_a_seek = features(a_seek)
    c_b_offer = features(b_offer)
    c_b_seek = features(b_seek)

    p_a_to_b, rel_ab, sig_ab = _directed_fulfillment(c_a_seek, c_b_offer, c_a_offer, scene, weights or {})
    p_b_to_a, rel_ba, sig_ba = _directed_fulfillment(c_b_seek, c_a_offer, c_b_offer, scene, weights or {})
    harmony, friction_warning = _harmony_score(a_commit, a_social, a_bound, b_commit, b_social, b_bound)

    # Geometric mean gives zero to an explicit miss in either direction.
    reciprocal_geom = math.sqrt(p_a_to_b * p_b_to_a)
    overall = round(min(0.99, max(0.0, reciprocal_geom * (0.42 + 0.58 * harmony))), 4)

    if "需求待确认" in (rel_ab, rel_ba) and "存在预期冲突" not in (rel_ab, rel_ba):
        relation_type = "需求待确认"
    elif overall < 0.48 or "存在预期冲突" in (rel_ab, rel_ba) or harmony < 0.45:
        relation_type = "存在预期冲突"
    elif "老带新适配" in (rel_ab, rel_ba):
        relation_type = "老带新适配"
    elif scene == SceneType.team and rel_ab == "异质技能互补" and rel_ba == "异质技能互补":
        relation_type = "异质技能互补"
    else:
        relation_type = rel_ab

    # Compute symmetric baseline cosine over concatenated profile strings for honest comparison
    raw_a = f"{scene.value} 提供 {' '.join(a_offer)} 寻找 {' '.join(a_seek)} {a_commit} {a_social}"
    raw_b = f"{scene.value} 提供 {' '.join(b_offer)} 寻找 {' '.join(b_seek)} {b_commit} {b_social}"
    baseline_cosine = compute_baseline_cosine(raw_a, raw_b)

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)

    return {
        "overall_score": overall,
        "score_a_to_b": round(p_a_to_b, 4),
        "score_b_to_a": round(p_b_to_a, 4),
        "harmony_score": harmony,
        "relation_type": relation_type,
        "baseline_cosine": baseline_cosine,
        "friction_warning": friction_warning,
        "signals": ["对方满足你：" + sig_ab[0], "你满足对方：" + sig_ba[0]],
        "latency_ms": elapsed_ms,
    }


def _build_agent_dialogue(
    intent: UserIntent,
    cand: CandidateProfile,
    slot_label: str,
    midpoint: str,
    relation_type: str,
) -> List[DialogueTurn]:
    if intent.scene == SceneType.team:
        return [
            DialogueTurn(
                speaker="我的经纪人",
                text=f"你好！我方提供「{'、'.join(intent.offer_tags[:2])}」，正寻找「{'、'.join(intent.seek_tags[:2])}」，目标节奏偏「{intent.commitment_level}」。",
            ),
            DialogueTurn(
                speaker="对方经纪人",
                text=f"刚好对口！我们这边主打「{'、'.join(cand.offer_tags[:2])}」，正缺「{'、'.join(cand.seek_tags[:2])}」，节奏也是「{cand.commitment_level}」。",
            ),
            DialogueTurn(
                speaker="我的经纪人",
                text=f"核对隐私课表空窗后，双方在「{slot_label}」均无课。沟通方式确认走「{intent.social_style}」、分工明确不拖延，能接受吗？",
            ),
            DialogueTurn(
                speaker="对方经纪人",
                text=f"完全 OK！建议先在「{midpoint}」或线上花 15 分钟对齐接口分工，按单次比赛契约合作，不留社交负担。",
            ),
        ]
    if intent.scene == SceneType.badminton:
        return [
            DialogueTurn(
                speaker="我的经纪人",
                text=f"哈喽，我方在找「{'、'.join(intent.seek_tags[:2])}」球搭子，水平偏「{'、'.join(intent.offer_tags[:1])}」，主打运动出汗、不尬聊。",
            ),
            DialogueTurn(
                speaker="对方经纪人",
                text=f"太合拍了！我这边是「{'、'.join(cand.offer_tags[:2])}」，同样坚持准时不鸽、场地费 AA、打完各回各寝。",
            ),
            DialogueTurn(
                speaker="我的经纪人",
                text=f"系统算到我们在「{slot_label}」都空窗，且「{midpoint}」对两人都最顺路，要不要直接结伴报那场冰岩羽球局？",
            ),
            DialogueTurn(
                speaker="对方经纪人",
                text="没问题！两人在这先击掌成局，一起进冰岩羽球局就不社恐了，开打前 45 分钟 Hustoday Push 互相提醒。",
            ),
        ]
    if intent.scene == SceneType.study:
        return [
            DialogueTurn(
                speaker="我的经纪人",
                text=f"你好，我方想约「{slot_label}」期末自习，重点看「{'、'.join(intent.offer_tags[:2])}」，边界要求「{intent.social_style}」。",
            ),
            DialogueTurn(
                speaker="对方经纪人",
                text=f"节奏一致！我也在刷「{'、'.join(cand.offer_tags[:2])}」，赞同「{cand.social_style}」和番茄钟互不打扰。",
            ),
            DialogueTurn(
                speaker="我的经纪人",
                text=f"地点折中选「{midpoint}」最公平，我这边顺手把 1037wiki 对应科目的历年卷挂到契约票根上？",
            ),
            DialogueTurn(
                speaker="对方经纪人",
                text="太赞了！到点各自坐下刷卷，结束后中场花 5 分钟对下答案就散场，清爽高效。",
            ),
        ]
    return [
        DialogueTurn(
            speaker="我的经纪人",
            text=f"你好，想约「{slot_label}」轻松「{'、'.join(intent.offer_tags[:2])}」，主打「事完即散、不留社交压力」。",
        ),
        DialogueTurn(
            speaker="对方经纪人",
            text=f"我也正想找「{'、'.join(cand.seek_tags[:2])}」的轻搭子，「{midpoint}」对我们两边距离都很公平！",
        ),
        DialogueTurn(
            speaker="我的经纪人",
            text="确认消费 AA、准时碰面、结束自然归档，无需硬找话题尬聊。",
        ),
        DialogueTurn(
            speaker="对方经纪人",
            text="边界非常舒服！双方击掌确认后，系统发条 Hustoday 提醒就行。",
        ),
    ]


def style_adjustment(own, other):
    """At most ±4%. Missing, flexible and mixed answers are neutral."""
    if not own or not other:
        return 0.0
    return .04 * sum(a * b for a, b in zip(own, other)) / 16


def recommend_candidates(
    intent: UserIntent,
    candidates: List[CandidateProfile],
    live_badminton: Optional[List[LinkedResource]] = None,
    live_wiki: Optional[List[LinkedResource]] = None,
    pending=None,
    semantic=True,
    rerank=None,
    intro=None,
    persist=False,
    limit=None,
) -> Tuple[Dict[str, int | float | str], List[MatchRecommendation]]:
    t_start = time.perf_counter()
    scene_pool = [c for c in candidates if c.scene == intent.scene]
    weights = corpus_weights(scene_pool)
    if rerank is None:
        rerank = os.getenv('MATCHUST_RERANK') == '1'
    evidence = retrieve(intent, scene_pool, rerank=rerank, persist=persist, intro=intro) if semantic else {}
    own_style = intro.preferences() if intro else ()
    user_slots = set(intent.free_slots) & SLOT_LABELS.keys()

    results: List[MatchRecommendation] = []
    time_feasible_count = 0
    best = {}

    for cand in scene_pool:
        shared = set(cand.free_slots) & user_slots
        common = [s for s in SLOT_LABELS if s in shared]
        if common:
            time_feasible_count += 1
        if common:
            slot_label = SLOT_LABELS.get(common[0], common[0])
        elif user_slots and cand.free_slots:
            first_slot = cand.free_slots[0]
            slot_label = f"需微调时间（对方空窗：{SLOT_LABELS.get(first_slot, first_slot)}）"
        else:
            slot_label = "时间待商量"

        sc = score_bilateral_pair(
            scene=intent.scene,
            a_offer=intent.offer_tags,
            a_seek=intent.seek_tags,
            a_bound=intent.boundary_tags,
            a_commit=intent.commitment_level,
            a_social=intent.social_style,
            b_offer=cand.offer_tags,
            b_seek=cand.seek_tags,
            b_bound=cand.boundary_tags,
            b_commit=cand.commitment_level,
            b_social=cand.social_style,
            weights=weights,
        )

        signal = evidence.get(cand.id)
        base = sc['overall_score']
        if signal and base > 0:
            incomplete = not (intent.offer_tags and intent.seek_tags and cand.offer_tags and cand.seek_tags)
            base = signal.blend(base, incomplete)
            stage = 'BGE 语义检索' if signal.relevance is None else 'BGE 语义检索与精排'
            direction = '双向' if signal.directions == 2 else '单向'
            sc['signals'].insert(0, f'{stage} · {direction}文本相似度 {signal.similarity:.2f}，仅作排序参考')

        adjustment = style_adjustment(own_style, cand.style_axes)
        if adjustment and base > 0:
            base *= 1 + adjustment
            sc['signals'].append('双方已允许参考协作偏好，排序微调不超过 4%')

        # Time feasibility factor
        known = bool(user_slots and set(cand.free_slots) & SLOT_LABELS.keys())
        time_factor = (0.94 + 0.02 * min(3, len(common))) if common else (0.65 if known else 0.90)
        final_overall = round(min(0.99, base * time_factor), 4)

        # Marginal log utility decreases with the recipient's pending requests.
        load = cand.popularity_load if cand.is_sandbox else (pending or {}).get(cand.avatar_seed, 0)
        congestion_penalty = math.log1p(1 / (1 + load)) / math.log(2)
        nsw_score = round(final_overall * congestion_penalty, 4)

        # Compare every candidate before selecting a page. Keep one post per author.
        key = cand.avatar_seed if cand.avatar else cand.id
        rank = (final_overall > 0, bool(cand.avatar and not cand.is_sandbox), nsw_score, final_overall, cand.id)
        if key not in best or rank > best[key][0]:
            best[key] = (rank, cand, sc, common, slot_label, known, load, signal)

    for rank, cand, sc, common, slot_label, known, load, signal in sorted(
            best.values(), key=lambda item: item[0], reverse=True)[:limit]:
        _, _, nsw_score, final_overall, _ = rank
        midpoint, midpoint_note = get_fair_midpoint(intent.campus, cand.campus, intent.scene)

        why_lines: List[str] = []
        why_lines.extend(sc["signals"])
        if common:
            why_lines.append(f"找到 {len(common)} 个共同空档（首选：{SLOT_LABELS.get(common[0], common[0])}）")
        else:
            why_lines.append('已公开时段没有交集' if known else '空档信息不全，时间待确认')
        if load:
            why_lines.append('按待处理邀请负载调整了排序')

        linked_res: Optional[LinkedResource] = None
        if intent.scene == SceneType.badminton:
            if live_badminton:
                linked_res = live_badminton[0]
            elif cand.linked_badminton_match_id in SANDBOX_BADMINTON_MATCHES:
                linked_res = SANDBOX_BADMINTON_MATCHES[cand.linked_badminton_match_id]
        elif intent.scene == SceneType.study:
            if live_wiki:
                linked_res = live_wiki[0]
            elif cand.linked_wiki_topic in SANDBOX_WIKI_PACKS:
                linked_res = SANDBOX_WIKI_PACKS[cand.linked_wiki_topic]

        dialogue = _build_agent_dialogue(intent, cand, slot_label, midpoint, sc["relation_type"]) if cand.is_sandbox else []

        results.append(
            MatchRecommendation(
                candidate=cand,
                semantic_similarity=round(signal.similarity, 3) if signal and final_overall > 0 else None,
                overall_score=final_overall,
                score_a_to_b=sc["score_a_to_b"],
                score_b_to_a=sc["score_b_to_a"],
                harmony_score=sc["harmony_score"],
                nsw_adjusted_score=nsw_score,
                baseline_cosine=sc["baseline_cosine"],
                relation_type=sc["relation_type"],
                latency_ms=sc["latency_ms"],
                common_slots=[SLOT_LABELS.get(s, s) for s in common[:3]],
                recommended_slot_label=slot_label,
                midpoint_location=midpoint,
                midpoint_note=midpoint_note,
                why_match=why_lines,
                friction_warning=sc["friction_warning"],
                agent_dialogue=dialogue,
                linked_resource=linked_res,
            )
        )

    total_ms = round((time.perf_counter() - t_start) * 1000.0, 3)

    funnel_stats = {
        'semantic_pairs': len(evidence),
        'reranked_pairs': sum(s.relevance is not None for s in evidence.values()),
        "total_pool": len(candidates),
        "scene_candidates": len(scene_pool),
        "time_feasible": time_feasible_count,
        "recommended_count": len(results),
        "inference_total_ms": total_ms,
        "avg_pair_ms": round(total_ms / max(1, len(scene_pool)), 2),
        "privacy_mode": "仅比对选定空档与公开时段",
    }
    return funnel_stats, results


def compare_single_pair(req: ComparePairRequest) -> ComparePairResponse:
    sc = score_bilateral_pair(
        scene=req.scene,
        a_offer=req.a_offer,
        a_seek=req.a_seek,
        a_bound=req.a_boundary,
        a_commit=req.a_commitment,
        a_social=req.a_social,
        b_offer=req.b_offer,
        b_seek=req.b_seek,
        b_bound=req.b_boundary,
        b_commit=req.b_commitment,
        b_social=req.b_social,
    )
    cos = sc["baseline_cosine"]
    slm = sc["overall_score"]

    if cos >= 0.70:
        cos_verdict = "误判为高相似推荐" if slm < 0.50 else "判定为匹配"
    elif cos <= 0.52:
        cos_verdict = "漏召回（误判为不匹配）" if slm >= 0.75 else "判定为不匹配"
    else:
        cos_verdict = "边界模糊（难以区分互补与冲突）"

    if slm >= 0.78:
        slm_verdict = f"强烈推荐成局 · {sc['relation_type']}"
    elif slm >= 0.55:
        slm_verdict = f"谨慎推荐 · 需对齐边界"
    else:
        slm_verdict = f"果断拦截 · {sc['relation_type']}"

    explanation = (
        f"普通向量余弦相似度只衡量文本表层重合度（{int(cos*100)}%），无法区分「同角色撞车」与「异质供需互补」；"
        f"Matchust 分别计算需求覆盖率 A→B={int(sc['score_a_to_b']*100)}%、"
        f"B→A={int(sc['score_b_to_a']*100)}% 与边界融洽度 {int(sc['harmony_score']*100)}%，"
        f"本次评分耗时 {sc['latency_ms']} ms，规则判定为「{sc['relation_type']}」。"
    )

    return ComparePairResponse(
        baseline_cosine=cos,
        baseline_verdict=cos_verdict,
        slm_overall=slm,
        slm_a_to_b=sc["score_a_to_b"],
        slm_b_to_a=sc["score_b_to_a"],
        slm_harmony=sc["harmony_score"],
        slm_relation_type=sc["relation_type"],
        slm_verdict=slm_verdict,
        slm_latency_ms=sc["latency_ms"],
        teacher_llm_estimated_ms=4380.0,
        explanation=explanation,
        key_signals=sc["signals"] + [sc["friction_warning"]],
    )


def _gini(values: List[float]) -> float:
    if not values or sum(values) == 0:
        return 0.0
    arr = np.sort(np.array(values, dtype=float))
    n = len(arr)
    idx = np.arange(1, n + 1)
    return float(np.sum((2 * idx - n - 1) * arr) / (n * np.sum(arr)))


def simulate_hackathon_plaza(req: PlazaSimRequest) -> PlazaSimResponse:
    """
    Simulates a Bingyan Hackathon-style team formation plaza with N students:
    - Strategy 1: Greedy Single-Invite Blocking (replicates hack.bingyan.net/team Rule 02:
      popular UI/Frontend students get locked by a single invite while others pile up and stay stranded!)
    - Strategy 2: Matchust-SLM Bilateral Matrix + Nash Social Welfare (NSW) Capacity-Aware Global Matching
    """
    rng = random.Random(req.seed)
    n = req.num_students
    roles = ["后端/算法", "前端/React", "UI/设计", "产品/全栈"]
    # Realistic HUST hackathon distribution: heavy on backend, scarce on UI/design!
    role_weights = [0.46, 0.24, 0.14, 0.16]

    students = []
    num_popular = max(2, int(n * req.popular_ratio))
    for i in range(n):
        role = rng.choices(roles, weights=role_weights, k=1)[0]
        is_pop = i < num_popular
        commit = rng.choices([1, 2, 3, 4], weights=[0.1, 0.2, 0.4, 0.3], k=1)[0]
        students.append({"id": i, "role": role, "popular": is_pop, "commit": commit})

    # Build true bilateral compatibility matrix W[i][j] (symmetric for undirected pair formation)
    W = np.zeros((n, n), dtype=float)
    for i in range(n):
        for j in range(i + 1, n):
            ri, rj = students[i]["role"], students[j]["role"]
            # Complementary roles have much higher bilateral synergy
            if ri != rj:
                base = 0.86 if ({ri, rj} & {"UI/设计", "前端/React"} and {ri, rj} & {"后端/算法", "产品/全栈"}) else 0.76
            else:
                base = 0.32  # Same role overlap penalty
            commit_pen = 1.0 - 0.16 * abs(students[i]["commit"] - students[j]["commit"])
            noise = rng.uniform(-0.06, 0.06)
            w = max(0.05, min(0.98, base * commit_pen + noise))
            W[i, j] = W[j, i] = w

    # --- Strategy 1: Greedy + Single-Invite Blocking (hack.bingyan.net/team mechanism) ---
    t_g = time.perf_counter()
    exposure_g = [0.0] * n
    matched_g: Set[int] = set()
    blocked_invites = 0
    edges_g: List[PlazaEdge] = []

    # Everyone greedily targets the most popular / visually attractive complementary candidates
    pending_lock: Dict[int, int] = {}  # target_id -> sender_id (Rule 02: locked after 1 invite!)
    for round_idx in range(3):
        order = list(range(n))
        rng.shuffle(order)
        for u in order:
            if u in matched_g:
                continue
            # Rank targets by apparent attractiveness (heavily biased toward popular profiles)
            cands = []
            for v in range(n):
                if v == u or v in matched_g:
                    continue
                apparent = W[u, v] + (0.28 if students[v]["popular"] else 0.0)
                if apparent > 0.58:
                    cands.append((apparent, v))
            cands.sort(reverse=True)
            if not cands:
                continue
            target = cands[0][1]
            exposure_g[target] += 1.0
            if target in pending_lock:
                # Blocked! Rule 02 prevents target from receiving another invite!
                blocked_invites += 1
                continue
            pending_lock[target] = u

        # Resolve pending locks (popular targets reject suboptimal senders, leaving senders stranded)
        for target, sender in list(pending_lock.items()):
            if target in matched_g or sender in matched_g:
                continue
            accept_threshold = 0.80 if students[target]["popular"] else 0.62
            if W[sender, target] >= accept_threshold:
                matched_g.add(sender)
                matched_g.add(target)
                edges_g.append(
                    PlazaEdge(
                        source_id=sender,
                        target_id=target,
                        source_role=students[sender]["role"],
                        target_role=students[target]["role"],
                        weight=round(float(W[sender, target]), 3),
                    )
                )
        pending_lock.clear()

    greedy_ms = round((time.perf_counter() - t_g) * 1000.0, 3)
    matched_cnt_g = len(matched_g)
    avg_q_g = round(sum(e.weight for e in edges_g) / max(1, len(edges_g)), 4)

    # --- Strategy 2: Matchust-SLM Bilateral Matrix + NSW Fair Global Allocation ---
    # Iterative Nash Social Welfare marginal-gain matching:
    # prioritizes pairs that maximize log-utility gain for underserved/long-tail students while preserving high W[i,j]
    t_n = time.perf_counter()
    exposure_n = [1.0] * n
    matched_n: Set[int] = set()
    edges_n: List[PlazaEdge] = []

    # Candidate edge list above quality floor, weighted by degree scarcity (NSW fairness boost for stranded-risk nodes)
    degree_sum = np.sum(W > 0.58, axis=1) + 1.0
    scored_edges = []
    for i in range(n):
        for j in range(i + 1, n):
            w = float(W[i, j])
            if w >= 0.56:
                # NSW marginal boost: higher priority for nodes with fewer feasible partners
                scarcity_boost = (1.0 / math.log2(degree_sum[i] + 1.5)) + (1.0 / math.log2(degree_sum[j] + 1.5))
                nsw_priority = w * (1.0 + 0.35 * scarcity_boost)
                scored_edges.append((nsw_priority, w, i, j))
    scored_edges.sort(reverse=True)

    for _, w, i, j in scored_edges:
        if i not in matched_n and j not in matched_n:
            matched_n.add(i)
            matched_n.add(j)
            exposure_n[i] += 1.0
            exposure_n[j] += 1.0
            edges_n.append(
                PlazaEdge(
                    source_id=i,
                    target_id=j,
                    source_role=students[i]["role"],
                    target_role=students[j]["role"],
                    weight=round(w, 3),
                )
            )

    nsw_ms = round((time.perf_counter() - t_n) * 1000.0, 3)
    matched_cnt_n = len(matched_n)
    avg_q_n = round(sum(e.weight for e in edges_n) / max(1, len(edges_n)), 4)

    greedy_metrics = PlazaStrategyMetrics(
        strategy_name="传统单邀锁死模式 (复现黑客松组队广场)",
        matched_users=matched_cnt_g,
        stranded_users=n - matched_cnt_g,
        match_rate=round(matched_cnt_g / n, 4),
        avg_pair_quality=avg_q_g,
        exposure_gini=round(_gini(exposure_g), 4),
        blocked_invites=blocked_invites,
        compute_time_ms=greedy_ms,
        sample_edges=edges_g[:18],
    )
    nsw_metrics = PlazaStrategyMetrics(
        strategy_name="互惠权重与稀缺度优先分配",
        matched_users=matched_cnt_n,
        stranded_users=n - matched_cnt_n,
        match_rate=round(matched_cnt_n / n, 4),
        avg_pair_quality=avg_q_n,
        exposure_gini=round(_gini(exposure_n), 4),
        blocked_invites=0,
        compute_time_ms=nsw_ms,
        sample_edges=edges_n[:18],
    )

    lift = round((nsw_metrics.match_rate - greedy_metrics.match_rate) * 100, 1)
    summary = (
        f"本轮使用 {n} 名合成学生。单邀策略产生 {blocked_invites} 次邀请阻塞，"
        f"有 {greedy_metrics.stranded_users} 人落单。稀缺度优先策略有 {nsw_metrics.stranded_users} 人落单，"
        f"成局率差值为 {lift:+.1f} 个百分点。"
    )

    return PlazaSimResponse(
        num_students=n,
        greedy_blocking=greedy_metrics,
        matchust_nsw=nsw_metrics,
        improvement_summary=summary,
    )
