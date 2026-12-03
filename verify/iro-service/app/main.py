"""HTTP API for the IRO routing engine.

    uvicorn app.main:app --port 8001
"""
from __future__ import annotations

import json
import os
import threading
from contextlib import asynccontextmanager
from datetime import datetime
from typing import List, Literal, Optional
from zoneinfo import ZoneInfo

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from .engine import IROEngine
from .train import load_artifacts

ART = os.environ.get("IRO_ARTIFACTS", "artifacts")
LOCAL_TZ = ZoneInfo(os.environ.get("IRO_TZ", "Asia/Kolkata"))   # timezone of the city the graph covers
S: dict = {}
LOCK = threading.Lock()


@asynccontextmanager
async def lifespan(_: FastAPI):
    g, pred, agent = load_artifacts(ART)
    S["engine"] = IROEngine(g, pred, agent)
    S["meta"] = json.load(open(os.path.join(ART, "meta.json")))
    yield


app = FastAPI(title="IRO - Intelligent Route Optimization", lifespan=lifespan)


class LatLng(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class Event(LatLng):
    radius_m: float = Field(800, gt=0, le=5000)


class RouteRequest(BaseModel):
    origin: LatLng
    destination: LatLng
    mode: Literal["car", "bike", "walk"] = "car"
    departure_time: Optional[str] = Field(None, description="ISO-8601; defaults to now. Naive times are taken as city-local.")
    weather: Optional[Literal["clear", "light_rain", "heavy_rain", "fog"]] = Field(
        None, description="Observed weather (e.g. from a weather API). If omitted, the model predicts it from the time.")
    events: List[Event] = []


@app.get("/health")
def health():
    return {"status": "ok", "agent_loaded": S["engine"].agent is not None}


@app.get("/meta")
def meta():
    return S["meta"]


@app.post("/route")
def route(req: RouteRequest):
    if req.departure_time:
        try:
            dep = datetime.fromisoformat(req.departure_time.replace("Z", "+00:00"))
        except ValueError:
            raise HTTPException(422, "departure_time must be ISO-8601")
        dep = dep.astimezone(LOCAL_TZ) if dep.tzinfo else dep
    else:
        dep = datetime.now(LOCAL_TZ)
    try:
        with LOCK:                                   # numpy Generator + torch are used from one thread at a time
            return S["engine"].route((req.origin.lat, req.origin.lng), (req.destination.lat, req.destination.lng),
                                     dep, req.weather, [e.model_dump() for e in req.events], req.mode)
    except ValueError as e:
        raise HTTPException(422, str(e))
