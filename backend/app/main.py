from __future__ import annotations

import os
import uuid
from contextlib import asynccontextmanager
from typing import Dict, List

from dotenv import load_dotenv
from fastapi import FastAPI, Query
from fastapi.middleware.cors import CORSMiddleware

from app import db, inbox, teams
from app.data.hust_sandbox import SLOT_LABELS
from app.contracts import router as contract_router
from app.bingyan import clear_connections, connection, router as bingyan_router
from app.profiles import Owner, router as profile_router
from app.matcher.local_models import ENCODER, RERANKER, model
from app.matcher.slm_engine import (
    compare_single_pair,
    parse_natural_intent,
    recommend_candidates,
    simulate_hackathon_plaza,
)
from app.schemas import (
    CandidateProfile,
    ComparePairRequest,
    ComparePairResponse,
    CreatePostRequest,
    CreatePostResponse,
    ParseIntentRequest,
    ParseIntentResponse,
    PlazaSimRequest,
    PlazaSimResponse,
    RecommendResponse,
    UserIntent,
)

load_dotenv()


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    try:
        yield
    finally:
        clear_connections()


app = FastAPI(
    title="Matchust API",
    description="Matchust — 华科零负担双向配对小模型与校园搭子全链路闭环平台",
    version="1.0.0",
    lifespan=lifespan,
)

app.include_router(profile_router)
app.include_router(teams.router)
app.include_router(inbox.router)
app.include_router(bingyan_router)
app.include_router(contract_router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {
        "status": "ok",
        "service": "Matchust",
        "storage": "SQLite (matchust.db)",
        "model": ENCODER if model(ENCODER) else 'structured',
        'reranker': RERANKER if os.getenv('MATCHUST_RERANK') == '1' and model(ENCODER) and model(RERANKER) else 'off',
    }


@app.get("/api/slots")
async def get_slot_catalog(owner: Owner) -> Dict:
    bingyan_client = connection(owner)
    return {
        "slot_labels": SLOT_LABELS,
        "default_free_slots": bingyan_client.cached_free_slots,
    }


@app.get("/api/plaza", response_model=List[CandidateProfile])
async def list_plaza_posts() -> List[CandidateProfile]:
    return db.list_candidates()


@app.post("/api/plaza", response_model=CreatePostResponse)
def create_plaza_post(req: CreatePostRequest, owner: Owner) -> CreatePostResponse:
    """
    Closes the Publish -> Instant Match loop:
    Persists the new buddy post in SQLite AND immediately runs Matchust-SLM
    against the existing pool to return Top-3 reciprocal peers for the poster!
    """
    bingyan_client = connection(owner)
    parsed = parse_natural_intent(req.headline, req.scene)

    profile = db.get_profile(owner) if owner else None
    new_cand = CandidateProfile(
        id=f"cand-user-{uuid.uuid4().hex[:6]}",
        alias=req.alias.strip() or "匿名华科同学",
        avatar_seed=profile.avatar.seed if profile else uuid.uuid4().hex[:4],
        avatar=profile.avatar if profile else None,
        avatar_color="#156A54",
        scene=req.scene,
        campus=req.campus,
        major_group=req.major_group,
        grade=req.grade,
        verified_bingyan=bingyan_client.is_connected,
        is_sandbox=False,
        headline=req.headline.strip(),
        offer_tags=req.offer_tags or parsed.offer_tags,
        seek_tags=req.seek_tags or parsed.seek_tags,
        boundary_tags=req.boundary_tags or parsed.boundary_tags,
        free_slots=req.free_slots,
        commitment_level=req.commitment_level if "commitment_level" in req.model_fields_set else parsed.commitment_level,
        social_style=req.social_style if "social_style" in req.model_fields_set else parsed.social_style,
        reliability_score=1.0,
        popularity_load=1,
    )
    db.insert_candidate(new_cand)

    # Immediately match the newly published intent against other peers in the pool!
    others = [c for c in db.list_candidates(req.scene) if c.id != new_cand.id and (not profile or c.avatar_seed != profile.avatar.seed)]
    poster_intent = UserIntent(
        scene=new_cand.scene,
        raw_query=new_cand.headline,
        offer_tags=new_cand.offer_tags,
        seek_tags=new_cand.seek_tags,
        boundary_tags=new_cand.boundary_tags,
        campus=new_cand.campus,
        major_group=new_cand.major_group,
        free_slots=new_cand.free_slots,
        commitment_level=new_cand.commitment_level,
        social_style=new_cand.social_style,
    )
    _, recs = recommend_candidates(
        intent=poster_intent,
        candidates=others, persist=True, limit=3,
        intro=profile.introduction if profile else None,
        live_badminton=bingyan_client.live_badminton_matches if bingyan_client.is_connected else None,
        pending=db.pending_load(),
        live_wiki=bingyan_client.live_wiki_packs if bingyan_client.is_connected else None,
    )
    return CreatePostResponse(post=new_cand, instant_matches=[r for r in recs if r.overall_score > 0][:3])


@app.post("/api/intent/parse", response_model=ParseIntentResponse)
async def api_parse_intent(req: ParseIntentRequest) -> ParseIntentResponse:
    return parse_natural_intent(req.text, req.scene_hint)


@app.post("/api/match/recommend", response_model=RecommendResponse)
def api_recommend(intent: UserIntent, owner: Owner, limit: int | None = Query(default=None, ge=1, le=100)) -> RecommendResponse:
    bingyan_client = connection(owner)
    if "free_slots" not in intent.model_fields_set:
        intent.free_slots = list(bingyan_client.cached_free_slots)

    if intent.raw_query and not (intent.offer_tags or intent.seek_tags):
        parsed = parse_natural_intent(intent.raw_query, intent.scene)
        intent.offer_tags, intent.seek_tags = parsed.offer_tags, parsed.seek_tags
    pool = db.list_candidates(intent.scene)
    profile = db.get_profile(owner) if owner else None
    if profile:
        pool = [c for c in pool if c.avatar_seed != profile.avatar.seed]
    funnel_stats, recs = recommend_candidates(
        intent=intent,
        candidates=pool, persist=True, limit=limit,
        intro=profile.introduction if profile else None,
        live_badminton=bingyan_client.live_badminton_matches if bingyan_client.is_connected else None,
        pending=db.pending_load(),
        live_wiki=bingyan_client.live_wiki_packs if bingyan_client.is_connected else None,
    )
    return RecommendResponse(
        funnel_stats=funnel_stats,
        model_name='双向 IDF' + (' + BGE' if funnel_stats['semantic_pairs'] else '')
        + (' + Reranker' if funnel_stats['reranked_pairs'] else ''),
        recommendations=recs,
    )


@app.post("/api/lab/compare-pair", response_model=ComparePairResponse)
async def api_compare_pair(req: ComparePairRequest) -> ComparePairResponse:
    return compare_single_pair(req)


@app.post("/api/lab/simulate-plaza", response_model=PlazaSimResponse)
async def api_simulate_plaza(req: PlazaSimRequest) -> PlazaSimResponse:
    return simulate_hackathon_plaza(req)
