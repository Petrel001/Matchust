from __future__ import annotations

import os
from typing import List, Optional

import httpx

from app.schemas import CandidateProfile, ChatMessage, ContractTicket, SceneType


def _llm_config() -> tuple[str, str, str]:
    base = os.getenv("LLM_BASE_URL", "").strip().rstrip("/")
    key = os.getenv("LLM_API_KEY", "").strip()
    model = os.getenv("LLM_MODEL", "gpt-4o-mini").strip()
    return base, key, model


async def generate_partner_reply(
    ticket: ContractTicket,
    candidate: Optional[CandidateProfile],
    history: List[ChatMessage],
    user_message: str,
) -> str:
    """
    Generates a natural, concise, boundary-respecting campus peer reply inside the ephemeral
    pre-meetup contract chat. Uses configured OpenAI-compatible LLM when available, falling back
    to realistic HUST scene-grounded responses seamlessly.
    """
    base, key, model = _llm_config()
    if os.getenv("MATCHUST_REMOTE_DEMO_CHAT") == "1" and base and key:
        sys_prompt = (
            f"你是华中科技大学学生「{ticket.partner_alias}」（{ticket.partner_major}，{ticket.partner_campus}）。"
            f"你和对方在 Matchust 上达成了一次纯粹非恋爱的单次搭子约定：{ticket.slot_label} 在 {ticket.location}，"
            f"约定边界：{'、'.join(ticket.boundary_agreements)}。"
            "请用自然、简洁、友好、有边界感的华科大学生口吻回复对方（1-2句话，不超过55字，不要油腻、不要表情包轰炸）。"
        )
        msgs = [{"role": "system", "content": sys_prompt}]
        for m in history[-6:]:
            role = "user" if m.sender == "me" else "assistant"
            msgs.append({"role": role, "content": m.content})
        msgs.append({"role": "user", "content": user_message})
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(
                    f"{base}/chat/completions",
                    headers={"Authorization": f"Bearer {key}"},
                    json={"model": model, "messages": msgs, "temperature": 0.7, "max_tokens": 100},
                )
                if resp.status_code == 200:
                    text = resp.json()["choices"][0]["message"]["content"].strip()
                    if text:
                        return text
        except Exception:
            pass

    # Deterministic, natural, scene-grounded campus responses
    low = user_message.lower()
    pin = ticket.ticket_code[-4:]
    loc = ticket.location.split("（")[0].split("/")[0].strip()

    if any(k in low for k in ["出发", "路上", "过去"]):
        return f"好嘞，我也准备从宿舍出发，大概 8 分钟到{loc}，路上不急，一会儿对暗号 #{pin}。"
    if any(k in low for k in ["到了", "在门口", "到门口", "我到"]):
        return f"收到！我也快到{loc}门口了，我穿深色外套，一会儿对暗号 #{pin} 就行～"
    if any(k in low for k in ["晚", "推迟", "迟到", "改"]):
        return "没问题，提前说一声就好，那我们顺延 15 分钟在原地碰头。"
    if any(k in low for k in ["球", "拍", "场地"]):
        return f"我带了一筒新球和备用拍，场地费到时直接 AA，{ticket.slot_label.split(' ')[0]}见！"
    if any(k in low for k in ["git", "接口", "代码", "仓库", "前端", "后端"]):
        return f"太好了！我先把原型和页面框架拉好，到时候在{loc}花 15 分钟把接口字段对完直接开干。"
    if any(k in low for k in ["卷", "真题", "wiki", "安静", "自习"]):
        return f"OK！我已经把 1037wiki 那套往年卷存进平板了，坐下就开静音番茄钟，中场休息再对答案。"

    scene_defaults = {
        SceneType.team: f"刚看到你的邀约，太对口了！{ticket.slot_label.split(' ')[0]}在{loc}碰头，对下暗号 #{pin} 咱们直接对齐分工。",
        SceneType.badminton: f"好呀！终于找到同水平养生球搭子了，{ticket.slot_label.split(' ')[0]}{loc}见，我带球，打完各自回寝超轻松。",
        SceneType.study: f"收到！节奏很合拍，{ticket.slot_label.split(' ')[0]}我在{loc}占好两个静音位，碰面暗号 #{pin}，全程互相监督不摸鱼。",
        SceneType.casual: f"没问题！{ticket.slot_label.split(' ')[0]}在{loc}碰面，消费 AA 事完即散，对暗号 #{pin} 认人～",
    }
    return scene_defaults.get(
        ticket.scene, f"收到！时间地点都合适，到时候在{loc}见，暗号 #{pin}。"
    )
