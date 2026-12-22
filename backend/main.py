"""Member 5: FastAPI application for the Pactora negotiation platform."""

from typing import Any, Dict, List, Optional

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agents import BuyerAgent, SellerAgent
from auth import get_current_user_optional, router as auth_router
from concession import DeadlockDetector, propose_deadlock_resolution
from db import db
from evaluator import RuleBasedEvaluator
from orchestrator import NegotiationOrchestrator
from practice import router as practice_router
from token_tracker import tracker

app = FastAPI(title="Pactora Negotiation API")
app.include_router(practice_router)
app.include_router(auth_router)

# Lets the Vite dev server (React) call this API from the browser.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)


class BuyerSetup(BaseModel):
    target_price: float
    max_budget: float
    personality: str = "balanced"
    communication_style: str = "Professional"


class SellerSetup(BaseModel):
    asking_price: float
    min_price: float
    personality: str = "balanced"
    communication_style: str = "Professional"


class NegotiationRequest(BaseModel):
    scenario: str
    buyer: BuyerSetup
    seller: SellerSetup
    max_rounds: int = 5
    starting_speaker: str = "buyer"


class DeadlockCheckRequest(BaseModel):
    history: List[Dict[str, Any]] = []
    buyer_target: Optional[float] = None
    buyer_max_budget: Optional[float] = None
    seller_asking: Optional[float] = None
    seller_min_price: Optional[float] = None
    buyer_personality: str = "balanced"
    seller_personality: str = "balanced"


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/status")
def system_status() -> Dict[str, str]:
    return {"status": "ok", "database": db.mode}


@app.get("/history")
def list_history(
    limit: int = 25,
    user: Optional[Dict[str, Any]] = Depends(get_current_user_optional),
) -> Dict[str, Any]:
    uid = user["id"] if user else None
    return {"items": db.list_items("negotiations", user_id=uid, limit=max(1, min(100, limit))), "database": db.mode}


@app.post("/history")
def save_history(
    payload: Dict[str, Any],
    user: Optional[Dict[str, Any]] = Depends(get_current_user_optional),
) -> Dict[str, Any]:
    doc = dict(payload)
    doc["user_id"] = user["id"] if user else None
    saved = db.save_item("negotiations", doc)
    return {"item": saved, "database": db.mode}


@app.delete("/history/{run_id}")
def delete_history(
    run_id: str,
    user: Optional[Dict[str, Any]] = Depends(get_current_user_optional),
) -> Dict[str, Any]:
    uid = user["id"] if user else None
    deleted = db.delete_item("negotiations", run_id, user_id=uid)
    return {"deleted": deleted, "database": db.mode}


@app.get("/user-agents")
def list_user_agents(
    user: Optional[Dict[str, Any]] = Depends(get_current_user_optional),
) -> Dict[str, Any]:
    uid = user["id"] if user else None
    return {"items": db.list_items("agents", user_id=uid, limit=50), "database": db.mode}


@app.post("/user-agents")
def save_user_agent(
    payload: Dict[str, Any],
    user: Optional[Dict[str, Any]] = Depends(get_current_user_optional),
) -> Dict[str, Any]:
    doc = dict(payload)
    doc["user_id"] = user["id"] if user else None
    saved = db.save_item("agents", doc)
    return {"item": saved, "database": db.mode}


@app.delete("/user-agents/{agent_id}")
def delete_user_agent(
    agent_id: str,
    user: Optional[Dict[str, Any]] = Depends(get_current_user_optional),
) -> Dict[str, Any]:
    uid = user["id"] if user else None
    return {"deleted": db.delete_item("agents", agent_id, user_id=uid), "database": db.mode}


@app.get("/user-scenarios")
def list_user_scenarios(
    user: Optional[Dict[str, Any]] = Depends(get_current_user_optional),
) -> Dict[str, Any]:
    uid = user["id"] if user else None
    return {"items": db.list_items("scenarios", user_id=uid, limit=50), "database": db.mode}


@app.post("/user-scenarios")
def save_user_scenario(
    payload: Dict[str, Any],
    user: Optional[Dict[str, Any]] = Depends(get_current_user_optional),
) -> Dict[str, Any]:
    doc = dict(payload)
    doc["user_id"] = user["id"] if user else None
    saved = db.save_item("scenarios", doc)
    return {"item": saved, "database": db.mode}


@app.post("/deadlock/check")
def check_deadlock(req: DeadlockCheckRequest) -> Dict[str, Any]:
    """Run existing Milestone 3 deadlock detection and resolution analysis on turn history."""
    try:
        detector = DeadlockDetector()
        report = detector.inspect(req.history)
        result = report.to_dict()
        if report.detected:
            proposal = propose_deadlock_resolution(
                buyer_offer=report.last_buyer_offer,
                seller_offer=report.last_seller_offer,
                buyer_target=req.buyer_target,
                buyer_max_budget=req.buyer_max_budget,
                seller_asking=req.seller_asking,
                seller_min_price=req.seller_min_price,
                buyer_personality=req.buyer_personality,
                seller_personality=req.seller_personality,
            )
            result["resolution"] = proposal.to_dict()
        else:
            result["resolution"] = None
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/negotiate/run")
def run_negotiation(req: NegotiationRequest) -> Dict[str, Any]:
    """Run a full Buyer vs Seller negotiation and return the result."""
    try:
        buyer = BuyerAgent(
            scenario=req.scenario,
            target_price=req.buyer.target_price,
            max_budget=req.buyer.max_budget,
            personality=req.buyer.personality,
            communication_style=req.buyer.communication_style,
            name="Buyer",
        )
        seller = SellerAgent(
            scenario=req.scenario,
            asking_price=req.seller.asking_price,
            min_price=req.seller.min_price,
            personality=req.seller.personality,
            communication_style=req.seller.communication_style,
            name="Seller",
        )
        orch = NegotiationOrchestrator(
            buyer=buyer,
            seller=seller,
            evaluator=RuleBasedEvaluator(),
            max_rounds=req.max_rounds,
            starting_speaker=req.starting_speaker,
        )
        run_id = tracker.start_run()
        result = orch.run_negotiation()
        result["usage"] = tracker.summary(run_id)
        print(tracker.report(run_id))
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))