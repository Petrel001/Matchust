from __future__ import annotations

import datetime as dt
import hashlib
import json
import sqlite3
import uuid
from contextlib import closing, contextmanager
from pathlib import Path
from typing import Dict, Iterator, List, Optional

from app.data.hust_sandbox import DEFAULT_USER_FREE_SLOTS, SANDBOX_CANDIDATES
from app.realtime import contract_event, wake
from app.schemas import (
    AvatarOptions,
    CampusZone,
    CandidateProfile,
    ChatMessage,
    ContractTicket,
    LinkedResource,
    MemberProfile,
    Introduction,
    Portrait,
    SceneType,
)

DB_PATH = Path(__file__).resolve().parent.parent / "matchust.db"


class Connection(sqlite3.Connection):
    changed_members: set[str]


@contextmanager
def _conn() -> Iterator[Connection]:
    with closing(sqlite3.connect(str(DB_PATH), factory=Connection)) as conn:
        conn.changed_members = set()
        conn.row_factory = sqlite3.Row
        with conn:
            yield conn
        # Only publish after SQLite committed the change, never on rollback.
        if conn.changed_members and conn.total_changes:
            wake(conn.changed_members)


def init_db() -> None:
    with _conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS avatar_profiles (
                id TEXT PRIMARY KEY,
                owner_hash TEXT NOT NULL UNIQUE,
                nickname TEXT NOT NULL,
                options TEXT NOT NULL DEFAULT '{}',
                photo BLOB,
                photo_version TEXT
            );

            CREATE TABLE IF NOT EXISTS devices (
                credential TEXT PRIMARY KEY, owner TEXT NOT NULL,
                revoked INTEGER NOT NULL DEFAULT 0
            );
            INSERT OR IGNORE INTO devices (credential, owner) SELECT owner_hash, owner_hash FROM avatar_profiles;
            CREATE TABLE IF NOT EXISTS pairing (
                owner TEXT PRIMARY KEY, digest TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL
            );
            CREATE TABLE IF NOT EXISTS teams (
                id TEXT PRIMARY KEY, captain TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL,
                capacity INTEGER NOT NULL CHECK(capacity BETWEEN 2 AND 12), closed INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS roster (
                team TEXT NOT NULL, member TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL,
                PRIMARY KEY(team, member)
            );
            CREATE TABLE IF NOT EXISTS team_plans (
                team TEXT PRIMARY KEY, goals TEXT NOT NULL, meeting TEXT
            );
            CREATE TABLE IF NOT EXISTS team_votes (
                team TEXT NOT NULL, member TEXT NOT NULL, slots TEXT NOT NULL,
                PRIMARY KEY(team, member)
            );
            CREATE TABLE IF NOT EXISTS team_messages (
                id INTEGER PRIMARY KEY, team TEXT NOT NULL, member TEXT NOT NULL,
                content TEXT NOT NULL, created INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS channel_history ON team_messages(team, id);
            CREATE TABLE IF NOT EXISTS notices (
                id INTEGER PRIMARY KEY AUTOINCREMENT, member TEXT NOT NULL, kind TEXT NOT NULL,
                target TEXT NOT NULL, title TEXT NOT NULL, created INTEGER NOT NULL, unread INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS inbox ON notices(member, id);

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

            CREATE INDEX IF NOT EXISTS candidate_scene_time ON candidates(scene, created_at DESC);
            CREATE TABLE IF NOT EXISTS introductions (
                member TEXT PRIMARY KEY, details TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS post_vectors (
                post TEXT PRIMARY KEY, signature BLOB NOT NULL, vectors BLOB NOT NULL
            );
            CREATE TRIGGER IF NOT EXISTS purge_post_vectors AFTER DELETE ON candidates
                BEGIN DELETE FROM post_vectors WHERE post=OLD.id; END;

            CREATE TABLE IF NOT EXISTS contract_parties (
                contract_id TEXT PRIMARY KEY,
                sender_id TEXT NOT NULL,
                recipient_id TEXT,
                campus TEXT NOT NULL,
                major TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS parties_sender ON contract_parties(sender_id);
            CREATE INDEX IF NOT EXISTS parties_recipient ON contract_parties(recipient_id);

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

            CREATE INDEX IF NOT EXISTS messages_ticket ON messages(contract_id);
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


def _portrait(seed: str, options: Optional[str], version: Optional[str]) -> Portrait:
    return Portrait(seed=seed, options=AvatarOptions.model_validate_json(options or "{}"),
                    photo_url=f"/api/avatars/{seed}/{version}.webp" if version else None)


def save_introduction(member, intro):
    with _conn() as conn:
        conn.execute('''INSERT INTO introductions(member, details) VALUES(?,?)
                    ON CONFLICT(member) DO UPDATE SET details=excluded.details''',
                     (member, intro.model_dump_json()))
        # A previously public introduction can be withdrawn or replaced.
        conn.execute('DELETE FROM post_vectors WHERE post IN (SELECT id FROM candidates WHERE avatar_seed=?)',
                     (member,))


def get_profile(owner_hash: str) -> Optional[MemberProfile]:
    with _conn() as conn:
        row = conn.execute("SELECT id, nickname, options, photo_version, details FROM avatar_profiles LEFT JOIN introductions ON member=id WHERE owner_hash = ?", (owner_hash,)).fetchone()
        if row is None:
            return None
        return MemberProfile(introduction=Introduction.model_validate_json(row['details'] or '{}'),
                             nickname=row['nickname'], avatar=_portrait(row['id'], row['options'], row['photo_version']))


def register_profile(owner_hash: str, nickname: str) -> MemberProfile:
    with _conn() as conn:
        conn.execute("INSERT INTO avatar_profiles (id, owner_hash, nickname) VALUES (?, ?, ?) ON CONFLICT(owner_hash) DO NOTHING",
                     (uuid.uuid4().hex, owner_hash, nickname))
        conn.execute('INSERT OR IGNORE INTO devices(credential,owner) VALUES(?,?)', (owner_hash, owner_hash))
    profile = get_profile(owner_hash)
    assert profile is not None
    return profile


def save_avatar(owner_hash: str, options: AvatarOptions, photo: Optional[bytes]) -> Optional[MemberProfile]:
    version = hashlib.sha256(photo).hexdigest()[:24] if photo else None
    with _conn() as conn:
        conn.execute("UPDATE avatar_profiles SET options = ?, photo = ?, photo_version = ? WHERE owner_hash = ?",
                     (options.model_dump_json(exclude_none=True), photo, version, owner_hash))
    return get_profile(owner_hash)


def avatar_photo(profile_id: str, version: str) -> Optional[bytes]:
    with _conn() as conn:
        row = conn.execute("SELECT photo FROM avatar_profiles WHERE id = ? AND photo_version = ?", (profile_id, version)).fetchone()
        return row['photo'] if row else None


_CANDIDATE_SELECT = """
    SELECT candidates.*, avatar_profiles.options, avatar_profiles.photo_version, introductions.details
    FROM candidates LEFT JOIN avatar_profiles ON avatar_profiles.id = candidates.avatar_seed
    LEFT JOIN introductions ON introductions.member = avatar_profiles.id
"""


def _row_to_candidate(row: sqlite3.Row) -> CandidateProfile:
    info = Introduction.model_validate_json(row['details'] or '{}')
    return CandidateProfile(
        public_bio=info.bio if info.share_intro else '',
        style_axes=info.preferences(),
        id=row["id"],
        alias=row["alias"],
        avatar_seed=row["avatar_seed"],
        avatar=_portrait(row['avatar_seed'], row['options'], row['photo_version']) if row['options'] is not None else None,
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


def pending_load():
    with _conn() as conn:
        return dict(conn.execute('''SELECT p.recipient_id, COUNT(*) FROM contract_parties p
            JOIN contracts c ON c.id=p.contract_id WHERE c.status='pending'
            AND p.recipient_id IS NOT NULL GROUP BY p.recipient_id'''))


def list_candidates(scene: Optional[SceneType] = None) -> List[CandidateProfile]:
    with _conn() as conn:
        where = ' WHERE candidates.scene=?' if scene else ''
        rows = conn.execute(_CANDIDATE_SELECT + where + ' ORDER BY candidates.created_at DESC',
                            (scene.value,) if scene else ())
        return [_row_to_candidate(r) for r in rows]


def get_candidate(cand_id: str) -> Optional[CandidateProfile]:
    with _conn() as conn:
        row = conn.execute(_CANDIDATE_SELECT + " WHERE candidates.id = ?", (cand_id,)).fetchone()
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


def check_in_contract(contract_id: str, msg: ChatMessage, recipient: bool = True) -> bool:
    with _conn() as conn:
        result = conn.execute(
            """
            UPDATE contracts SET status = 'checked_in', checked_in = 1, checked_in_at = ?
            WHERE id = ? AND status = 'confirmed'
            """,
            (msg.created_at, contract_id),
        )
        if result.rowcount == 0:
            return False
        _insert_message(conn, contract_id, msg)
        contract_event(conn, contract_id, "碰面签到已完成", recipient)
        return True


def record_contract_feedback(ticket: ContractTicket, rating: int, tags: List[str], msg: ChatMessage) -> bool:
    with _conn() as conn:
        result = conn.execute(
            """
            UPDATE contracts SET status = 'archived', feedback_rating = ?, feedback_tags = ?
            WHERE id = ? AND status = 'checked_in' AND feedback_rating IS NULL
            """,
            (rating, json.dumps(tags, ensure_ascii=False), ticket.id),
        )
        if result.rowcount == 0:
            return False
        delta = 0.015 if rating >= 4 else (-0.04 if rating <= 2 else 0.0)
        if ticket.candidate_id and delta:
            conn.execute(
                "UPDATE candidates SET reliability_score = MIN(1.0, MAX(0.5, ROUND(reliability_score + ?, 3))) WHERE id = ?",
                (delta, ticket.candidate_id),
            )
        _insert_message(conn, ticket.id, msg)
        contract_event(conn, ticket.id, "约定已评价归档")
        return True


def archive_contract(contract_id: str, recipient: bool = True) -> None:
    with _conn() as conn:
        result = conn.execute("UPDATE contracts SET status='archived' WHERE id=? AND status!='archived'", (contract_id,))
        if result.rowcount:
            contract_event(conn, contract_id, '约定已归档', recipient)


def update_contract_push(contract_id: str, scheduled: bool, notification_id: str | None, preview: str | None) -> bool:
    with _conn() as conn:
        result = conn.execute(
            """
            UPDATE contracts SET push_scheduled = ?, push_notification_id = ?, push_preview = ?
            WHERE id = ? AND status != 'archived'
            """,
            (scheduled, notification_id, preview, contract_id),
        )
        return result.rowcount > 0


def mark_badminton_applied(contract_id: str) -> None:
    with _conn() as conn:
        conn.execute("UPDATE contracts SET badminton_applied = 1 WHERE id = ?", (contract_id,))


def _row_to_contract(row: sqlite3.Row, msgs: List[ChatMessage]) -> ContractTicket:
    raw_res = row["linked_resource"]
    linked = LinkedResource(**json.loads(raw_res)) if raw_res else None
    return ContractTicket(
        id=row["id"],
        ticket_code=row["ticket_code"],
        candidate_id=row["candidate_id"],
        scene=SceneType(row["scene"]),
        partner_alias=row["partner_alias"],
        post_headline=row["post_headline"],
        partner_is_sandbox=row["partner_is_sandbox"],
        partner_avatar=_portrait(row['avatar_seed'], row['options'], row['photo_version']) if row['avatar_seed'] else None,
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


def _insert_message(conn: sqlite3.Connection, contract_id: str, msg: ChatMessage) -> None:
    conn.execute(
        "INSERT INTO messages (id, contract_id, sender, content, created_at) VALUES (?, ?, ?, ?, ?)",
        (msg.id, contract_id, msg.sender, msg.content, msg.created_at),
    )


def add_message(contract_id: str, msg: ChatMessage) -> ChatMessage:
    with _conn() as conn:
        _insert_message(conn, contract_id, msg)
        contract_event(conn, contract_id, '约定中有新消息', msg.sender == 'me')
    return msg


_CONTRACT_SELECT = """
    SELECT contracts.*, candidates.headline AS post_headline, candidates.is_sandbox AS partner_is_sandbox,
           candidates.avatar_seed, avatar_profiles.options, avatar_profiles.photo_version,
           sender.id AS sender_id, sender.nickname, sender.options AS sender_options,
           sender.photo_version AS sender_photo, parties.campus, parties.major,
           parties.recipient_id, recipient.owner_hash = :owner AS incoming
    FROM contracts
    LEFT JOIN contract_parties parties ON parties.contract_id = contracts.id
    LEFT JOIN avatar_profiles sender ON sender.id = parties.sender_id
    LEFT JOIN avatar_profiles recipient ON recipient.id = parties.recipient_id
    LEFT JOIN candidates ON candidates.id = contracts.candidate_id
    LEFT JOIN avatar_profiles ON avatar_profiles.id = candidates.avatar_seed
    WHERE ((:owner IS NULL AND parties.contract_id IS NULL)
           OR sender.owner_hash = :owner OR recipient.owner_hash = :owner)
"""


def list_contracts(owner: str | None, contract_id: str | None = None) -> List[ContractTicket]:
    query = _CONTRACT_SELECT
    if contract_id:
        query += " AND contracts.id = :id"
    with _conn() as conn:
        conn.execute("BEGIN")
        rows = conn.execute(query + " ORDER BY contracts.rowid DESC", {"owner": owner, "id": contract_id}).fetchall()
        tickets = {}
        for row in rows:
            ticket = _row_to_contract(row, [])
            if row['recipient_id']:
                ticket.direction = 'incoming' if row['incoming'] else 'outgoing'
            if row['incoming']:
                ticket.partner_alias = row['nickname']
                ticket.partner_avatar = _portrait(row['sender_id'], row['sender_options'], row['sender_photo'])
                ticket.partner_major = row['major']
                ticket.partner_campus = row['campus']
                ticket.verified_bingyan = False
                ticket.candidate_id = ''
            if ticket.status in ('pending', 'declined', 'withdrawn'):
                ticket.ticket_code = ''
            tickets[ticket.id] = ticket
        # Batch message reads within the same snapshot as the ticket states.
        ids = list(tickets)
        for start in range(0, len(ids), 500):
            batch = ids[start:start + 500]
            marks = ','.join('?' for _ in batch)
            for m in conn.execute(f'SELECT * FROM messages WHERE contract_id IN ({marks}) ORDER BY rowid', batch):
                ticket = tickets[m['contract_id']]
                sender = m['sender']
                if ticket.direction == 'incoming' and sender != 'system':
                    sender = 'partner' if sender == 'me' else 'me'
                ticket.messages.append(ChatMessage(id=m['id'], sender=sender, content=m['content'], created_at=m['created_at']))
        return list(tickets.values())


def get_contract(contract_id: str, owner: str | None) -> Optional[ContractTicket]:
    return next(iter(list_contracts(owner, contract_id)), None)


def decide_invite(contract_id: str, status: str) -> bool:
    with _conn() as conn:
        result = conn.execute("UPDATE contracts SET status = ? WHERE id = ? AND status = 'pending'", (status, contract_id))
        if result.rowcount:
            text = {'confirmed': '对方接受了邀请', 'declined': '对方婉拒了邀请', 'withdrawn': '对方撤回了邀请'}
            contract_event(conn, contract_id, text[status], status == 'withdrawn')
        return result.rowcount == 1


def save_contract(t: ContractTicket, sender: str | None, recipient: str | None,
                  campus: str, major: str, opener: ChatMessage) -> bool:
    with _conn() as conn:
        conn.execute('BEGIN IMMEDIATE')
        if recipient and conn.execute("""
            SELECT 1 FROM contract_parties p JOIN contracts c ON c.id = p.contract_id
            WHERE p.sender_id = ? AND c.candidate_id = ? AND c.status IN ('pending', 'confirmed', 'checked_in')
        """, (sender, t.candidate_id)).fetchone():
            return False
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
        if sender:
            conn.execute('INSERT INTO contract_parties (contract_id, sender_id, recipient_id, campus, major) VALUES (?, ?, ?, ?, ?)',
                         (t.id, sender, recipient, campus, major))
        _insert_message(conn, t.id, opener)
        contract_event(conn, t.id, "收到新的约定邀请")
    return True
