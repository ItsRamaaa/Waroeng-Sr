"""Fill an empty database with the starting data.

  python seed.py            only fills collections that are empty
  python seed.py --reset    wipes the seeded collections first (asks you to type RESET)
"""
import asyncio
import secrets
import sys

from app import seed_data as d
from app.config import settings
from app.security import hash_password

COLLECTIONS = ["users", "categories", "menu", "promos", "stock", "settings", "recommendations", "counters"]


def _password_for(user: dict) -> tuple[str, bool]:
    configured = getattr(settings, f"seed_{user['username']}_password", "").strip()
    if configured:
        return configured, False
    return secrets.token_urlsafe(10), True  # random, shown once


async def seed(db, reset: bool = False) -> dict:
    report: dict = {"inserted": {}, "generated_passwords": {}}
    if reset:
        for name in COLLECTIONS:
            await db[name].delete_many({})

    async def fill(name: str, docs: list[dict]):
        if await db[name].count_documents({}) == 0:
            await db[name].insert_many(docs)
            report["inserted"][name] = len(docs)
        else:
            report["inserted"][name] = 0

    users = []
    if await db["users"].count_documents({}) == 0:
        for u in d.USERS:
            pw, generated = _password_for(u)
            if len(pw) < 8:
                raise SystemExit(f"Password for {u['username']} is too short (min 8 characters).")
            users.append({**u, "password_hash": hash_password(pw)})
            if generated:
                report["generated_passwords"][u["username"]] = pw
    await fill("users", users)
    await fill("categories", d.CATEGORIES)
    await fill("menu", d.MENU)
    await fill("promos", d.PROMOS)
    await fill("stock", d.STOCK)
    await fill("settings", [d.SETTINGS])
    await fill("recommendations", [d.RECOMMENDATIONS])
    await fill("counters", d.COUNTERS)
    await db["users"].create_index("username", unique=True)
    await db["users"].create_index("email", unique=True)
    return report


async def main():
    from app import repo
    from app.db import db, ping

    if not await ping():
        raise SystemExit("Cannot reach MongoDB. Is it running? Check MONGO_URL in .env.")
    reset = "--reset" in sys.argv
    if reset and input("This DELETES the seeded data. Type RESET to continue: ") != "RESET":
        raise SystemExit("Cancelled.")
    report = await seed(db, reset)
    await repo.ensure_indexes()
    print(f"Database: {settings.db_name}")
    for name, n in report["inserted"].items():
        print(f"  {name:16} {'added ' + str(n) if n else 'already has data, skipped'}")
    if report["generated_passwords"]:
        print("\nRANDOM PASSWORDS (shown only once, write them down):")
        for user, pw in report["generated_passwords"].items():
            print(f"  {user:8} {pw}")


if __name__ == "__main__":
    asyncio.run(main())
