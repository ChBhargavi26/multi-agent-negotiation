"""Milestone 4 End-to-End Test Suite.

Covers:
- Both modes: AI vs AI (/negotiate/run) and Human vs AI Practice Mode (/practice/turn)
- All 3 core scenarios: Vendor Pricing Negotiation, Job Offer Negotiation, Project Budget Allocation
- All 4x4 personality combinations: aggressive, collaborative, risk-averse, balanced
- Deadlock detection & resolution integration (/deadlock/check)
"""

from __future__ import annotations

import os
import sys
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import agents
from concession import ConcessionStrategy
import main
import practice

client = TestClient(main.app)

SCENARIOS = [
    "Vendor Pricing Negotiation",
    "Job Offer Negotiation",
    "Project Budget Allocation",
]

PERSONALITIES = [
    "aggressive",
    "collaborative",
    "risk-averse",
    "balanced",
]


def _concession_llm_stub(
    *,
    buyer_target: float,
    buyer_max: float,
    seller_asking: float,
    seller_min: float,
    buyer_personality: str,
    seller_personality: str,
):
    """Deterministic LLM stand-in driven by ConcessionStrategy for E2E matrix tests."""
    state = {"buyer": None, "seller": None}

    def _reply(prompt: str, system_instruction: str | None = None):
        is_buyer = "BUYER" in (system_instruction or "").upper()
        if is_buyer:
            move = ConcessionStrategy.suggest_buyer_move(
                target_price=buyer_target,
                max_budget=buyer_max,
                last_own_offer=state["buyer"],
                last_opponent_offer=state["seller"],
                personality=buyer_personality,
            )
            state["buyer"] = move["offer"]
            return {
                "decision": move["action"].lower(),
                "offer": {"price": move["offer"]},
                "message": f"Buyer ({buyer_personality}) proposes ₹{move['offer']:,.0f}.",
                "reasoning": move["reason"],
            }

        move = ConcessionStrategy.suggest_seller_move(
            asking_price=seller_asking,
            min_price=seller_min,
            last_own_offer=state["seller"],
            last_opponent_offer=state["buyer"],
            personality=seller_personality,
        )
        state["seller"] = move["offer"]
        return {
            "decision": move["action"].lower(),
            "offer": {"price": move["offer"]},
            "message": f"Seller ({seller_personality}) proposes ₹{move['offer']:,.0f}.",
            "reasoning": move["reason"],
        }

    return _reply


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_e2e_ai_vs_ai_all_three_scenarios(scenario):
    stub = _concession_llm_stub(
        buyer_target=45000,
        buyer_max=60000,
        seller_asking=68000,
        seller_min=50000,
        buyer_personality="balanced",
        seller_personality="collaborative",
    )

    with patch.object(agents, "get_agent_reply_safe", side_effect=stub):
        res = client.post(
            "/negotiate/run",
            json={
                "scenario": scenario,
                "buyer": {
                    "target_price": 45000,
                    "max_budget": 60000,
                    "personality": "balanced",
                    "communication_style": "Professional",
                },
                "seller": {
                    "asking_price": 68000,
                    "min_price": 50000,
                    "personality": "collaborative",
                    "communication_style": "Friendly and cooperative",
                },
                "max_rounds": 8,
            },
        )

    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "AGREEMENT_REACHED"
    assert 50000 <= data["final_offer"] <= 60000
    assert len(data["history"]) >= 2


@pytest.mark.parametrize("buyer_p", PERSONALITIES)
@pytest.mark.parametrize("seller_p", PERSONALITIES)
def test_e2e_ai_vs_ai_all_personality_combinations(buyer_p, seller_p):
    stub = _concession_llm_stub(
        buyer_target=42000,
        buyer_max=58000,
        seller_asking=64000,
        seller_min=48000,
        buyer_personality=buyer_p,
        seller_personality=seller_p,
    )

    with patch.object(agents, "get_agent_reply_safe", side_effect=stub):
        res = client.post(
            "/negotiate/run",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "buyer": {
                    "target_price": 42000,
                    "max_budget": 58000,
                    "personality": buyer_p,
                },
                "seller": {
                    "asking_price": 64000,
                    "min_price": 48000,
                    "personality": seller_p,
                },
                "max_rounds": 10,
            },
        )

    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "AGREEMENT_REACHED"
    assert 48000 <= data["final_offer"] <= 58000

    # Verify history passes /deadlock/check cleanly with structured output
    dl_res = client.post(
        "/deadlock/check",
        json={
            "history": data["history"],
            "buyer_target": 42000,
            "buyer_max_budget": 58000,
            "seller_asking": 64000,
            "seller_min_price": 48000,
            "buyer_personality": buyer_p,
            "seller_personality": seller_p,
        },
    )
    assert dl_res.status_code == 200
    assert "detected" in dl_res.json()


@pytest.mark.parametrize("scenario", SCENARIOS)
@pytest.mark.parametrize("ai_personality", PERSONALITIES)
def test_e2e_practice_mode_both_roles_all_scenarios_and_personalities(scenario, ai_personality):
    # 1. Human as Buyer vs AI Seller (using local rule-based fallback across 2 rounds -> agree)
    r1 = client.post(
        "/practice/turn",
        json={
            "scenario": scenario,
            "ai": {
                "role": "seller",
                "goal_price": 70000,
                "limit_price": 52000,
                "personality": ai_personality,
                "communication_style": "Professional",
            },
            "history": [],
            "human_offer": 48000,
            "human_message": "Can we start at 48,000?",
            "round_no": 1,
            "max_rounds": 5,
            "use_fallback": True,
        },
    )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["decision"] == "counter"
    assert d1["offer"] == 52000
    assert d1["status"] == "IN_PROGRESS"

    r2 = client.post(
        "/practice/turn",
        json={
            "scenario": scenario,
            "ai": {
                "role": "seller",
                "goal_price": 70000,
                "limit_price": 52000,
                "personality": ai_personality,
            },
            "history": [
                {"speaker": "human", "message": "Can we start at 48,000?", "offer": 48000, "action": "COUNTER"},
                {"speaker": "ai", "message": d1["message"], "offer": d1["offer"], "action": "COUNTER"},
            ],
            "human_offer": 70000,
            "human_message": "I can agree to 70,000.",
            "round_no": 2,
            "max_rounds": 5,
            "use_fallback": True,
        },
    )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["status"] == "AGREEMENT_REACHED"
    assert d2["final_offer"] == 70000

    # 2. Human as Seller vs AI Buyer (mocked Gemini reply + limit validation)
    with patch.object(
        practice,
        "get_agent_reply",
        return_value={
            "decision": "counter",
            "offer": {"price": 50000},
            "message": "We can offer ₹50,000.",
            "reasoning": "Within buyer max budget.",
        },
    ):
        r_buyer = client.post(
            "/practice/turn",
            json={
                "scenario": scenario,
                "ai": {
                    "role": "buyer",
                    "goal_price": 45000,
                    "limit_price": 55000,
                    "personality": ai_personality,
                },
                "history": [],
                "human_offer": 60000,
                "human_message": "My asking price is 60,000.",
                "round_no": 1,
                "max_rounds": 5,
            },
        )
    assert r_buyer.status_code == 200
    db = r_buyer.json()
    assert db["decision"] == "counter"
    assert db["offer"] == 50000
    assert db["status"] == "IN_PROGRESS"
