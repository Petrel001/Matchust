import asyncio
import json

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from app import db
from app.profiles import Credential, Member
from app.realtime import subscription

router = APIRouter(prefix='/api/notices')


def snapshot(member, credential):
    with db._conn() as conn:
        conn.execute('BEGIN')
        if not conn.execute('SELECT 1 FROM devices WHERE credential=? AND revoked=0', (credential,)).fetchone():
            return None
        rows = conn.execute('''SELECT id,kind,target,title,created,unread FROM notices
            WHERE member=? AND title!='' ORDER BY id DESC LIMIT 40''', (member,)).fetchall()
        unread = conn.execute('SELECT count(*) FROM notices WHERE member=? AND unread=1', (member,)).fetchone()[0]
        revision = conn.execute('SELECT coalesce(max(id),0) FROM notices WHERE member=?', (member,)).fetchone()[0]
        return {'items': [dict(row) for row in rows], 'unread': unread, 'revision': revision}


@router.get('')
def inbox(member: Member, credential: Credential):
    return snapshot(member, credential)


@router.post('/read')
def mark_read(member: Member, through: int, kind: str = '', target: str = ''):
    with db._conn() as conn:
        conn.changed_members.add(member)
        conn.execute('''UPDATE notices SET unread=0 WHERE member=? AND id<=? AND unread=1
                     AND (?='' OR (kind=? AND target=?))''', (member, through, kind, kind, target))
    return {'ok': True}


@router.get('/stream')
async def stream(member: Member, credential: Credential):
    async def events():
        previous = None
        with subscription(member) as changed:
            while True:
                changed.clear()
                data = await run_in_threadpool(snapshot, member, credential)
                if data is None:
                    yield 'data: {"revoked":true}\n\n'
                    return
                if data != previous:
                    yield 'data: ' + json.dumps(data, ensure_ascii=False) + '\n\n'
                    previous = data
                try:
                    await asyncio.wait_for(changed.wait(), timeout=15)
                except asyncio.TimeoutError:
                    yield ': keep-alive\n\n'
    return StreamingResponse(events(), media_type='text/event-stream',
                             headers={'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no'})
