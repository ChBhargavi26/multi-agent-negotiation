"""Member 5: FastAPI application for the Pactora negotiation platform."""

from typing import Any, Dict

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from agents import BuyerAgent, SellerAgent
from evaluator import RuleBasedEvaluator
from orchestrator import NegotiationOrchestrator
from practice import router as practice_router
from token_tracker import tracker

app = FastAPI(title="Pactora Negotiation API")
app.include_router(practice_router)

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


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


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