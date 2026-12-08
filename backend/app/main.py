from __future__ import annotations

import datetime as dt
import os
import uuid
from contextlib import asynccontextmanager
from typing import Dict, List

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app import db
from app.data.hust_sandbox import DEFAULT_USER_FREE_SLOTS, SLOT_LABELS
from app.integrations.bingyan_client import BingyanClient
from app.llm_client import generate_partner_reply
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
    ChatMessage,
    CheckInRequest,
    ComparePairRequest,
    ComparePairResponse,
    ContractTicket,
    CreateContractRequest,
    CreatePostRequest,
    CreatePostResponse,
    FeedbackRequest,
    ParseIntentRequest,
    ParseIntentResponse,
    PlazaSimRequest,
    PlazaSimResponse,
    RecommendResponse,
    SceneType,
    SendMessageRequest,
    UserIntent,
)

load_dotenv()

bingyan_client = BingyanClient()


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    env_key = os.getenv("BINGYAN_API_KEY", "").strip()
    if env_key:
        await bingyan_client.connect_and_sync(env_key)
    yield


app = FastAPI(
    title="Matchust API",
    description="Matchust — 华科零负担双向配对小模型与校园搭子全链路闭环平台",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
async def health() -> Dict[str, str]:
    return {
        "status": "ok",
        "service": "Matchust",
        "storage": "SQLite (matchust.db)",
        "model": os.getenv("MATCHUST_SLM_PATH") or "Matchust-SLM-v1.0 (Reciprocal Cross-Attention + NSW)",
    }


@app.get("/api/slots")
async def get_slot_catalog() -> Dict:
    return {
        "slot_labels": SLOT_LABELS,
        "default_free_slots": bingyan_client.cached_free_slots or DEFAULT_USER_FREE_SLOTS,
    }


@app.get("/api/plaza", response_model=List[CandidateProfile])
async def list_plaza_posts() -> List[CandidateProfile]:
    return db.list_candidates()


@app.post("/api/plaza", response_model=CreatePostResponse)
async def create_plaza_post(req: CreatePostRequest) -> CreatePostResponse:
    """
    Closes the Publish -> Instant Match loop:
    Persists the new buddy post in SQLite AND immediately runs Matchust-SLM
    against the existing pool to return Top-3 reciprocal peers for the poster!
    """
    parsed = parse_natural_intent(req.headline, req.scene)
    free_slots = req.free_slots or list(bingyan_client.cached_free_slots or DEFAULT_USER_FREE_SLOTS)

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
        is_sandbox=False,
        headline=req.headline.strip(),
        offer_tags=req.offer_tags or parsed.offer_tags,
        seek_tags=req.seek_tags or parsed.seek_tags,
        boundary_tags=req.boundary_tags or parsed.boundary_tags,
        free_slots=free_slots,
        commitment_level=req.commitment_level or parsed.commitment_level,
        social_style=req.social_style or parsed.social_style,
        reliability_score=1.0,
        popularity_load=1,
    )
    db.insert_candidate(new_cand)

    # Immediately match the newly published intent against other peers in the pool!
    others = [c for c in db.list_candidates() if c.id != new_cand.id]
    poster_intent = UserIntent(
        scene=new_cand.scene,
        raw_query=new_cand.headline,
        offer_tags=new_cand.offer_tags,
        seek_tags=new_cand.seek_tags,
        boundary_tags=new_cand.boundary_tags,
        campus=new_cand.campus,
        major_group=new_cand.major_group,
        free_slots=new_cand.free_slots,
        commitment_level=new_cand.commitment_level,
        social_style=new_cand.social_style,
    )
    _, recs = recommend_candidates(
        intent=poster_intent,
        candidates=others,
        live_badminton=bingyan_client.live_badminton_matches if bingyan_client.is_connected else None,
        live_wiki=bingyan_client.live_wiki_packs if bingyan_client.is_connected else None,
    )
    return CreatePostResponse(post=new_cand, instant_matches=recs[:3])


@app.post("/api/intent/parse", response_model=ParseIntentResponse)
async def api_parse_intent(req: ParseIntentRequest) -> ParseIntentResponse:
    return parse_natural_intent(req.text, req.scene_hint)


@app.post("/api/match/recommend", response_model=RecommendResponse)
async def api_recommend(intent: UserIntent) -> RecommendResponse:
    if not intent.free_slots:
        intent.free_slots = list(bingyan_client.cached_free_slots or DEFAULT_USER_FREE_SLOTS)

    pool = db.list_candidates()
    funnel_stats, recs = recommend_candidates(
        intent=intent,
        candidates=pool,
        live_badminton=bingyan_client.live_badminton_matches if bingyan_client.is_connected else None,
        live_wiki=bingyan_client.live_wiki_packs if bingyan_client.is_connected else None,
    )
    return RecommendResponse(
        funnel_stats=funnel_stats,
        model_name="Matchust-Reciprocal-SLM + NSW Fair Allocator",
        recommendations=recs,
    )


@app.get("/api/contracts", response_model=List[ContractTicket])
async def list_contracts() -> List[ContractTicket]:
    return db.list_contracts()


@app.post("/api/contracts", response_model=ContractTicket)
async def create_contract(req: CreateContractRequest) -> ContractTicket:
    cand = db.get_candidate(req.candidate_id)
    if cand is None:
        raise HTTPException(status_code=404, detail="未找到该搭子候选人")

    merged_boundaries = list(dict.fromkeys(req.user_intent.boundary_tags + cand.boundary_tags))[:4]
    if "事完即散" not in merged_boundaries:
        merged_boundaries.append("事完即散")

    icebreaker_map = {
        SceneType.team: "双方技能与目标已对齐，建议先花 10 分钟确认分工与代码仓库。",
        SceneType.badminton: f"同水平运动局已确认，开打前 10 分钟在{req.midpoint_location}碰面，场地费 AA。",
        SceneType.study: "静音番茄钟自习约定生效，到馆各自落座刷题，中场可对 5 分钟真题答案。",
        SceneType.casual: f"单次轻约定已确认，{req.midpoint_location}准时碰面，消费 AA、事完即散。",
    }

    now_hhmm = dt.datetime.now().strftime("%H:%M")
    contract_id = f"ct-{uuid.uuid4().hex[:8]}"
    ticket_code = f"MH-{dt.date.today().strftime('%m%d')}-{uuid.uuid4().hex[:4].upper()}"

    ticket = ContractTicket(
        id=contract_id,
        ticket_code=ticket_code,
        candidate_id=cand.id,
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
        created_at=now_hhmm,
        auto_archive_hint="单次轻约定 · 活动结束 2 小时后临时沟通窗自动锁定归档",
        linked_resource=req.linked_resource,
        messages=[],
    )
    db.save_contract(ticket)

    # Persist user's contextual opener message AND generate realistic immediate partner response
    opener_text = (req.initial_message or "").strip() or (
        f"你好！看到我们的{req.slot_label.split(' ')[0]}空档重合，方便在{req.midpoint_location.split(' ')[0]}见吗？"
    )
    m_user = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="me",
        content=opener_text,
        created_at=now_hhmm,
    )
    db.add_message(contract_id, m_user)

    reply_text = await generate_partner_reply(ticket, cand, [m_user], opener_text)
    m_partner = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="partner",
        content=reply_text,
        created_at=now_hhmm,
    )
    db.add_message(contract_id, m_partner)

    fresh = db.get_contract(contract_id)
    assert fresh is not None
    return fresh


@app.post("/api/contracts/{contract_id}/messages", response_model=ContractTicket)
async def send_contract_message(contract_id: str, req: SendMessageRequest) -> ContractTicket:
    ticket = db.get_contract(contract_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="约定不存在")
    if ticket.status == "archived":
        raise HTTPException(status_code=400, detail="本次单次约定已归档，临时聊天窗已自动关闭")

    text = req.content.strip()
    if not text:
        return ticket

    now_hhmm = dt.datetime.now().strftime("%H:%M")
    m_user = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="me",
        content=text,
        created_at=now_hhmm,
    )
    db.add_message(contract_id, m_user)

    cand = db.get_candidate(ticket.candidate_id) if ticket.candidate_id else None
    reply_text = await generate_partner_reply(ticket, cand, ticket.messages + [m_user], text)
    m_partner = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="partner",
        content=reply_text,
        created_at=now_hhmm,
    )
    db.add_message(contract_id, m_partner)

    fresh = db.get_contract(contract_id)
    assert fresh is not None
    return fresh


@app.post("/api/contracts/{contract_id}/checkin", response_model=ContractTicket)
async def checkin_contract(contract_id: str, req: CheckInRequest) -> ContractTicket:
    """
    On-site meetup passphrase verification (#XXXX).
    Marks the meetup as checked-in so post-session reliability feedback can be recorded.
    """
    ticket = db.get_contract(contract_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="约定不存在")

    expected_pin = ticket.ticket_code[-4:].upper()
    entered = req.pass_pin.strip().lstrip("#").upper()
    if entered != expected_pin:
        raise HTTPException(status_code=400, detail=f"碰面暗号不匹配，请核对票券右上角 4 位暗号 #{expected_pin}")

    now_hhmm = dt.datetime.now().strftime("%H:%M")
    ticket.checked_in = True
    ticket.checked_in_at = now_hhmm
    ticket.status = "checked_in"
    db.save_contract(ticket)

    db.add_message(
        contract_id,
        ChatMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            sender="system",
            content=f"双方已于 {now_hhmm} 通过暗号 #{expected_pin} 完成现场碰面签到，祝本次合作/活动愉快！",
            created_at=now_hhmm,
        ),
    )
    fresh = db.get_contract(contract_id)
    assert fresh is not None
    return fresh


@app.post("/api/contracts/{contract_id}/feedback", response_model=ContractTicket)
async def submit_contract_feedback(contract_id: str, req: FeedbackRequest) -> ContractTicket:
    """
    Closes the reliability reputation loop:
    Updates the partner's reliability_score in SQLite, cancels any pending push notification,
    and gracefully archives the one-off contract & ephemeral chat!
    """
    ticket = db.get_contract(contract_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="约定不存在")

    ticket.feedback_rating = req.rating
    ticket.feedback_tags = req.tags
    ticket.status = "archived"
    db.save_contract(ticket)

    if ticket.candidate_id:
        delta = 0.015 if req.rating >= 4 else (-0.04 if req.rating <= 2 else 0.0)
        db.bump_candidate_reliability(ticket.candidate_id, delta)

    if ticket.push_scheduled and ticket.push_notification_id:
        await bingyan_client.cancel_push_notification(ticket.push_notification_id)

    db.add_message(
        contract_id,
        ChatMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            sender="system",
            content=f"本次单次约定已圆满完结并归档（履约评价已匿名计入信用分，临时聊天窗已关闭）。",
            created_at=dt.datetime.now().strftime("%H:%M"),
        ),
    )
    fresh = db.get_contract(contract_id)
    assert fresh is not None
    return fresh


@app.post("/api/contracts/{contract_id}/push")
async def schedule_contract_push(contract_id: str) -> Dict:
    ticket = db.get_contract(contract_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="约定不存在")

    ok, nid, msg = await bingyan_client.schedule_push_notification(
        title=f"Matchust 赴约提醒 · 暗号 #{ticket.ticket_code[-4:]}",
        content=f"你与「{ticket.partner_alias}」的局将于 {ticket.slot_label} 在 {ticket.location} 开始，准时不鸽！",
        delay_minutes=1,
    )
    ticket.push_scheduled = ok
    ticket.push_notification_id = nid
    ticket.push_preview = msg
    db.save_contract(ticket)
    return {"ok": ok, "notification_id": nid, "message": msg, "ticket": ticket}


@app.post("/api/contracts/{contract_id}/badminton-apply")
async def apply_contract_badminton(contract_id: str) -> Dict:
    ticket = db.get_contract(contract_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="约定不存在")
    match_id = ticket.linked_resource.id if ticket.linked_resource else "bm-101"
    ok, msg = await bingyan_client.apply_badminton_match(match_id)
    if ok:
        ticket.badminton_applied = True
        db.save_contract(ticket)
    return {"ok": ok, "message": msg, "ticket": ticket}


@app.delete("/api/contracts/{contract_id}")
async def archive_contract(contract_id: str) -> Dict:
    ticket = db.get_contract(contract_id)
    if ticket is None:
        raise HTTPException(status_code=404, detail="约定不存在")
    if ticket.push_scheduled and ticket.push_notification_id:
        await bingyan_client.cancel_push_notification(ticket.push_notification_id)
    ticket.status = "archived"
    db.save_contract(ticket)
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
            else "当前为体验空档（绑定 open.bingyan.net API Key 即刻同步真实课表）"
        ),
        completed_courses_count=bingyan_client.completed_courses_count,
        completed_courses_sample=bingyan_client.completed_courses_sample,
        live_badminton_count=len(bingyan_client.live_badminton_matches),
        live_wiki_count=len(bingyan_client.live_wiki_packs),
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
        completed_courses_sample=bingyan_client.completed_courses_sample,
        live_badminton_count=len(bingyan_client.live_badminton_matches),
        live_wiki_count=len(bingyan_client.live_wiki_packs),
        error=err,
    )


@app.post("/api/bingyan/disconnect", response_model=BingyanStatusResponse)
async def api_bingyan_disconnect() -> BingyanStatusResponse:
    bingyan_client.disconnect()
    return await api_bingyan_status()
