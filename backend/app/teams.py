"""Competition teams with captain approval and member-only group chat."""
import time
import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, StringConstraints

from app import db
from app.profiles import Member, Owner
from app.realtime import notify

router = APIRouter(prefix='/api/teams')
Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]


class Role(BaseModel):
    role: Short


class NewTeam(Role):
    title: Short
    description: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
    capacity: int = Field(ge=2, le=12)


class Message(BaseModel):
    content: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]


def get_team(conn, team):
    row = conn.execute('SELECT * FROM teams WHERE id=?', (team,)).fetchone()
    if not row:
        raise HTTPException(404, '队伍不存在')
    return row


def audience(conn, team):
    return [row[0] for row in conn.execute("SELECT member FROM roster WHERE team=? AND status='joined'", (team,))]


def broadcast(conn, team, actor, text):
    for member in audience(conn, team):
        notify(conn, member, 'team', team, text if member != actor else '', member != actor)


def roster(conn, team, viewer):
    rows = conn.execute('''
        SELECT r.member,r.role,r.status,p.nickname,p.options,p.photo_version FROM roster r JOIN avatar_profiles p ON p.id=r.member
        WHERE r.team=? AND (r.status='joined' OR r.member=? OR ?)
        ORDER BY r.rowid''', (team['id'], viewer, viewer == team['captain']))
    return [dict(member=r['member'], role=r['role'], status=r['status'], nickname=r['nickname'],
                 avatar=db._portrait(r['member'], r['options'], r['photo_version'])) for r in rows]


@router.get('')
def list_teams(owner: Owner):
    profile = db.get_profile(owner) if owner else None
    viewer = profile.avatar.seed if profile else None
    with db._conn() as conn:
        conn.execute('BEGIN')
        teams = conn.execute('''SELECT t.*,r.status AS mine FROM teams t
            LEFT JOIN roster r ON r.team=t.id AND r.member=?
            WHERE t.closed=0 OR r.status IS NOT NULL ORDER BY t.rowid DESC''', (viewer,)).fetchall()
        return [{**dict(team), 'roster': roster(conn, team, viewer)} for team in teams]


@router.post('')
def create(req: NewTeam, member: Member):
    team = uuid.uuid4().hex
    with db._conn() as conn:
        conn.execute('INSERT INTO teams(id,captain,title,description,capacity) VALUES(?,?,?,?,?)',
                     (team, member, req.title, req.description, req.capacity))
        conn.execute("INSERT INTO roster VALUES(?,?,?,'joined')", (team, member, req.role))
        broadcast(conn, team, member, '')
    return {'id': team}


@router.post('/{team}/apply')
def apply(team: str, req: Role, member: Member):
    with db._conn() as conn:
        conn.execute('BEGIN IMMEDIATE')
        info = get_team(conn, team)
        if info['closed'] or len(audience(conn, team)) >= info['capacity']:
            raise HTTPException(409, '招募已暂停或队伍已满')
        if not conn.execute("INSERT OR IGNORE INTO roster VALUES(?,?,?,'pending')", (team, member, req.role)).rowcount:
            raise HTTPException(409, '已加入或申请过该队伍')
        notify(conn, info['captain'], 'team', team, f"{info['title']} 收到入队申请")
        notify(conn, member, 'team', team, '', False)
    return {'ok': True}


@router.post('/{team}/applications/{applicant}/{action}')
def decide(team: str, applicant: str, action: Literal['approve', 'reject'], member: Member):
    with db._conn() as conn:
        conn.execute('BEGIN IMMEDIATE')
        info = get_team(conn, team)
        if info['captain'] != member:
            raise HTTPException(403, '仅队长可审核申请')
        params = (team, applicant)
        if action == 'approve':
            if info['closed'] or len(audience(conn, team)) >= info['capacity']:
                raise HTTPException(409, '招募已暂停或队伍已满')
            result = conn.execute("UPDATE roster SET status='joined' WHERE team=? AND member=? AND status='pending'", params)
        else:
            result = conn.execute("DELETE FROM roster WHERE team=? AND member=? AND status='pending'", params)
        if not result.rowcount:
            raise HTTPException(409, '申请已处理或已撤回')
        if action == 'approve':
            for person in audience(conn, team):
                text = '已通过你的申请' if person == applicant else '有新成员加入'
                notify(conn, person, 'team', team, f"{info['title']} {text}" if person != member else '', person != member)
        else:
            notify(conn, applicant, 'team', team, f"{info['title']} 未通过你的申请")
            notify(conn, member, 'team', team, '', False)
    return {'ok': True}


@router.post('/{team}/leave')
def leave(team: str, member: Member):
    with db._conn() as conn:
        conn.execute('BEGIN IMMEDIATE')
        info = get_team(conn, team)
        if info['captain'] == member:
            raise HTTPException(409, '队长可以暂停招募，不能直接退队')
        if not conn.execute('DELETE FROM roster WHERE team=? AND member=?', (team, member)).rowcount:
            raise HTTPException(409, '已退出')
        notify(conn, info['captain'], 'team', team, f"{info['title']} 的名单有变动")
        notify(conn, member, 'team', team, '', False)
    return {'ok': True}


@router.post('/{team}/recruiting/{state}')
def recruiting(team: str, state: Literal['open', 'pause'], member: Member):
    with db._conn() as conn:
        if not conn.execute('UPDATE teams SET closed=? WHERE id=? AND captain=?', (state == 'pause', team, member)).rowcount:
            raise HTTPException(403, '仅队长可调整招募状态')
        broadcast(conn, team, member, '队伍已暂停招募' if state == 'pause' else '队伍已恢复招募')
    return {'ok': True}


@router.get('/{team}/messages')
def messages(team: str, member: Member):
    with db._conn() as conn:
        conn.execute('BEGIN')
        if member not in audience(conn, team):
            raise HTTPException(403, '仅队员可查看群聊')
        rows = conn.execute('''SELECT m.id,m.created,m.content,m.member,p.nickname FROM team_messages m
            JOIN avatar_profiles p ON p.id=m.member WHERE team=? ORDER BY m.id DESC LIMIT 100''', (team,)).fetchall()
        return [dict(row) for row in reversed(rows)]


@router.post('/{team}/messages')
def send(team: str, req: Message, member: Member):
    with db._conn() as conn:
        conn.execute('BEGIN IMMEDIATE')
        if member not in audience(conn, team):
            raise HTTPException(403, '仅队员可发送群消息')
        conn.execute('INSERT INTO team_messages(team,member,content,created) VALUES(?,?,?,?)',
                     (team, member, req.content, int(time.time())))
        broadcast(conn, team, member, f"{get_team(conn, team)['title']} 有新群消息")
    return {'ok': True}
