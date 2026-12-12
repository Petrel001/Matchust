import base64
import binascii
import hashlib
import secrets
import time
from io import BytesIO
from typing import Annotated, Literal

from pydantic import BaseModel, Field

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from PIL import Image, UnidentifiedImageError

from app import db
from app.schemas import Introduction, MemberProfile, RegisterProfile, UpdateAvatar

router = APIRouter(prefix="/api")


def device_hash(x_matchust_profile: Annotated[str | None, Header(pattern=r"^[a-f0-9]{64}$")] = None) -> str | None:
    return hashlib.sha256(x_matchust_profile.encode()).hexdigest() if x_matchust_profile else None


Credential = Annotated[str | None, Depends(device_hash)]


def profile_hash(credential: Credential) -> str | None:
    if not credential:
        return None
    with db._conn() as conn:
        row = conn.execute('SELECT owner, revoked FROM devices WHERE credential=?', (credential,)).fetchone()
        if row and row['revoked']:
            raise HTTPException(401, '此设备已退出，请重新登录')
        return row['owner'] if row else credential


Owner = Annotated[str | None, Depends(profile_hash)]


def require_member(owner: Owner) -> str:
    profile = db.get_profile(owner) if owner else None
    if not profile:
        raise HTTPException(401, '请先登录或注册名片')
    return profile.avatar.seed


Member = Annotated[str, Depends(require_member)]


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


@router.post('/devices/code')
def issue_code(owner: Owner, member: Member, response: Response):
    code = base64.b32encode(secrets.token_bytes(10)).decode()
    expires = int(time.time()) + 300
    with db._conn() as conn:
        conn.execute('DELETE FROM pairing WHERE expires<=?', (time.time(),))
        conn.execute('INSERT OR REPLACE INTO pairing VALUES(?,?,?)', (owner, digest(code), expires))
    response.headers['Cache-Control'] = 'no-store'
    return {'code': code, 'expires': expires}


class Login(BaseModel):
    code: str = Field(max_length=64)


@router.post('/devices/login')
def login(req: Login, response: Response):
    code = ''.join(req.code.upper().replace('-', '').split())
    token = secrets.token_hex(32)
    with db._conn() as conn:
        conn.execute('BEGIN IMMEDIATE')
        row = conn.execute('SELECT owner FROM pairing WHERE digest=? AND expires>?',
                           (digest(code), time.time())).fetchone()
        if not row:
            raise HTTPException(400, '登录码无效、已使用或已过期')
        conn.execute('DELETE FROM pairing WHERE owner=?', (row['owner'],))
        conn.execute('INSERT INTO devices(credential,owner) VALUES(?,?)', (digest(token), row['owner']))
    response.headers['Cache-Control'] = 'no-store'
    return {'token': token}


@router.get('/devices')
def devices(owner: Owner, member: Member):
    with db._conn() as conn:
        count = conn.execute('SELECT count(*) FROM devices WHERE owner=? AND revoked=0', (owner,)).fetchone()[0]
        pairing = conn.execute('SELECT expires FROM pairing WHERE owner=? AND expires>?', (owner, time.time())).fetchone()
    return {'count': count, 'pairing': bool(pairing)}


@router.post('/devices/{action}')
def revoke(action: Literal['logout', 'revoke-others', 'cancel'], owner: Owner, credential: Credential, member: Member):
    with db._conn() as conn:
        conn.execute('BEGIN IMMEDIATE')
        conn.changed_members.add(member)
        conn.execute('DELETE FROM pairing WHERE owner=?', (owner,))
        if action == 'logout':
            if not conn.execute('SELECT 1 FROM devices WHERE owner=? AND credential!=? AND revoked=0', (owner, credential)).fetchone():
                raise HTTPException(409, '这是最后一台设备，请先在另一台设备登录，以免丢失名片')
            conn.execute('UPDATE devices SET revoked=1 WHERE credential=?', (credential,))
        elif action == 'revoke-others':
            conn.execute('UPDATE devices SET revoked=1 WHERE owner=? AND credential!=?', (owner, credential))
    return {'ok': True}


@router.get("/profile", response_model=MemberProfile | None)
def current_profile(owner: Owner):
    return db.get_profile(owner) if owner else None


@router.post("/profile", response_model=MemberProfile)
def register_profile(req: RegisterProfile, owner: Owner):
    if not owner:
        raise HTTPException(401, "需要本机名片凭据")
    return db.register_profile(owner, req.nickname)


@router.put('/profile/introduction', response_model=MemberProfile)
def update_introduction(req: Introduction, owner: Owner, member: Member):
    db.save_introduction(member, req)
    return db.get_profile(owner)


@router.put("/profile/avatar", response_model=MemberProfile)
def update_avatar(req: UpdateAvatar, owner: Owner):
    profile = db.get_profile(owner) if owner else None
    if not profile or not owner:
        raise HTTPException(401, "请先注册名片")

    photo = None
    if req.mode == "photo":
        if not req.photo and profile.avatar.photo_url:
            return profile
        try:
            raw = base64.b64decode(req.photo or "", validate=True)
            with Image.open(BytesIO(raw), formats=["WEBP"]) as image:
                if image.size != (256, 256) or image.is_animated:
                    raise ValueError("size")
                output = BytesIO()
                image.convert("RGB").save(output, format="WEBP", quality=88)
                photo = output.getvalue()
        except (ValueError, OSError, binascii.Error, UnidentifiedImageError, Image.DecompressionBombError):
            raise HTTPException(422, "请选择可以读取的静态头像图片") from None

    return db.save_avatar(owner, req.options, photo)


@router.get("/avatars/{profile_id}/{version}.webp")
def avatar_photo(profile_id: str, version: str):
    photo = db.avatar_photo(profile_id, version)
    if photo is None:
        raise HTTPException(404, "头像不存在")
    return Response(photo, media_type="image/webp", headers={"Cache-Control": "public, max-age=86400, immutable"})
