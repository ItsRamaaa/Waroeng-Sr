# All database access goes through this module, so the database can be swapped later.
from motor.motor_asyncio import AsyncIOMotorClient

from .config import settings

# serverSelectionTimeoutMS keeps requests from hanging if MongoDB is down.
client = AsyncIOMotorClient(settings.mongo_url, serverSelectionTimeoutMS=3000)
db = client[settings.db_name]


async def ping() -> bool:
    try:
        await client.admin.command("ping")
        return True
    except Exception:
        return False
