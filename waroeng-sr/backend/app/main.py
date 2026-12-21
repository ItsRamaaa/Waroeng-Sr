from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import db as database
from . import repo
from .auth import router as auth_router
from .admin_settings import router as settings_router
from .reports import router as reports_router
from .config import settings
from .catalog_admin import router as catalog_router
from .orders import router as orders_router
from .reservations import router as reservations_router
from .public import router as public_router
from .staff_orders import router as staff_orders_router
from .users import router as users_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await repo.ensure_indexes()
    except Exception:
        pass  # MongoDB unreachable: /api/health will show it
    yield


app = FastAPI(title="Waroeng SR API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_list,
    allow_credentials=True,  # needed for the httpOnly session cookie
    allow_methods=["*"],
    allow_headers=["*"],
)

# Every route lives under /api, matching the frontend's BASE = "/api".
api = APIRouter(prefix="/api")


@api.get("/health")
async def health():
    return {"status": "ok", "database": await database.ping()}


api.include_router(auth_router)
api.include_router(public_router)
api.include_router(orders_router)
api.include_router(staff_orders_router)
api.include_router(reservations_router)
api.include_router(catalog_router)
api.include_router(users_router)
api.include_router(settings_router)
api.include_router(reports_router)
app.include_router(api)
