import os
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from app.routers import recommendations, pricing, fraud

app = FastAPI(
    title="Mercora AI Service",
    description="Recommendations, dynamic pricing, and fraud detection for the platform.",
    version="1.0.0",
)

allowed_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:3000,http://localhost:8080,http://api-gateway:8080"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[origin.strip() for origin in allowed_origins if origin.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

# Root-level endpoints
app.include_router(recommendations.router)
app.include_router(pricing.router)
app.include_router(fraud.router)

# Versioned API routes matching API Gateway routing (/api/v1/recommendations, /api/v1/pricing, /api/v1/fraud)
app.include_router(recommendations.router, prefix="/api/v1")
app.include_router(pricing.router, prefix="/api/v1")
app.include_router(fraud.router, prefix="/api/v1")


@app.get("/health")
def health():
    return {"status": "UP"}


@app.get("/metrics")
def metrics():
    lines = [
        "# HELP ai_service_up Status of AI Service",
        "# TYPE ai_service_up gauge",
        "ai_service_up 1",
    ]
    return Response(content="\n".join(lines) + "\n", media_type="text/plain; version=0.0.4")
