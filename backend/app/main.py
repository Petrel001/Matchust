from __future__ import annotations

import datetime as dt
import os
import uuid
from typing import Dict, List

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.data.hust_sandbox import DEFAULT_USER_FREE_SLOTS, SANDBOX_CANDIDATES, SLOT_LABELS
from app.integrations.bingyan_client import BingyanClient
from app.matcher.slm_engine import (
    compare_single_pair,
    parse_natural_intent,
    recommend_candidates,
    simulate_hackathon_plaza,
)
from app.schemas import (
    BingyanConnectRequest,
    BingyanStatusResponse,
    CandidateProfile,
    ComparePairRequest,
    ComparePairResponse,
    ContractTicket,
    CreateContractRequest,
    CreatePostRequest,
    ParseIntentRequest,
    ParseIntentResponse,
    PlazaSimRequest,
    PlazaSimResponse,
    RecommendResponse,
    SceneType,
    UserIntent,
)

load_dotenv()

app = FastAPI(
    title="Matchust API",
    description="Matchust — 华科零负担双向配对小模型与校园搭子撮合平台",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

bingyan_client = BingyanClient()
candidate_pool: List[CandidateProfile] = list(SANDBOX_CANDIDATES)
contracts_store: List[ContractTicket] = []


@app.get("/api/health")
async def health() -> Dict[str, str]:
    return {
        "status": "ok",
        "service": "Matchust",
        "model": os.getenv("MATCHUST_SLM_PATH") or "Matchust-SLM-v0.1 (Reciprocal Cross-Attention + NSW)",
    }


@app.get("/api/slots")
async def get_slot_catalog() -> Dict:
    return {
        "slot_labels": SLOT_LABELS,
        "default_free_slots": bingyan_client.cached_free_slots or DEFAULT_USER_FREE_SLOTS,
    }


@app.get("/api/plaza", response_model=List[CandidateProfile])
async def list_plaza_posts() -> List[CandidateProfile]:
    return candidate_pool


@app.post("/api/plaza", response_model=CandidateProfile)
async def create_plaza_post(req: CreatePostRequest) -> CandidateProfile:
    parsed = parse_natural_intent(req.headline, req.scene)
    new_cand = CandidateProfile(
        id=f"cand-user-{uuid.uuid4().hex[:6]}",
        alias=req.alias.strip() or "匿名华科同学",
        avatar_seed=uuid.uuid4().hex[:4],
        avatar_color="#156A54",
        scene=req.scene,
        campus=req.campus,
        major_group=req.major_group,
        grade=req.grade,
        verified_bingyan=bingyan_client.is_connected,
        is_sandbox=not bingyan_client.is_connected,
        headline=req.headline.strip(),
        offer_tags=req.offer_tags or parsed.offer_tags,
        seek_tags=req.seek_tags or parsed.seek_tags,
        boundary_tags=req.boundary_tags or parsed.boundary_tags,
        free_slots=req.free_slots or list(bingyan_client.cached_free_slots or DEFAULT_USER_FREE_SLOTS),
        commitment_level=req.commitment_level or parsed.commitment_level,
        social_style=req.social_style or parsed.social_style,
        reliability_score=1.0,
        popularity_load=1,
    )
    candidate_pool.insert(0, new_cand)
    return new_cand


@app.post("/api/intent/parse", response_model=ParseIntentResponse)
async def api_parse_intent(req: ParseIntentRequest) -> ParseIntentResponse:
    return parse_natural_intent(req.text, req.scene_hint)


@app.post("/api/match/recommend", response_model=RecommendResponse)
async def api_recommend(intent: UserIntent) -> RecommendResponse:
    if not intent.free_slots:
        intent.free_slots = list(bingyan_client.cached_free_slots or DEFAULT_USER_FREE_SLOTS)

    funnel_stats, recs = recommend_candidates(
        intent=intent,
        candidates=candidate_pool,
        live_badminton=bingyan_client.live_badminton_matches if bingyan_client.is_connected else None,
    )
    return RecommendResponse(
        funnel_stats=funnel_stats,
        model_name="Matchust-Reciprocal-SLM + NSW Fair Allocator",
        recommendations=recs,
    )


@app.get("/api/contracts", response_model=List[ContractTicket])
async def list_contracts() -> List[ContractTicket]:
    return contracts_store


@app.post("/api/contracts", response_model=ContractTicket)
async def create_contract(req: CreateContractRequest) -> ContractTicket:
    cand = next((c for c in candidate_pool if c.id == req.candidate_id), None)
    if cand is None:
        raise HTTPException(status_code=404, detail="未找到该搭子候选人")

    # Build crisp, zero-awkwardness boundary covenant & icebreaker
    merged_boundaries = list(dict.fromkeys(req.user_intent.boundary_tags + cand.boundary_tags))[:4]
    if "事完即散" not in merged_boundaries:
        merged_boundaries.append("事完即散（活动结束 2h 自动归档）")

    icebreaker_map = {
        SceneType.team: f"已通过 Matchust 双向对齐技能分工：建议先花 10 分钟确认 Git 仓库与前后端接口字段，开干！",
        SceneType.badminton: f"同水平养生局已锁定！开打前 10 分钟在{req.midpoint_location}门口碰头，AA 球费、准时不鸽。",
        SceneType.study: f"静音番茄钟自习契约生效！到馆直接坐下刷题，中场休息可花 5 分钟核对 1037wiki 同科重点。",
        SceneType.casual: f"轻搭子单次局已确认！{req.midpoint_location}准时碰面，轻松消费 AA、结束自然归档无负担。",
    }

    ticket = ContractTicket(
        id=f"ct-{uuid.uuid4().hex[:8]}",
        ticket_code=f"MH-{dt.date.today().strftime('%m%d')}-{uuid.uuid4().hex[:4].upper()}",
        scene=cand.scene,
        partner_alias=cand.alias,
        partner_avatar_color=cand.avatar_color,
        partner_campus=cand.campus.value,
        partner_major=f"{cand.major_group} · {cand.grade}",
        verified_bingyan=cand.verified_bingyan,
        slot_label=req.slot_label,
        location=req.midpoint_location,
        overall_score=req.overall_score,
        relation_type=req.relation_type,
        boundary_agreements=merged_boundaries,
        icebreaker=icebreaker_map[cand.scene],
        status="confirmed",
        created_at=dt.datetime.now().strftime("%H:%M"),
        auto_archive_hint="单次轻契约 · 活动结束 2 小时后自动完结归档，不留社交包袱",
        linked_resource=req.linked_resource,
    )
    contracts_store.insert(0, ticket)
    return ticket


@app.post("/api/contracts/{contract_id}/push")
async def schedule_contract_push(contract_id: str) -> Dict:
    ticket = next((t for t in contracts_store if t.id == contract_id), None)
    if ticket is None:
        raise HTTPException(status_code=404, detail="契约不存在")

    ok, nid, msg = await bingyan_client.schedule_push_notification(
        title=f"Matchust 搭子赴约提醒 · {ticket.ticket_code}",
        content=f"你与「{ticket.partner_alias}」的局将于 {ticket.slot_label} 在 {ticket.location} 开始，准时不鸽！",
        delay_minutes=1,
    )
    ticket.push_scheduled = ok
    ticket.push_notification_id = nid
    ticket.push_preview = msg
    return {"ok": ok, "notification_id": nid, "message": msg, "ticket": ticket}


@app.post("/api/contracts/{contract_id}/badminton-apply")
async def apply_contract_badminton(contract_id: str) -> Dict:
    ticket = next((t for t in contracts_store if t.id == contract_id), None)
    if ticket is None:
        raise HTTPException(status_code=404, detail="契约不存在")
    match_id = ticket.linked_resource.id if ticket.linked_resource else "bm-101"
    ok, msg = await bingyan_client.apply_badminton_match(match_id)
    if ok:
        ticket.badminton_applied = True
    return {"ok": ok, "message": msg, "ticket": ticket}


@app.delete("/api/contracts/{contract_id}")
async def archive_contract(contract_id: str) -> Dict:
    ticket = next((t for t in contracts_store if t.id == contract_id), None)
    if ticket is None:
        raise HTTPException(status_code=404, detail="契约不存在")
    ticket.status = "archived"
    return {"ok": True, "ticket": ticket}


@app.post("/api/lab/compare-pair", response_model=ComparePairResponse)
async def api_compare_pair(req: ComparePairRequest) -> ComparePairResponse:
    return compare_single_pair(req)


@app.post("/api/lab/simulate-plaza", response_model=PlazaSimResponse)
async def api_simulate_plaza(req: PlazaSimRequest) -> PlazaSimResponse:
    return simulate_hackathon_plaza(req)


@app.get("/api/bingyan/status", response_model=BingyanStatusResponse)
async def api_bingyan_status() -> BingyanStatusResponse:
    return BingyanStatusResponse(
        connected=bingyan_client.is_connected,
        mode="live" if bingyan_client.is_connected else "sandbox",
        profile=bingyan_client.cached_profile,
        free_slots=bingyan_client.cached_free_slots,
        free_slots_note=(
            "已从真实 Hustoday 课表提取零知识空窗掩码（原始课程与教室已即刻丢弃）"
            if bingyan_client.is_connected
            else "当前为华科沙盒演示空窗（接入 open.bingyan.net API Key 即刻同步真实课表）"
        ),
        completed_courses_count=bingyan_client.completed_courses_count,
        live_badminton_count=len(bingyan_client.live_badminton_matches),
    )


@app.post("/api/bingyan/connect", response_model=BingyanStatusResponse)
async def api_bingyan_connect(req: BingyanConnectRequest) -> BingyanStatusResponse:
    ok, err = await bingyan_client.connect_and_sync(req.api_key)
    return BingyanStatusResponse(
        connected=ok,
        mode="live" if ok else "sandbox",
        profile=bingyan_client.cached_profile,
        free_slots=bingyan_client.cached_free_slots,
        free_slots_note=(
            "已成功同步你的真实 Hustoday 课表空窗掩码（不留存具体课程隐私）"
            if ok
            else "连接失败，已保持在沙盒演示模式"
        ),
        completed_courses_count=bingyan_client.completed_courses_count,
        live_badminton_count=len(bingyan_client.live_badminton_matches),
        error=err,
    )


@app.post("/api/bingyan/disconnect", response_model=BingyanStatusResponse)
async def api_bingyan_disconnect() -> BingyanStatusResponse:
    bingyan_client.disconnect()
    return await api_bingyan_status()
