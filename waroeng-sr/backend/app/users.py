"""User management. Only the owner may use these routes."""
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from . import repo
from .auth import public_user, require_perm
from .catalog_admin import must_get, new_id
from .orders import fail
from .security import hash_password

router = APIRouter(prefix="/users", tags=["users"])
owner = Depends(require_perm("pengguna"))

MIN_PASSWORD = 8


class UserIn(BaseModel):
    name: str = Field(max_length=100)
    username: str = Field(max_length=40)
    email: str = Field(max_length=200)
    role: Literal["owner", "admin", "kasir", "dapur"]
    active: bool = True
    password: str = ""  # empty while editing = keep the old password


def view(u: dict) -> dict:
    # Built field by field, so the password hash can never leak.
    return {**public_user(u), "email": u["email"], "active": u["active"]}


async def clean(body: UserIn, own_id: str | None) -> dict:
    name = body.name.strip()
    username = body.username.strip().lower()
    email = body.email.strip().lower()
    if not name or not username or not email:
        fail("Nama, username, dan email wajib diisi.")
    if "@" in username or "@" not in email:
        fail("Format username atau email salah.")
    if any(u["_id"] != own_id and (u["username"] == username or u["email"] == email)
           for u in await repo.find_all("users")):
        fail("Username atau email sudah dipakai.")

    data = {"name": name, "username": username, "email": email,
            "role": body.role, "active": body.active}
    if body.password or own_id is None:
        if len(body.password) < MIN_PASSWORD:
            fail(f"Kata sandi minimal {MIN_PASSWORD} karakter.")
        if len(body.password.encode("utf-8")) > 72:  # bcrypt ignores anything longer
            fail("Kata sandi terlalu panjang.")
        data["password_hash"] = hash_password(body.password)
    return data


@router.get("")
async def list_users(_: dict = owner):
    return [view(u) for u in await repo.find_all("users")]


@router.post("", status_code=201)
async def create_user(body: UserIn, _: dict = owner):
    doc = {"_id": new_id(), **await clean(body, None)}
    try:
        await repo.insert_one("users", doc)
    except repo.Duplicate:
        fail("Username atau email sudah dipakai.")
    return view(doc)


@router.put("/{user_id}")
async def update_user(user_id: str, body: UserIn, me: dict = owner):
    await must_get("users", user_id)
    # Stops the owner from locking everyone out of user management.
    if user_id == me["_id"] and (body.role != "owner" or not body.active):
        fail("Tidak bisa menurunkan peran atau menonaktifkan akun sendiri.")
    try:
        await repo.update_if("users", user_id, await clean(body, user_id))
    except repo.Duplicate:
        fail("Username atau email sudah dipakai.")
    return view(await repo.get_one("users", user_id))


@router.delete("/{user_id}", status_code=204)
async def delete_user(user_id: str, me: dict = owner):
    if user_id == me["_id"]:
        fail("Tidak bisa menghapus akun sendiri.")
    if not await repo.delete_one("users", user_id):
        fail("Data tidak ditemukan.", 404)
