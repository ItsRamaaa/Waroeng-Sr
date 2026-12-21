from datetime import datetime, timedelta, timezone

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

from . import repo
from .config import settings
from .permissions import has_perm
from .security import hash_password, verify_password

COOKIE = "wsr_session"
MAX_FAILS_PER_ACCOUNT = 5   # wrong tries per IP + account
MAX_FAILS_PER_IP = 20       # wrong tries per IP in total
WINDOW_MINUTES = 15
_DUMMY_HASH = hash_password("not-a-real-password")  # keeps timing equal for unknown users

router = APIRouter(prefix="/auth", tags=["auth"])


class LoginIn(BaseModel):
    identifier: str
    password: str
    client: str = "web"  # the mobile app sends "mobile" to get a token


def public_user(u: dict) -> dict:
    return {"id": u["_id"], "name": u["name"], "username": u["username"], "role": u["role"]}


def make_token(u: dict) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=settings.token_hours)
    return jwt.encode({"sub": u["_id"], "role": u["role"], "exp": exp}, settings.jwt_secret, algorithm="HS256")


def _client_ip(request: Request) -> str:
    # Nginx sets X-Real-IP; the backend only listens on 127.0.0.1, so clients can't fake it.
    return request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")


@router.post("/login")
async def login(body: LoginIn, request: Request, response: Response):
    ident = body.identifier.strip().lower()
    ip = _client_ip(request)
    k_acc, k_ip = f"login:{ip}:{ident}", f"login-ip:{ip}"

    if await repo.fail_count(k_acc, WINDOW_MINUTES) >= MAX_FAILS_PER_ACCOUNT or await repo.fail_count(k_ip, WINDOW_MINUTES) >= MAX_FAILS_PER_IP:
        raise HTTPException(429, f"Terlalu banyak percobaan. Coba lagi dalam {WINDOW_MINUTES} menit.")

    user = await repo.user_by_identifier(ident)
    ok = verify_password(body.password, user["password_hash"] if user else _DUMMY_HASH)
    if not user or not ok or not user.get("active"):
        await repo.record_fail(k_acc, k_ip)
        raise HTTPException(401, "Username/email atau kata sandi salah.")

    await repo.clear_fails(k_acc)
    token = make_token(user)
    response.set_cookie(
        COOKIE, token, httponly=True, samesite="lax", secure=settings.cookie_secure,
        max_age=settings.token_hours * 3600, path="/",
    )
    # The website only gets the httpOnly cookie, which page scripts cannot read.
    # The mobile app keeps the token and sends it as "Authorization: Bearer ...".
    if body.client == "mobile":
        return {"user": public_user(user), "token": token}
    return {"user": public_user(user)}


@router.post("/logout", status_code=204)
async def logout():
    r = Response(status_code=204)
    r.delete_cookie(COOKIE, path="/")
    return r


def _read_token(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        return header[7:].strip()
    return request.cookies.get(COOKIE)


async def current_user(request: Request) -> dict:
    token = _read_token(request)
    if not token:
        raise HTTPException(401, "Belum login.")
    try:
        data = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(401, "Sesi tidak valid atau sudah berakhir.")
    user = await repo.user_by_id(data.get("sub"))
    if not user or not user.get("active"):  # role/active are re-read on every request
        raise HTTPException(401, "Akun tidak aktif.")
    return user


def require_perm(perm: str):
    async def dep(user: dict = Depends(current_user)) -> dict:
        if not has_perm(user["role"], perm):
            raise HTTPException(403, "Anda tidak punya hak untuk aksi ini.")
        return user
    return dep


@router.get("/me")
async def me(user: dict = Depends(current_user)):
    return {"user": public_user(user)}
