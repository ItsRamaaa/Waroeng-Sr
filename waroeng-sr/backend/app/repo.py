"""Every database query of the app lives here, so the database can be swapped later.
(seed.py fills the starting data and is the one other place that writes.)"""
from datetime import datetime, timedelta, timezone

from pymongo.errors import DuplicateKeyError

from . import db as database

Duplicate = DuplicateKeyError


def _db():
    return database.db


async def ensure_indexes() -> None:
    d = _db()
    await d.rate_hits.create_index("at", expireAfterSeconds=3600)
    await d.orders.create_index("number", unique=True)
    await d.orders.create_index("token", unique=True)
    await d.orders.create_index("createdAt")
    await d.reservations.create_index("code", unique=True)


# --- users and rate limiting
async def user_by_identifier(ident: str):
    return await _db().users.find_one({"$or": [{"username": ident}, {"email": ident}]})


async def user_by_id(user_id):
    return await _db().users.find_one({"_id": user_id})


async def fail_count(key: str, minutes: int) -> int:
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=minutes)
    return await _db().rate_hits.count_documents({"key": key, "at": {"$gt": cutoff}})


async def record_fail(*keys: str) -> None:
    now = datetime.now(timezone.utc)
    await _db().rate_hits.insert_many([{"key": k, "at": now} for k in keys])


async def clear_fails(key: str) -> None:
    await _db().rate_hits.delete_many({"key": key})


# --- catalog
async def menu_all() -> list[dict]:
    return await _db().menu.find({}).to_list(1000)


async def categories_active() -> list[dict]:
    return await _db().categories.find({"active": True}).to_list(200)


async def promos_active() -> list[dict]:
    return await _db().promos.find({"active": True}).to_list(200)


async def settings_doc():
    return await _db().settings.find_one({"_id": "main"})


async def recommendation_doc():
    return await _db().recommendations.find_one({"_id": "main"})


async def orders_since(since_iso: str) -> list[dict]:
    q = {"status": {"$ne": "dibatalkan"}, "createdAt": {"$gte": since_iso}}
    return await _db().orders.find(q).to_list(None)


# --- promo usage and daily package quota (conditional updates, safe with 2 customers at once)
async def claim_promo(promo: dict) -> bool:
    q = {"_id": promo["_id"]}
    if promo.get("quota") is not None:
        q["used"] = {"$lt": promo["quota"]}
    return (await _db().promos.update_one(q, {"$inc": {"used": 1}})).modified_count == 1


async def release_promo(promo_id: str) -> None:
    await _db().promos.update_one({"_id": promo_id, "used": {"$gt": 0}}, {"$inc": {"used": -1}})


async def quota_used(date: str) -> int:
    doc = await _db().package_quota.find_one({"_id": date})
    return doc["used"] if doc else 0


async def claim_quota(date: str, units: int, limit: int) -> bool:
    try:
        await _db().package_quota.update_one({"_id": date}, {"$setOnInsert": {"used": 0}}, upsert=True)
    except DuplicateKeyError:
        pass  # another request created it first
    r = await _db().package_quota.update_one(
        {"_id": date, "used": {"$lte": limit - units}}, {"$inc": {"used": units}})
    return r.modified_count == 1


async def release_quota(date: str, units: int) -> None:
    await _db().package_quota.update_one({"_id": date}, {"$inc": {"used": -units}})


# --- orders and reservations
async def insert_order(order: dict) -> None:
    await _db().orders.insert_one(dict(order))


async def delete_order(order_id: str) -> None:
    await _db().orders.delete_one({"_id": order_id})


async def order_by(field: str, value):
    return await _db().orders.find_one({field: value})


async def update_order_if(order_id: str, conditions: dict, changes: dict, log: dict | None = None) -> bool:
    """Change the order only if it is still in the expected state."""
    update = {"$set": changes}
    if log:
        update["$push"] = {"logs": log}
    r = await _db().orders.update_one({"_id": order_id, **conditions}, update)
    return r.modified_count == 1


async def insert_reservation(res: dict) -> None:
    await _db().reservations.insert_one(dict(res))


async def set_reservation_status(res_id: str, status: str) -> None:
    await _db().reservations.update_one({"_id": res_id}, {"$set": {"status": status}})


# --- staff
async def orders_list(statuses: list[str] | None, limit: int) -> list[dict]:
    q = {"status": {"$in": statuses}} if statuses else {}
    return await _db().orders.find(q).sort("createdAt", -1).to_list(limit)


async def reject_reservation(res_id: str, reason: str) -> None:
    await _db().reservations.update_one(
        {"_id": res_id, "status": {"$ne": "ditolak"}}, {"$set": {"status": "ditolak", "rejectReason": reason}})


# --- master data and reservations (collection name is passed in by our own code only)
async def find_all(coll: str, sort: str | None = None, limit: int = 2000) -> list[dict]:
    cur = _db()[coll].find({})
    if sort:
        cur = cur.sort(sort, -1)
    return await cur.to_list(limit)


async def get_one(coll: str, doc_id: str):
    return await _db()[coll].find_one({"_id": doc_id})


async def insert_one(coll: str, doc: dict) -> None:
    await _db()[coll].insert_one(dict(doc))


async def update_if(coll: str, doc_id: str, changes: dict, conditions: dict | None = None) -> bool:
    r = await _db()[coll].update_one({"_id": doc_id, **(conditions or {})}, {"$set": changes})
    return r.matched_count == 1


async def delete_one(coll: str, doc_id: str) -> bool:
    return (await _db()[coll].delete_one({"_id": doc_id})).deleted_count == 1


async def reservation_by_code(code: str):
    return await _db().reservations.find_one({"code": code})


async def rename_menu_category(old: str, new: str) -> None:
    await _db().menu.update_many({"category": old}, {"$set": {"category": new}})
