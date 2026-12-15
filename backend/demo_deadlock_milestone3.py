"""Reproducible Milestone 3 demonstration script via FastAPI TestClient (/negotiate/run).

Run from repo root or backend/:
    python backend/demo_deadlock_milestone3.py
"""

from __future__ import annotations

import json
import os
import sys
from unittest.mock import patch

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from fastapi.testclient import TestClient

import agents
import main
from orchestrator import NegotiationOrchestrator

client = TestClient(main.app)


def _print_case(title: str, response_data: dict) -> None:
    print("=" * 72)
    print(title)
    print("=" * 72)
    print(json.dumps(response_data, indent=2, ensure_ascii=False))
    print()


def demo_1_agreement_reached() -> None:
    replies = iter([
        {"decision": "counter", "offer": {"price": 44000}, "message": "I offer ₹44,000.", "reasoning": "Open."},
        {"decision": "counter", "offer": {"price": 56000}, "message": "My asking price is ₹56,000.", "reasoning": "Ask."},
        {"decision": "counter", "offer": {"price": 49000}, "message": "I can raise to ₹49,000.", "reasoning": "Step up."},
        {"decision": "counter", "offer": {"price": 50000}, "message": "I can come down to ₹50,000.", "reasoning": "Concede."},
        {"decision": "accept", "offer": {"price": 50000}, "message": "₹50,000 works. Deal!", "reasoning": "Within budget."},
    ])
    with patch.object(agents, "get_agent_reply_safe", side_effect=lambda *a, **k: next(replies)):
        res = client.post(
            "/negotiate/run",
            json={
                "scenario": "Vendor Pricing Negotiation: Enterprise laptop purchase",
                "buyer": {"target_price": 44000, "max_budget": 52000, "personality": "balanced"},
                "seller": {"asking_price": 56000, "min_price": 48000, "personality": "collaborative"},
                "max_rounds": 5,
            },
        )
    _print_case("DEMO 1: AGREEMENT_REACHED", res.json())


def demo_2_repeated_offers_deadlock_detection() -> None:
    # Repeated offers with non-overlapping limits -> deadlock detected and terminated.
    def repeating_llm(prompt, system_instruction=None):
        if "BUYER" in (system_instruction or ""):
            return {"decision": "counter", "offer": {"price": 42000}, "message": "Firm at ₹42,000.", "reasoning": "Ceiling."}
        return {"decision": "counter", "offer": {"price": 52000}, "message": "Firm at ₹52,000.", "reasoning": "Floor."}

    with patch.object(agents, "get_agent_reply_safe", side_effect=repeating_llm):
        res = client.post(
            "/negotiate/run",
            json={
                "scenario": "Job Offer Negotiation: Compensation deadlock",
                "buyer": {"target_price": 38000, "max_budget": 42000, "personality": "aggressive"},
                "seller": {"asking_price": 58000, "min_price": 52000, "personality": "aggressive"},
                "max_rounds": 6,
            },
        )
    _print_case("DEMO 2: REPEATED OFFERS -> DEADLOCK_DETECTED", res.json())


def demo_3_deadlock_resolution_succeeds() -> None:
    # Buyer oscillates (43k -> 45k -> 43k), deadlock is detected, resolution nudges both sides to agreement.
    buyer_turns = iter([
        {"decision": "counter", "offer": {"price": 43000}, "message": "Starting at ₹43,000.", "reasoning": "Open."},
        {"decision": "counter", "offer": {"price": 45000}, "message": "Moving to ₹45,000.", "reasoning": "Step."},
        {"decision": "counter", "offer": {"price": 43000}, "message": "Going back to ₹43,000.", "reasoning": "Oscillate."},
        {"decision": "counter", "offer": {"price": 43000}, "message": "Still ₹43,000.", "reasoning": "Stubborn."},
        {"decision": "accept", "offer": {"price": 48800}, "message": "Agreed at ₹48,800.", "reasoning": "Resolved."},
    ])
    seller_turns = iter([
        {"decision": "counter", "offer": {"price": 57000}, "message": "Asking ₹57,000.", "reasoning": "Open."},
        {"decision": "counter", "offer": {"price": 55000}, "message": "Offering ₹55,000.", "reasoning": "Step."},
        {"decision": "counter", "offer": {"price": 54999}, "message": "₹54,999.", "reasoning": "Negligible move."},
        {"decision": "counter", "offer": {"price": 48800}, "message": "I can meet near your offer at ₹48,800.", "reasoning": "Resolve."},
    ])

    def route_llm(prompt, system_instruction=None):
        if "BUYER" in (system_instruction or ""):
            return next(buyer_turns, {"error": "use concession fallback"})
        return next(seller_turns, {"error": "use concession fallback"})

    with patch.object(agents, "get_agent_reply_safe", side_effect=route_llm):
        res = client.post(
            "/negotiate/run",
            json={
                "scenario": "Vendor Pricing Negotiation: Deadlock recovery",
                "buyer": {"target_price": 43000, "max_budget": 52000, "personality": "balanced"},
                "seller": {"asking_price": 57000, "min_price": 48000, "personality": "collaborative"},
                "max_rounds": 6,
            },
        )
    _print_case("DEMO 3: DEADLOCK RESOLUTION SUCCEEDS -> AGREEMENT_REACHED", res.json())


def demo_4_resolution_fails_and_terminates() -> None:
    # Directly demonstrate orchestrator with scripted agents that refuse to move even after resolution prompt.
    class StubbornAgent:
        def __init__(self, offer, msg):
            self.offer = offer
            self.msg = msg

        def respond(self, history):
            return {"action": "COUNTER", "offer": self.offer, "message": self.msg}

    orch = NegotiationOrchestrator(
        buyer=StubbornAgent(42000, "Holding firm at ₹42,000."),
        seller=StubbornAgent(58000, "Holding firm at ₹58,000."),
        max_rounds=6,
        enable_deadlock_detection=True,
        enable_deadlock_resolution=True,
        max_resolution_attempts=1,
    )
    result = orch.run_negotiation()
    _print_case("DEMO 4: RESOLUTION ATTEMPT FAILS -> DEADLOCK_DETECTED", result)


def demo_5_max_rounds_reached() -> None:
    replies = iter([
        {"decision": "counter", "offer": {"price": 40000}, "message": "₹40,000", "reasoning": "R1 buyer."},
        {"decision": "counter", "offer": {"price": 60000}, "message": "₹60,000", "reasoning": "R1 seller."},
        {"decision": "counter", "offer": {"price": 42000}, "message": "₹42,000", "reasoning": "R2 buyer."},
        {"decision": "counter", "offer": {"price": 58000}, "message": "₹58,000", "reasoning": "R2 seller."},
    ])
    with patch.object(agents, "get_agent_reply_safe", side_effect=lambda *a, **k: next(replies)):
        res = client.post(
            "/negotiate/run",
            json={
                "scenario": "Project Budget Allocation: Q4 hardware budget",
                "buyer": {"target_price": 40000, "max_budget": 52000, "personality": "aggressive"},
                "seller": {"asking_price": 60000, "min_price": 48000, "personality": "aggressive"},
                "max_rounds": 2,
            },
        )
    _print_case("DEMO 5: MAX_ROUNDS_REACHED", res.json())


if __name__ == "__main__":
    demo_1_agreement_reached()
    demo_2_repeated_offers_deadlock_detection()
    demo_3_deadlock_resolution_succeeds()
    demo_4_resolution_fails_and_terminates()
    demo_5_max_rounds_reached()
