from __future__ import annotations

import datetime as dt
import uuid
from typing import Dict, List, Optional, Tuple

import httpx

from app.data.hust_sandbox import DEFAULT_USER_FREE_SLOTS
from app.schemas import LinkedResource

BINGYAN_API_BASE = "https://open-api.bingyan.net"


class BingyanClient:
    """
    Full-chain Bingyan Open Platform (https://open.bingyan.net/) async client:
    - GET /v1/me (campus, major, verified identity)
    - GET /v1/schedule/days -> zero-knowledge 7x3 free-slot bitmask (raw courses discarded)
    - GET /v1/me/courses/completed -> extracts course topics for skill/study tag hints
    - GET /v1/badminton/matches & POST /v1/badminton/matches/{id}/apply
    - GET /v1/wiki/search -> real 1037wiki exam/note packs for study contracts
    - POST /v1/me/notifications (delivery=push) & DELETE /v1/me/notifications (cancel on archive)
    """

    def __init__(self) -> None:
        self.api_key: Optional[str] = None
        self.cached_profile: Optional[Dict] = None
        self.cached_free_slots: List[str] = list(DEFAULT_USER_FREE_SLOTS)
        self.schedule_synced = False
        self.completed_courses_count: int = 0
        self.completed_courses_sample: List[str] = []
        self.live_badminton_matches: List[LinkedResource] = []
        self.live_wiki_packs: List[LinkedResource] = []

    @property
    def is_connected(self) -> bool:
        return bool(self.api_key)

    def _headers(self, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
        h = {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/json",
            "User-Agent": "Matchust-Hackathon/1.0",
        }
        if extra:
            h.update(extra)
        return h

    async def connect_and_sync(self, api_key: str) -> Tuple[bool, Optional[str]]:
        self.api_key = api_key.strip()
        try:
            async with httpx.AsyncClient(base_url=BINGYAN_API_BASE, timeout=10.0) as client:
                resp_me = await client.get("/v1/me", headers=self._headers())
                if resp_me.status_code == 401:
                    self.disconnect()
                    return False, "API Key 无效或已过期（HTTP 401），请检查 open.bingyan.net/keys"
                if resp_me.status_code >= 400:
                    self.disconnect()
                    return False, f"冰岩开放平台返回错误 HTTP {resp_me.status_code}"
                profile = resp_me.json()
                avatar = profile.get('avatar') if isinstance(profile, dict) else None
                self.cached_profile = {'avatar': avatar} if isinstance(avatar, str) and avatar.startswith('https://') else {}

                today = dt.datetime.now(dt.timezone(dt.timedelta(hours=8))).date()
                start_str = today.isoformat()
                end_str = (today + dt.timedelta(days=6)).isoformat()
                self.cached_free_slots = []
                self.schedule_synced = False
                try:
                    resp_sched = await client.get(
                        "/v1/schedule/days",
                        params={"from": start_str, "to": end_str},
                        headers=self._headers(),
                    )
                    if resp_sched.status_code == 200:
                        free_slots = self._extract_zk_free_slots(resp_sched.json())
                        if free_slots is not None:
                            self.cached_free_slots = free_slots
                            self.schedule_synced = True
                except (httpx.RequestError, ValueError):
                    pass

                try:
                    resp_comp = await client.get("/v1/me/courses/completed", headers=self._headers())
                    if resp_comp.status_code == 200:
                        data = resp_comp.json()
                        items = data if isinstance(data, list) else data.get("items", data.get("courses", []))
                        if isinstance(items, list):
                            self.completed_courses_count = len(items)
                            names = [
                                str(c.get("name") or c.get("course_name") or "")
                                for c in items
                                if isinstance(c, dict)
                            ]
                            self.completed_courses_sample = [n for n in names if n][:6]
                except Exception:
                    self.completed_courses_count = 0
                    self.completed_courses_sample = []

                try:
                    resp_bm = await client.get("/v1/badminton/matches", headers=self._headers())
                    if resp_bm.status_code == 200:
                        raw_bm = resp_bm.json()
                        items = raw_bm if isinstance(raw_bm, list) else raw_bm.get("items", raw_bm.get("matches", []))
                        parsed: List[LinkedResource] = []
                        if isinstance(items, list):
                            for m in items[:5]:
                                mid = str(m.get("id", "live-bm"))
                                title = m.get("title") or m.get("court") or "冰岩校园羽球活动"
                                loc = m.get("location") or m.get("venue") or "华科羽毛球馆"
                                time_str = m.get("start") or m.get("start_time") or m.get("date") or "近期开放"
                                parsed.append(
                                    LinkedResource(
                                        kind="badminton",
                                        id=mid,
                                        title=f"冰岩羽球 · {title}",
                                        subtitle=f"{time_str} · {loc}",
                                        action_label="提交个人报名，等待组织者审核",
                                    )
                                )
                        self.live_badminton_matches = parsed
                except Exception:
                    self.live_badminton_matches = []

                try:
                    q = self.completed_courses_sample[0] if self.completed_courses_sample else "微积分"
                    resp_wiki = await client.get(
                        "/v1/wiki/search",
                        params={"q": q},
                        headers=self._headers(),
                    )
                    if resp_wiki.status_code == 200:
                        raw_w = resp_wiki.json()
                        items = raw_w if isinstance(raw_w, list) else raw_w.get("items", raw_w.get("pages", []))
                        parsed_w: List[LinkedResource] = []
                        if isinstance(items, list):
                            for w in items[:3]:
                                wid = str(w.get("id", w.get("page_id", "live-wiki")))
                                wtitle = w.get("title") or "1037wiki 学习资料"
                                parsed_w.append(
                                    LinkedResource(
                                        kind="wiki",
                                        id=wid,
                                        title=f"1037wiki（实时）· {wtitle}",
                                        subtitle="来自冰岩开放平台真实学习资料库 · 成局可同步共刷",
                                        action_label="查看 1037wiki 资料",
                                    )
                                )
                        self.live_wiki_packs = parsed_w
                except Exception:
                    self.live_wiki_packs = []

            return True, None
        except (httpx.RequestError, ValueError):
            self.disconnect()
            return False, "无法读取冰岩账号，请检查网络或凭据"

    def disconnect(self) -> None:
        self.api_key = None
        self.cached_profile = None
        self.cached_free_slots = list(DEFAULT_USER_FREE_SLOTS)
        self.schedule_synced = False
        self.completed_courses_count = 0
        self.completed_courses_sample = []
        self.live_badminton_matches = []
        self.live_wiki_packs = []

    def _extract_zk_free_slots(self, schedule_payload: object) -> Optional[List[str]]:
        if not isinstance(schedule_payload, dict) or not isinstance(schedule_payload.get("days"), list):
            return None

        day_codes = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
        periods = (("am", 1, 4), ("pm", 5, 8), ("eve", 9, 12))
        available: Dict[int, List[str]] = {}
        for day in schedule_payload["days"]:
            if not isinstance(day, dict) or day.get("in_term") is not True:
                continue
            weekday = day.get("weekday")
            lessons = day.get("lessons")
            events = day.get("events")
            if type(weekday) is not int or not 1 <= weekday <= 7:
                continue
            if not isinstance(lessons, list) or not isinstance(events, list):
                continue

            ranges = [(lesson.get("start_period"), lesson.get("end_period")) for lesson in lessons if isinstance(lesson, dict)]
            ranges.extend((event.get("period"), event.get("period")) for event in events if isinstance(event, dict))
            if len(ranges) != len(lessons) + len(events) or any(
                type(start) is not int or type(end) is not int or not 1 <= start <= end <= 12
                for start, end in ranges
            ):
                continue

            available[weekday] = [
                f"{day_codes[weekday - 1]}_{label}"
                for label, first, last in periods
                if not any(start <= last and end >= first for start, end in ranges)
            ]

        if not available:
            return None
        return [slot for weekday in sorted(available) for slot in available[weekday]]

    async def schedule_push_notification(
        self, title: str, content: str, delay_minutes: int = 1
    ) -> Tuple[bool, str, Optional[str]]:
        idem_key = f"matchust-{uuid.uuid4().hex[:12]}"
        if not self.is_connected:
            return (
                True,
                f"sandbox-push-{idem_key}",
                f"已就绪（沙盒预览）：「{title}」— 绑定冰岩 Key 后将直接送达 Hustoday 手机锁屏。",
            )

        at_time = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=delay_minutes)).isoformat()
        payload = {
            "title": title[:80],
            "body": content[:500],
            "delivery": "push",
            "at": at_time,
        }
        try:
            async with httpx.AsyncClient(base_url=BINGYAN_API_BASE, timeout=10.0) as client:
                resp = await client.post(
                    "/v1/me/notifications",
                    json=payload,
                    headers=self._headers({"Idempotency-Key": idem_key}),
                )
                if resp.status_code == 201:
                    nid = resp.json().get('message_id')
                    if type(nid) is not int or nid < 1:
                        return False, idem_key, '冰岩未返回有效通知编号，请在 Hustoday 确认'
                    return True, str(nid), '已提交 Hustoday 定时推送请求'
                if resp.status_code == 429:
                    return False, idem_key, f"冰岩推送已限流，请 {resp.headers.get('Retry-After', '60')} 秒后重试"
                return (
                    False,
                    idem_key,
                    f"冰岩通知接口返回 HTTP {resp.status_code}（请确认 Key 已勾选 notifications:self:write 权限）",
                )
        except Exception:
            return False, idem_key, "推送请求异常，请稍后重试"

    async def cancel_push_notification(self, notification_id: Optional[str]) -> bool:
        if not self.is_connected or not notification_id or notification_id.startswith("sandbox-"):
            return True
        try:
            async with httpx.AsyncClient(base_url=BINGYAN_API_BASE, timeout=8.0) as client:
                resp = await client.request(
                    "DELETE", "/v1/me/notifications",
                    json={"message_ids": [int(notification_id)]},
                    headers=self._headers(),
                )
                return resp.status_code in (200, 204)
        except Exception:
            return False

    async def apply_badminton_match(self, match_id: str) -> Tuple[bool, str]:
        if not self.is_connected or match_id.startswith("bm-"):
            return True, "已模拟报名，未向羽球平台提交申请"
        if not match_id.isdecimal() or int(match_id) < 1:
            return False, "无效的羽球活动编号"
        try:
            async with httpx.AsyncClient(base_url=BINGYAN_API_BASE, timeout=10.0) as client:
                resp = await client.post(
                    f"/v1/badminton/matches/{match_id}/apply",
                    headers=self._headers(),
                )
                if resp.status_code == 200 and resp.json().get('status') == 'applied':
                    return True, '已提交个人报名，请在羽球 App 查看组织者审核结果'
                return False, f"冰岩羽球报名返回 HTTP {resp.status_code}（请检查 badminton:self:write 权限）"
        except Exception:
            return False, "羽球报名请求异常，请稍后重试"
