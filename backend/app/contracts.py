import datetime as dt
import uuid
from typing import Dict, List

from fastapi import APIRouter, HTTPException

from app import db
from app.bingyan import connection
from app.llm_client import generate_partner_reply
from app.profiles import Owner
from app.schemas import (
    ChatMessage, CheckInRequest, ContractTicket, CreateContractRequest,
    FeedbackRequest, InviteDecision, SceneType, SendMessageRequest,
)

router = APIRouter(prefix='/api/contracts')


def visible_ticket(contract_id: str, owner: str | None) -> ContractTicket:
    ticket = db.get_contract(contract_id, owner)
    if ticket is None:
        raise HTTPException(404, '约定不存在')
    return ticket


def active_ticket(contract_id: str, owner: str | None) -> ContractTicket:
    ticket = visible_ticket(contract_id, owner)
    if ticket.status in ('pending', 'declined', 'withdrawn'):
        raise HTTPException(409, '邀请尚未成局或已结束')
    return ticket


@router.post('/{contract_id}/decision')
def respond(contract_id: str, req: InviteDecision, owner: Owner) -> ContractTicket:
    ticket = visible_ticket(contract_id, owner)
    expected = 'outgoing' if req.action == 'withdraw' else 'incoming'
    if ticket.direction != expected:
        raise HTTPException(403, '当前名片无法执行此操作')
    status = {'accept': 'confirmed', 'decline': 'declined', 'withdraw': 'withdrawn'}[req.action]
    if not db.decide_invite(contract_id, status):
        raise HTTPException(409, '邀请状态已改变，请查看最新结果')
    return visible_ticket(contract_id, owner)


@router.get("", response_model=List[ContractTicket])
async def list_contracts(owner: Owner) -> List[ContractTicket]:
    return db.list_contracts(owner)


@router.post("", response_model=ContractTicket)
async def create_contract(req: CreateContractRequest, owner: Owner) -> ContractTicket:
    cand = db.get_candidate(req.candidate_id)
    if cand is None:
        raise HTTPException(status_code=404, detail="未找到该搭子候选人")
    profile = db.get_profile(owner) if owner else None
    if profile and cand.avatar_seed == profile.avatar.seed:
        raise HTTPException(status_code=409, detail="这是你自己发布的需求")

    recipient = cand.avatar.seed if cand.avatar and not cand.is_sandbox else None
    if recipient and not profile:
        raise HTTPException(401, '请先在「我的名片」注册，再邀请这位同学')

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
        status="pending" if recipient else "confirmed",
        created_at=now_hhmm,
        auto_archive_hint="评价或手动归档后，临时沟通窗会锁定",
        linked_resource=None if recipient else req.linked_resource,
        messages=[],
    )


    opener_text = (req.initial_message or "").strip() or (
        f"你好！看到我们的{req.slot_label.split(' ')[0]}空档重合，方便在{req.midpoint_location.split(' ')[0]}见吗？"
    )
    m_user = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="me",
        content=opener_text,
        created_at=now_hhmm,
    )
    if not db.save_contract(ticket, profile.avatar.seed if profile else None, recipient,
                            req.user_intent.campus.value, req.user_intent.major_group, m_user):
        raise HTTPException(409, '已邀请过这位同学，请到「我的约定」查看')
    if recipient:
        return visible_ticket(contract_id, owner)

    reply_text = await generate_partner_reply(ticket, cand, [m_user], opener_text)
    m_partner = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="partner",
        content=reply_text,
        created_at=now_hhmm,
    )
    db.add_message(contract_id, m_partner)

    fresh = visible_ticket(contract_id, owner)
    return fresh


@router.post("/{contract_id}/messages", response_model=ContractTicket)
async def send_contract_message(contract_id: str, req: SendMessageRequest, owner: Owner) -> ContractTicket:
    ticket = active_ticket(contract_id, owner)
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
    if ticket.direction == 'incoming':
        m_user.sender = 'partner'
    db.add_message(contract_id, m_user)

    if ticket.direction != 'demo':
        return visible_ticket(contract_id, owner)

    cand = db.get_candidate(ticket.candidate_id) if ticket.candidate_id else None
    reply_text = await generate_partner_reply(ticket, cand, ticket.messages + [m_user], text)
    m_partner = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="partner",
        content=reply_text,
        created_at=now_hhmm,
    )
    db.add_message(contract_id, m_partner)

    fresh = visible_ticket(contract_id, owner)
    return fresh


@router.post("/{contract_id}/checkin", response_model=ContractTicket)
async def checkin_contract(contract_id: str, req: CheckInRequest, owner: Owner) -> ContractTicket:
    """
    On-site meetup passphrase verification (#XXXX).
    Marks the meetup as checked-in so post-session reliability feedback can be recorded.
    """
    ticket = active_ticket(contract_id, owner)

    expected_pin = ticket.ticket_code[-4:].upper()
    entered = req.pass_pin.strip().lstrip("#").upper()
    if entered != expected_pin:
        raise HTTPException(status_code=400, detail="碰面暗号不匹配，请核对票券右上角的四位暗号")

    now_hhmm = dt.datetime.now().strftime("%H:%M")
    message = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="system",
        content=f"已于 {now_hhmm} 使用碰面暗号完成签到。",
        created_at=now_hhmm,
    )
    db.check_in_contract(contract_id, message)
    fresh = visible_ticket(contract_id, owner)
    if fresh.status != "checked_in":
        raise HTTPException(status_code=409, detail="此约定当前无法签到")
    return fresh


@router.post("/{contract_id}/feedback", response_model=ContractTicket)
async def submit_contract_feedback(contract_id: str, req: FeedbackRequest, owner: Owner) -> ContractTicket:
    """
    Closes the reliability reputation loop:
    Updates the partner's reliability_score in SQLite, cancels any pending push notification,
    and gracefully archives the one-off contract & ephemeral chat!
    """
    ticket = active_ticket(contract_id, owner)

    message = ChatMessage(
        id=f"msg-{uuid.uuid4().hex[:8]}",
        sender="system",
        content="已记录履约评价并归档，临时沟通窗已关闭。",
        created_at=dt.datetime.now().strftime("%H:%M"),
    )
    if ticket.direction == 'incoming':
        raise HTTPException(409, '由邀约人评价本次招募')
    recorded = db.record_contract_feedback(ticket, req.rating, req.tags, message)
    fresh = visible_ticket(contract_id, owner)
    if fresh.feedback_rating is None:
        raise HTTPException(status_code=409, detail="请先完成签到，再提交评价")
    if recorded and fresh.push_scheduled and fresh.push_notification_id:
        await connection(owner).cancel_push_notification(fresh.push_notification_id)
    return fresh


@router.post("/{contract_id}/push")
async def schedule_contract_push(contract_id: str, owner: Owner) -> Dict:
    ticket = active_ticket(contract_id, owner)
    if ticket.direction != 'demo':
        raise HTTPException(409, '双方约定暂不支持共享冰岩账号操作')
    if ticket.status == "archived":
        raise HTTPException(status_code=409, detail="约定已归档，无法设置提醒")
    if ticket.push_scheduled:
        return {"ok": True, "notification_id": ticket.push_notification_id, "message": ticket.push_preview, "ticket": ticket}

    ok, nid, msg = await connection(owner).schedule_push_notification(
        title=f"Matchust 赴约提醒 · 暗号 #{ticket.ticket_code[-4:]}",
        content=f"你与「{ticket.partner_alias}」的局将于 {ticket.slot_label} 在 {ticket.location} 开始，准时不鸽！",
        delay_minutes=1,
    )
    if not db.update_contract_push(contract_id, ok, nid, msg):
        if ok:
            await connection(owner).cancel_push_notification(nid)
        raise HTTPException(status_code=409, detail="约定已归档，无法设置提醒")
    return {"ok": ok, "notification_id": nid, "message": msg, "ticket": visible_ticket(contract_id, owner)}


@router.post("/{contract_id}/badminton-apply")
async def apply_contract_badminton(contract_id: str, owner: Owner) -> Dict:
    ticket = active_ticket(contract_id, owner)
    if ticket.direction != 'demo':
        raise HTTPException(409, '双方约定暂不支持共享冰岩账号操作')
    if ticket.status == "archived" or ticket.scene != SceneType.badminton:
        raise HTTPException(status_code=409, detail="此约定无法报名羽球活动")
    if not ticket.linked_resource or ticket.linked_resource.kind != "badminton":
        raise HTTPException(status_code=409, detail="此约定没有关联羽球活动")
    match_id = ticket.linked_resource.id
    ok, msg = await connection(owner).apply_badminton_match(match_id)
    if ok:
        db.mark_badminton_applied(contract_id)
    return {"ok": ok, "message": msg, "ticket": visible_ticket(contract_id, owner)}


@router.delete("/{contract_id}")
async def archive_contract(contract_id: str, owner: Owner) -> Dict:
    ticket = active_ticket(contract_id, owner)
    db.archive_contract(contract_id)
    ticket = visible_ticket(contract_id, owner)
    if ticket.push_scheduled and ticket.push_notification_id:
        await connection(owner).cancel_push_notification(ticket.push_notification_id)
    return {"ok": True, "ticket": ticket}
