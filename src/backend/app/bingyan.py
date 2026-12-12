"""Per-profile Bingyan connections. API keys stay in this worker's memory."""
from fastapi import APIRouter, HTTPException

from app import db
from app.integrations.bingyan_client import BingyanClient
from app.profiles import Owner
from app.schemas import BingyanConnectRequest, BingyanStatusResponse

router = APIRouter(prefix='/api/bingyan')
_connections: dict[str, BingyanClient] = {}
_pending: dict[str, object] = {}


def connection(owner: str | None) -> BingyanClient:
    # A guest must never inherit another browser's upstream credentials.
    return (_connections.get(owner) if owner else None) or BingyanClient()


def disconnect(owner: str) -> None:
    _pending.pop(owner, None)
    client = _connections.pop(owner, None)
    if client:
        client.disconnect()


def clear_connections() -> None:
    _pending.clear()
    for owner in list(_connections):
        disconnect(owner)


def bingyan_status(bingyan_client: BingyanClient, error: str | None = None) -> BingyanStatusResponse:
    if bingyan_client.schedule_synced:
        schedule_note = "已根据 Hustoday 同步课表中的课程和日程计算空档"
    elif bingyan_client.is_connected:
        schedule_note = "暂未取得可用课表，请在 Hustoday 同步课表并检查读取权限，或手动选择空档"
    else:
        schedule_note = "当前使用体验空档，绑定冰岩账号可同步 Hustoday 课表"
    return BingyanStatusResponse(
        connected=bingyan_client.is_connected,
        mode="live" if bingyan_client.is_connected else "sandbox",
        profile=bingyan_client.cached_profile,
        free_slots=bingyan_client.cached_free_slots,
        schedule_synced=bingyan_client.schedule_synced,
        free_slots_note=schedule_note,
        completed_courses_count=bingyan_client.completed_courses_count,
        live_badminton_count=len(bingyan_client.live_badminton_matches),
        live_wiki_count=len(bingyan_client.live_wiki_packs),
        error=error,
    )


@router.get('/status')
async def api_bingyan_status(owner: Owner) -> BingyanStatusResponse:
    return bingyan_status(connection(owner))


@router.post('/connect')
async def api_bingyan_connect(req: BingyanConnectRequest, owner: Owner) -> BingyanStatusResponse:
    if not owner or not db.get_profile(owner):
        raise HTTPException(401, '请先注册名片，再连接冰岩账号')
    if not req.api_key.strip():
        raise HTTPException(400, '请填写冰岩凭据')
    disconnect(owner)
    attempt = _pending[owner] = object()
    client = BingyanClient()
    try:
        ok, error = await client.connect_and_sync(req.api_key)
        if _pending.get(owner) is not attempt:
            client.disconnect()
            raise HTTPException(409, '本次同步已取消')
        if ok:
            _connections[owner] = client
        return bingyan_status(connection(owner), error)
    finally:
        if _pending.get(owner) is attempt:
            _pending.pop(owner)


@router.post('/disconnect')
async def api_bingyan_disconnect(owner: Owner) -> BingyanStatusResponse:
    if owner:
        disconnect(owner)
    return bingyan_status(connection(owner))
