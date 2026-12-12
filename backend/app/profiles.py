import base64
import binascii
import hashlib
from io import BytesIO
from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from PIL import Image, UnidentifiedImageError

from app import db
from app.schemas import MemberProfile, RegisterProfile, UpdateAvatar

router = APIRouter(prefix="/api")


def profile_hash(x_matchust_profile: Annotated[str | None, Header(pattern=r"^[a-f0-9]{64}$")] = None) -> str | None:
    return hashlib.sha256(x_matchust_profile.encode()).hexdigest() if x_matchust_profile else None


Owner = Annotated[str | None, Depends(profile_hash)]


@router.get("/profile", response_model=MemberProfile | None)
def current_profile(owner: Owner):
    return db.get_profile(owner) if owner else None


@router.post("/profile", response_model=MemberProfile)
def register_profile(req: RegisterProfile, owner: Owner):
    if not owner:
        raise HTTPException(401, "需要本机名片凭据")
    return db.register_profile(owner, req.nickname)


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
