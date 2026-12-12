from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from src.routes.auth_routes import router as auth_router
from src.routes.endpoint_routes import router as endpoint_router
from src.routes.webhook_routes import router as webhook_router
from src.test_receiver.receiver import router as test_receiver_router
from src.routes.event_routes import router as event_router

FRONTEND_DIR = Path(__file__).resolve().parent.parent.parent / "frontend"

app = FastAPI(
    title="WebhookPulse",
    description="Provider-agnostic webhook reliability and observability platform",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(endpoint_router)
app.include_router(webhook_router)
app.include_router(test_receiver_router)
app.include_router(event_router)


@app.get("/")
def health():
    return {
        "status": "ok",
        "service": "webhookpulse",
    }


@app.get("/health")
def health_alias():
    return {
        "status": "ok",
        "service": "webhookpulse",
    }


if FRONTEND_DIR.is_dir():
    app.mount(
        "/app",
        StaticFiles(directory=str(FRONTEND_DIR), html=True),
        name="frontend",
    )