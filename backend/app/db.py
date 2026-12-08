from __future__ import annotations

import datetime as dt
import json
import sqlite3
from pathlib import Path
from typing import Dict, List, Optional

from app.data.hust_sandbox import DEFAULT_USER_FREE_SLOTS, SANDBOX_CANDIDATES
from app.schemas import (
    CampusZone,
    CandidateProfile,
    ChatMessage,
    ContractTicket,
    LinkedResource,
    SceneType,
)

DB_PATH = Path(__file__).resolve().parent.parent / "matchust.db"


def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with _conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS candidates (
                id TEXT PRIMARY KEY,
                alias TEXT NOT NULL,
                avatar_seed TEXT NOT NULL,
                avatar_color TEXT NOT NULL,
                scene TEXT NOT NULL,
                campus TEXT NOT NULL,
                major_group TEXT NOT NULL,
                grade TEXT NOT NULL,
                verified_bingyan INTEGER NOT NULL DEFAULT 1,
                is_sandbox INTEGER NOT NULL DEFAULT 1,
                headline TEXT NOT NULL,
                offer_tags TEXT NOT NULL,
                seek_tags TEXT NOT NULL,
                boundary_tags TEXT NOT NULL,
                free_slots TEXT NOT NULL,
                commitment_level TEXT NOT NULL,
                social_style TEXT NOT NULL,
                reliability_score REAL NOT NULL DEFAULT 0.96,
                recent_courses TEXT NOT NULL DEFAULT '[]',
                linked_badminton_match_id TEXT,
                linked_wiki_topic TEXT,
                popularity_load INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS contracts (
                id TEXT PRIMARY KEY,
                ticket_code TEXT NOT NULL,
                candidate_id TEXT NOT NULL,
                scene TEXT NOT NULL,
                partner_alias TEXT NOT NULL,
                partner_avatar_color TEXT NOT NULL,
                partner_campus TEXT NOT NULL,
                partner_major TEXT NOT NULL,
                verified_bingyan INTEGER NOT NULL DEFAULT 1,
                slot_label TEXT NOT NULL,
                location TEXT NOT NULL,
                overall_score REAL NOT NULL,
                relation_type TEXT NOT NULL,
                boundary_agreements TEXT NOT NULL,
                icebreaker TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL,
                auto_archive_hint TEXT NOT NULL,
                push_scheduled INTEGER NOT NULL DEFAULT 0,
                push_notification_id TEXT,
                push_preview TEXT,
                badminton_applied INTEGER NOT NULL DEFAULT 0,
                linked_resource TEXT,
                checked_in INTEGER NOT NULL DEFAULT 0,
                checked_in_at TEXT,
                feedback_tags TEXT NOT NULL DEFAULT '[]',
                feedback_rating INTEGER
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                contract_id TEXT NOT NULL,
                sender TEXT NOT NULL,
                content TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (contract_id) REFERENCES contracts(id)
            );

            CREATE TABLE IF NOT EXISTS user_prefs (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                nickname TEXT NOT NULL,
                campus TEXT NOT NULL,
                major_group TEXT NOT NULL,
                free_slots TEXT NOT NULL,
                completed_courses TEXT NOT NULL DEFAULT '[]',
                updated_at TEXT NOT NULL
            );
            """
        )

        # Seed default HUST candidates once if table is empty
        cur = conn.execute("SELECT COUNT(*) FROM candidates")
        if cur.fetchone()[0] == 0:
            now = dt.datetime.now().isoformat()
            for idx, c in enumerate(SANDBOX_CANDIDATES):
                ts = (dt.datetime.now() - dt.timedelta(minutes=idx * 7)).isoformat()
                conn.execute(
                    """
                    INSERT INTO candidates (
                        id, alias, avatar_seed, avatar_color, scene, campus, major_group, grade,
                        verified_bingyan, is_sandbox, headline, offer_tags, seek_tags, boundary_tags,
                        free_slots, commitment_level, social_style, reliability_score, recent_courses,
                        linked_badminton_match_id, linked_wiki_topic, popularity_load, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        c.id,
                        c.alias,
                        c.avatar_seed,
                        c.avatar_color,
                        c.scene.value,
                        c.campus.value,
                        c.major_group,
                        c.grade,
                        1 if c.verified_bingyan else 0,
                        1 if c.is_sandbox else 0,
                        c.headline,
                        json.dumps(c.offer_tags, ensure_ascii=False),
                        json.dumps(c.seek_tags, ensure_ascii=False),
                        json.dumps(c.boundary_tags, ensure_ascii=False),
                        json.dumps(c.free_slots, ensure_ascii=False),
                        c.commitment_level,
                        c.social_style,
                        c.reliability_score,
                        json.dumps(c.recent_courses, ensure_ascii=False),
                        c.linked_badminton_match_id,
                        c.linked_wiki_topic,
                        c.popularity_load,
                        ts,
                    ),
                )

            conn.execute(
                """
                INSERT OR IGNORE INTO user_prefs (id, nickname, campus, major_group, free_slots, completed_courses, updated_at)
                VALUES (1, ?, ?, ?, ?, '[]', ?)
                """,
                (
                    "华科同学",
                    CampusZone.yunyuan.value,
                    "计算机学院",
                    json.dumps(DEFAULT_USER_FREE_SLOTS),
                    now,
                ),
            )


def _row_to_candidate(row: sqlite3.Row) -> CandidateProfile:
    return CandidateProfile(
        id=row["id"],
        alias=row["alias"],
        avatar_seed=row["avatar_seed"],
        avatar_color=row["avatar_color"],
        scene=SceneType(row["scene"]),
        campus=CampusZone(row["campus"]),
        major_group=row["major_group"],
        grade=row["grade"],
        verified_bingyan=bool(row["verified_bingyan"]),
        is_sandbox=bool(row["is_sandbox"]),
        headline=row["headline"],
        offer_tags=json.loads(row["offer_tags"]),
        seek_tags=json.loads(row["seek_tags"]),
        boundary_tags=json.loads(row["boundary_tags"]),
        free_slots=json.loads(row["free_slots"]),
        commitment_level=row["commitment_level"],
        social_style=row["social_style"],
        reliability_score=float(row["reliability_score"]),
        recent_courses=json.loads(row["recent_courses"]),
        linked_badminton_match_id=row["linked_badminton_match_id"],
        linked_wiki_topic=row["linked_wiki_topic"],
        popularity_load=int(row["popularity_load"]),
    )


def list_candidates() -> List[CandidateProfile]:
    with _conn() as conn:
        rows = conn.execute("SELECT * FROM candidates ORDER BY created_at DESC").fetchall()
        return [_row_to_candidate(r) for r in rows]


def get_candidate(cand_id: str) -> Optional[CandidateProfile]:
    with _conn() as conn:
        row = conn.execute("SELECT * FROM candidates WHERE id = ?", (cand_id,)).fetchone()
        return _row_to_candidate(row) if row else None


def insert_candidate(c: CandidateProfile) -> CandidateProfile:
    with _conn() as conn:
        conn.execute(
            """
            INSERT INTO candidates (
                id, alias, avatar_seed, avatar_color, scene, campus, major_group, grade,
                verified_bingyan, is_sandbox, headline, offer_tags, seek_tags, boundary_tags,
                free_slots, commitment_level, social_style, reliability_score, recent_courses,
                linked_badminton_match_id, linked_wiki_topic, popularity_load, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                c.id,
                c.alias,
                c.avatar_seed,
                c.avatar_color,
                c.scene.value,
                c.campus.value,
                c.major_group,
                c.grade,
                1 if c.verified_bingyan else 0,
                1 if c.is_sandbox else 0,
                c.headline,
                json.dumps(c.offer_tags, ensure_ascii=False),
                json.dumps(c.seek_tags, ensure_ascii=False),
                json.dumps(c.boundary_tags, ensure_ascii=False),
                json.dumps(c.free_slots, ensure_ascii=False),
                c.commitment_level,
                c.social_style,
                c.reliability_score,
                json.dumps(c.recent_courses, ensure_ascii=False),
                c.linked_badminton_match_id,
                c.linked_wiki_topic,
                c.popularity_load,
                dt.datetime.now().isoformat(),
            ),
        )
    return c


def bump_candidate_reliability(cand_id: str, delta: float) -> None:
    with _conn() as conn:
        row = conn.execute(
            "SELECT reliability_score FROM candidates WHERE id = ?", (cand_id,)
        ).fetchone()
        if row:
            next_score = min(1.0, max(0.5, round(float(row["reliability_score"]) + delta, 3)))
            conn.execute(
                "UPDATE candidates SET reliability_score = ? WHERE id = ?", (next_score, cand_id)
            )


def _row_to_contract(row: sqlite3.Row, msgs: List[ChatMessage]) -> ContractTicket:
    raw_res = row["linked_resource"]
    linked = LinkedResource(**json.loads(raw_res)) if raw_res else None
    return ContractTicket(
        id=row["id"],
        ticket_code=row["ticket_code"],
        candidate_id=row["candidate_id"],
        scene=SceneType(row["scene"]),
        partner_alias=row["partner_alias"],
        partner_avatar_color=row["partner_avatar_color"],
        partner_campus=row["partner_campus"],
        partner_major=row["partner_major"],
        verified_bingyan=bool(row["verified_bingyan"]),
        slot_label=row["slot_label"],
        location=row["location"],
        overall_score=float(row["overall_score"]),
        relation_type=row["relation_type"],
        boundary_agreements=json.loads(row["boundary_agreements"]),
        icebreaker=row["icebreaker"],
        status=row["status"],
        created_at=row["created_at"],
        auto_archive_hint=row["auto_archive_hint"],
        push_scheduled=bool(row["push_scheduled"]),
        push_notification_id=row["push_notification_id"],
        push_preview=row["push_preview"],
        badminton_applied=bool(row["badminton_applied"]),
        linked_resource=linked,
        checked_in=bool(row["checked_in"]),
        checked_in_at=row["checked_in_at"],
        feedback_tags=json.loads(row["feedback_tags"]),
        feedback_rating=row["feedback_rating"],
        messages=msgs,
    )


def list_messages(contract_id: str) -> List[ChatMessage]:
    with _conn() as conn:
        rows = conn.execute(
            "SELECT * FROM messages WHERE contract_id = ? ORDER BY rowid ASC", (contract_id,)
        ).fetchall()
        return [
            ChatMessage(
                id=r["id"],
                sender=r["sender"],
                content=r["content"],
                created_at=r["created_at"],
            )
            for r in rows
        ]


def add_message(contract_id: str, msg: ChatMessage) -> ChatMessage:
    with _conn() as conn:
        conn.execute(
            "INSERT INTO messages (id, contract_id, sender, content, created_at) VALUES (?, ?, ?, ?, ?)",
            (msg.id, contract_id, msg.sender, msg.content, msg.created_at),
        )
    return msg


def list_contracts() -> List[ContractTicket]:
    with _conn() as conn:
        rows = conn.execute("SELECT * FROM contracts ORDER BY rowid DESC").fetchall()
        out: List[ContractTicket] = []
        for r in rows:
            m_rows = conn.execute(
                "SELECT * FROM messages WHERE contract_id = ? ORDER BY rowid ASC", (r["id"],)
            ).fetchall()
            msgs = [
                ChatMessage(
                    id=m["id"], sender=m["sender"], content=m["content"], created_at=m["created_at"]
                )
                for m in m_rows
            ]
            out.append(_row_to_contract(r, msgs))
        return out


def get_contract(contract_id: str) -> Optional[ContractTicket]:
    with _conn() as conn:
        row = conn.execute("SELECT * FROM contracts WHERE id = ?", (contract_id,)).fetchone()
        if not row:
            return None
        msgs = list_messages(contract_id)
        return _row_to_contract(row, msgs)


def save_contract(t: ContractTicket) -> ContractTicket:
    with _conn() as conn:
        conn.execute(
            """
            INSERT INTO contracts (
                id, ticket_code, candidate_id, scene, partner_alias, partner_avatar_color,
                partner_campus, partner_major, verified_bingyan, slot_label, location,
                overall_score, relation_type, boundary_agreements, icebreaker, status,
                created_at, auto_archive_hint, push_scheduled, push_notification_id,
                push_preview, badminton_applied, linked_resource, checked_in, checked_in_at,
                feedback_tags, feedback_rating
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                status=excluded.status,
                push_scheduled=excluded.push_scheduled,
                push_notification_id=excluded.push_notification_id,
                push_preview=excluded.push_preview,
                badminton_applied=excluded.badminton_applied,
                checked_in=excluded.checked_in,
                checked_in_at=excluded.checked_in_at,
                feedback_tags=excluded.feedback_tags,
                feedback_rating=excluded.feedback_rating
            """,
            (
                t.id,
                t.ticket_code,
                t.candidate_id,
                t.scene.value,
                t.partner_alias,
                t.partner_avatar_color,
                t.partner_campus,
                t.partner_major,
                1 if t.verified_bingyan else 0,
                t.slot_label,
                t.location,
                t.overall_score,
                t.relation_type,
                json.dumps(t.boundary_agreements, ensure_ascii=False),
                t.icebreaker,
                t.status,
                t.created_at,
                t.auto_archive_hint,
                1 if t.push_scheduled else 0,
                t.push_notification_id,
                t.push_preview,
                1 if t.badminton_applied else 0,
                json.dumps(t.linked_resource.model_dump(), ensure_ascii=False)
                if t.linked_resource
                else None,
                1 if t.checked_in else 0,
                t.checked_in_at,
                json.dumps(t.feedback_tags, ensure_ascii=False),
                t.feedback_rating,
            ),
        )
    return t
