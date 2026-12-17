"""Comprehensive tests for Deadlock Detection, Deadlock Resolution, Scenarios, and AI vs AI mode."""

import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import pytest

from agents import BuyerAgent, SellerAgent
from evaluator import RuleBasedEvaluator
from orchestrator import NegotiationOrchestrator


class SequenceAgent:
    """Deterministic scripted agent supporting optional deadlock context inspection."""

    def __init__(self, responses, resolve_with=None):
        self.responses = list(responses)
        self.resolve_with = list(resolve_with or [])
        self.deadlock_contexts = []
        self._active_context = None

    def set_deadlock_context(self, context):
        self._active_context = context
        if context is not None:
            self.deadlock_contexts.append(dict(context))

    def respond(self, history):
        if self._active_context is not None and self.resolve_with:
            return self.resolve_with.pop(0)
        if not self.responses:
            return {"action": "COUNTER", "offer": 50000, "message": "Holding."}
        return self.responses.pop(0)


# ======================================================================
# A. DEADLOCK DETECTION TESTS (all 8 required scenarios)
# ======================================================================


def test_detection_1_repeated_buyer_offers():
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 40000, "message": "40k"},
        {"action": "COUNTER", "offer": 40000, "message": "Still 40k"},
        {"action": "COUNTER", "offer": 40000, "message": "Firm 40k"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 60000, "message": "60k"},
        {"action": "COUNTER", "offer": 59000, "message": "59k"},
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=5,
        enable_deadlock_resolution=False,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_type"] == "repeated_buyer"
    assert result["deadlock_round"] == 3
    assert "Buyer repeated" in result["deadlock_reason"]


def test_detection_2_repeated_seller_offers():
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 40000, "message": "40k"},
        {"action": "COUNTER", "offer": 41000, "message": "41k"},
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 60000, "message": "60k"},
        {"action": "COUNTER", "offer": 60000, "message": "Still 60k"},
        {"action": "COUNTER", "offer": 60000, "message": "Firm 60k"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=5,
        enable_deadlock_resolution=False,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_type"] == "repeated_seller"
    assert result["deadlock_round"] == 3
    assert "Seller repeated" in result["deadlock_reason"]


def test_detection_3_repeated_offers_from_both_agents():
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=6,
        enable_deadlock_resolution=False,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_type"] in {"repeated_buyer", "repeated_both"}
    assert result["deadlock_round"] == 3


def test_detection_4_lack_of_progress_negligible_concessions():
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 40000, "message": "40k"},
        {"action": "COUNTER", "offer": 40010, "message": "40,010"},
        {"action": "COUNTER", "offer": 40020, "message": "40,020"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 60000, "message": "60k"},
        {"action": "COUNTER", "offer": 59990, "message": "59,990"},
        {"action": "COUNTER", "offer": 59980, "message": "59,980"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=6,
        enable_deadlock_resolution=False,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_type"] == "no_progress"
    assert "meaningful progress" in result["deadlock_reason"]


def test_detection_5_stagnant_negotiation_after_initial_progress():
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 40000, "message": "40k"},
        {"action": "COUNTER", "offer": 45000, "message": "45k"},
        {"action": "COUNTER", "offer": 45000, "message": "45k"},
        {"action": "COUNTER", "offer": 45000, "message": "45k"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 60000, "message": "60k"},
        {"action": "COUNTER", "offer": 55000, "message": "55k"},
        {"action": "COUNTER", "offer": 55000, "message": "55k"},
        {"action": "COUNTER", "offer": 55000, "message": "55k"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=6,
        enable_deadlock_resolution=False,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_round"] == 4
    assert result["deadlock_events"]


def test_detection_6_oscillating_offers():
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 46000, "message": "46k"},
        {"action": "COUNTER", "offer": 42000, "message": "Back to 42k"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 54000, "message": "54k"},
        {"action": "COUNTER", "offer": 56000, "message": "56k"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=6,
        enable_deadlock_resolution=False,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_type"] == "oscillation"
    assert "Oscillating" in result["deadlock_reason"]


def test_detection_7_genuinely_converging_offers_do_not_trigger_deadlock():
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 40000, "message": "40k"},
        {"action": "COUNTER", "offer": 44000, "message": "44k"},
        {"action": "COUNTER", "offer": 48000, "message": "48k"},
        {"action": "ACCEPT", "offer": 50000, "message": "Deal at 50k"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 60000, "message": "60k"},
        {"action": "COUNTER", "offer": 55000, "message": "55k"},
        {"action": "COUNTER", "offer": 50000, "message": "50k"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=6,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.AGREEMENT_REACHED
    assert result["final_offer"] == 50000
    assert result["deadlock_detected"] is False
    assert result["deadlock_events"] == []


def test_detection_8_maximum_round_termination():
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 40000, "message": "40k"},
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 44000, "message": "44k"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 60000, "message": "60k"},
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 56000, "message": "56k"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=3,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.MAX_ROUNDS_REACHED
    assert result["deadlock_detected"] is False
    assert result["current_round"] == 3
    assert result["rounds_completed"] == 3


# ======================================================================
# B. DEADLOCK RESOLUTION TESTS (all 8 required scenarios)
# ======================================================================


def test_resolution_1_successful_concession_breaks_deadlock():
    # LLM oscillates / stalls initially, then deadlock resolution triggers Agent concession to agreement.
    buyer_replies = iter([
        {"decision": "counter", "offer": {"price": 43000}, "message": "43k", "reasoning": "Open"},
        {"decision": "counter", "offer": {"price": 45000}, "message": "45k", "reasoning": "Small step"},
        {"decision": "counter", "offer": {"price": 43000}, "message": "Back to 43k", "reasoning": "Oscillate"},
        # During deadlock resolution, LLM still tries to stall -> agent enforces progressive concession!
        {"decision": "counter", "offer": {"price": 43000}, "message": "Still 43k", "reasoning": "Stubborn"},
        {"decision": "accept", "offer": {"price": 50000}, "message": "Accept 50k", "reasoning": "Deal"},
    ])
    seller_replies = iter([
        {"decision": "counter", "offer": {"price": 57000}, "message": "57k", "reasoning": "Open"},
        {"decision": "counter", "offer": {"price": 55000}, "message": "55k", "reasoning": "Step"},
        # During deadlock resolution, LLM tries negligible 54999 -> agent enforces deadlock concession!
        {"decision": "counter", "offer": {"price": 54999}, "message": "54999", "reasoning": "Tiny move"},
        {"decision": "counter", "offer": {"price": 50000}, "message": "50k", "reasoning": "Final"},
    ])

    buyer = BuyerAgent(
        scenario="Vendor pricing",
        target_price=43000,
        max_budget=52000,
        personality="balanced",
        llm_fn=lambda *a, **k: next(buyer_replies, {"error": "fallback"}),
    )
    seller = SellerAgent(
        scenario="Vendor pricing",
        asking_price=57000,
        min_price=48000,
        personality="collaborative",
        llm_fn=lambda *a, **k: next(seller_replies, {"error": "fallback"}),
    )

    orch = NegotiationOrchestrator(buyer, seller, RuleBasedEvaluator(), max_rounds=6)
    result = orch.run_negotiation()

    assert result["deadlock_detected"] is True
    assert result["deadlock_resolved"] is True
    assert result["resolution_attempts"] >= 1
    assert result["status"] == NegotiationOrchestrator.AGREEMENT_REACHED
    assert 48000 <= result["final_offer"] <= 52000


def test_resolution_2_successful_compromise_and_3_close_offers():
    # Offers get close (49,000 vs 51,000), stall/oscillate, and compromise near 50,000 resolves it.
    buyer_replies = iter([
        {"decision": "counter", "offer": {"price": 49000}, "message": "49k", "reasoning": "Near top"},
        {"decision": "counter", "offer": {"price": 49500}, "message": "49.5k", "reasoning": "Inch up"},
        {"decision": "counter", "offer": {"price": 49000}, "message": "Back to 49k", "reasoning": "Hold"},
        # After resolution context, compromise anchor ~50k is respected:
        {"decision": "accept", "offer": {"price": 50000}, "message": "Deal at 50k", "reasoning": "Compromise"},
    ])
    seller_replies = iter([
        {"decision": "counter", "offer": {"price": 52000}, "message": "52k", "reasoning": "Ask"},
        {"decision": "counter", "offer": {"price": 51000}, "message": "51k", "reasoning": "Down"},
        {"decision": "counter", "offer": {"price": 50000}, "message": "Meet at 50k", "reasoning": "Compromise"},
    ])

    buyer = BuyerAgent(
        scenario="Close gap deal",
        target_price=45000,
        max_budget=52000,
        personality="balanced",
        llm_fn=lambda *a, **k: next(buyer_replies),
    )
    seller = SellerAgent(
        scenario="Close gap deal",
        asking_price=55000,
        min_price=48000,
        personality="balanced",
        llm_fn=lambda *a, **k: next(seller_replies),
    )

    orch = NegotiationOrchestrator(buyer, seller, RuleBasedEvaluator(), max_rounds=6)
    result = orch.run_negotiation()

    assert result["deadlock_detected"] is True
    assert result["deadlock_resolved"] is True
    assert result["status"] == NegotiationOrchestrator.AGREEMENT_REACHED
    assert result["final_offer"] == 50000
    attempted = [e for e in result["deadlock_events"] if e["event"] == "resolution_attempted"]
    assert attempted and attempted[0]["compromise_offer"] == 50000


def test_resolution_4_no_possible_agreement_non_overlapping_limits():
    # Buyer max_budget=42000 < Seller min_price=50000 -> no ZOPA possible.
    buyer = BuyerAgent(
        scenario="Impossible range",
        target_price=38000,
        max_budget=42000,
        personality="balanced",
        llm_fn=lambda *a, **k: {
            "decision": "counter",
            "offer": {"price": 42000},
            "message": "42k is my absolute max.",
            "reasoning": "At ceiling.",
        },
    )
    seller = SellerAgent(
        scenario="Impossible range",
        asking_price=55000,
        min_price=50000,
        personality="balanced",
        llm_fn=lambda *a, **k: {
            "decision": "counter",
            "offer": {"price": 50000},
            "message": "50k is my floor.",
            "reasoning": "At floor.",
        },
    )

    orch = NegotiationOrchestrator(buyer, seller, RuleBasedEvaluator(), max_rounds=6)
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_resolved"] is False
    assert "No agreement is possible" in result["termination_reason"]


def test_resolution_5_buyer_max_budget_and_6_seller_min_price_protection():
    # Even under deadlock escalation, Buyer never exceeds max_budget and Seller never drops below min_price.
    buyer = BuyerAgent(
        scenario="Budget protection",
        target_price=40000,
        max_budget=46000,
        personality="collaborative",
        llm_fn=lambda *a, **k: {"error": "force fallback"},
    )
    seller = SellerAgent(
        scenario="Floor protection",
        asking_price=60000,
        min_price=50000,
        personality="collaborative",
        llm_fn=lambda *a, **k: {"error": "force fallback"},
    )

    orch = NegotiationOrchestrator(buyer, seller, RuleBasedEvaluator(), max_rounds=6)
    result = orch.run_negotiation()

    buyer_offers = [
        t["offer"]
        for t in result["history"]
        if t["speaker"] == "buyer" and t["action"] != "REJECT" and t["offer"] is not None
    ]
    seller_offers = [
        t["offer"]
        for t in result["history"]
        if t["speaker"] == "seller" and t["action"] != "REJECT" and t["offer"] is not None
    ]

    assert buyer_offers and all(offer <= 46000 for offer in buyer_offers)
    assert seller_offers and all(offer >= 50000 for offer in seller_offers)
    assert result["status"] in {
        NegotiationOrchestrator.NEGOTIATION_FAILED,
        NegotiationOrchestrator.DEADLOCK_DETECTED,
    }


@pytest.mark.parametrize("personality", ["aggressive", "balanced", "collaborative", "risk-averse"])
def test_resolution_7_all_different_agent_personalities(personality):
    # Each personality breaks out of an oscillating stall via resolution and reaches valid agreement.
    buyer_turns = iter([
        {"decision": "counter", "offer": {"price": 43000}, "message": "43k", "reasoning": "Open"},
        {"decision": "counter", "offer": {"price": 45000}, "message": "45k", "reasoning": "Step"},
        {"decision": "counter", "offer": {"price": 43000}, "message": "Back 43k", "reasoning": "Oscillate"},
    ])
    seller_turns = iter([
        {"decision": "counter", "offer": {"price": 57000}, "message": "57k", "reasoning": "Open"},
        {"decision": "counter", "offer": {"price": 55000}, "message": "55k", "reasoning": "Step"},
    ])

    buyer = BuyerAgent(
        scenario="Personality deadlock resolution",
        target_price=43000,
        max_budget=53000,
        personality=personality,
        llm_fn=lambda *a, **k: next(buyer_turns, {"error": "use concession fallback"}),
    )
    seller = SellerAgent(
        scenario="Personality deadlock resolution",
        asking_price=57000,
        min_price=47000,
        personality=personality,
        llm_fn=lambda *a, **k: next(seller_turns, {"error": "use concession fallback"}),
    )

    orch = NegotiationOrchestrator(buyer, seller, RuleBasedEvaluator(), max_rounds=8)
    result = orch.run_negotiation()

    assert result["deadlock_detected"] is True
    assert result["deadlock_resolved"] is True
    assert result["status"] == NegotiationOrchestrator.AGREEMENT_REACHED
    assert 47000 <= result["final_offer"] <= 53000


def test_resolution_8_attempt_failure_and_proper_termination():
    # Agents ignore deadlock resolution guidance and keep repeating -> terminates with DEADLOCK_DETECTED.
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 42000, "message": "Refuse to budge"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 58000, "message": "Refuse to budge"},
    ])

    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=6,
        enable_deadlock_resolution=True,
        max_resolution_attempts=1,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_resolved"] is False
    assert result["resolution_attempts"] == 1
    assert "Deadlock unresolved" in result["termination_reason"]
    event_names = [e["event"] for e in result["deadlock_events"]]
    assert "deadlock_detected" in event_names
    assert "resolution_attempted" in event_names
    assert "resolution_failed" in event_names


# ======================================================================
# C. SCENARIO TESTING & D1. AI vs AI SIMULATION MODE
# ======================================================================


@pytest.mark.parametrize(
    "scenario_name,buyer_target,buyer_max,seller_ask,seller_min",
    [
        ("Vendor Pricing Negotiation", 45000, 55000, 62000, 48000),
        ("Job Offer Negotiation", 85000, 95000, 105000, 88000),
        ("Project Budget Allocation", 120000, 150000, 165000, 130000),
    ],
)
def test_all_three_scenarios_ai_vs_ai_mode(
    scenario_name, buyer_target, buyer_max, seller_ask, seller_min
):
    buyer = BuyerAgent(
        scenario=scenario_name,
        target_price=buyer_target,
        max_budget=buyer_max,
        personality="balanced",
        llm_fn=lambda *a, **k: {"error": "offline deterministic concession"},
    )
    seller = SellerAgent(
        scenario=scenario_name,
        asking_price=seller_ask,
        min_price=seller_min,
        personality="collaborative",
        llm_fn=lambda *a, **k: {"error": "offline deterministic concession"},
    )

    orch = NegotiationOrchestrator(
        buyer=buyer,
        seller=seller,
        evaluator=RuleBasedEvaluator(),
        max_rounds=6,
    )
    result = orch.run_negotiation()

    assert result["status"] == NegotiationOrchestrator.AGREEMENT_REACHED
    assert seller_min <= result["final_offer"] <= buyer_max
    assert result["rounds_completed"] <= 6


def test_detection_varying_price_oscillation_and_multi_turn_cycle():
    # Agents keep changing prices (42k -> 46k -> 43k -> 46.5k vs 58k -> 54k -> 57k -> 53.5k) -> must detect oscillation!
    buyer = SequenceAgent([
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 46000, "message": "46k"},
        {"action": "COUNTER", "offer": 43000, "message": "43k"},
        {"action": "COUNTER", "offer": 46500, "message": "46.5k"},
    ])
    seller = SequenceAgent([
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 54000, "message": "54k"},
        {"action": "COUNTER", "offer": 57000, "message": "57k"},
        {"action": "COUNTER", "offer": 53500, "message": "53.5k"},
    ])
    orch = NegotiationOrchestrator(
        buyer,
        seller,
        RuleBasedEvaluator(),
        max_rounds=5,
        enable_deadlock_resolution=False,
    )
    result = orch.run_negotiation()
    assert result["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert result["deadlock_detected"] is True
    assert result["deadlock_type"] == "oscillation"

    # 3-step return cycle: 42k -> 44k -> 46k -> 42k
    buyer_cycle = SequenceAgent([
        {"action": "COUNTER", "offer": 42000, "message": "42k"},
        {"action": "COUNTER", "offer": 44000, "message": "44k"},
        {"action": "COUNTER", "offer": 46000, "message": "46k"},
        {"action": "COUNTER", "offer": 42000, "message": "Back to 42k"},
    ])
    seller_steady = SequenceAgent([
        {"action": "COUNTER", "offer": 60000, "message": "60k"},
        {"action": "COUNTER", "offer": 58000, "message": "58k"},
        {"action": "COUNTER", "offer": 56000, "message": "56k"},
        {"action": "COUNTER", "offer": 55000, "message": "55k"},
    ])
    orch_cycle = NegotiationOrchestrator(
        buyer_cycle,
        seller_steady,
        RuleBasedEvaluator(),
        max_rounds=5,
        enable_deadlock_resolution=False,
    )
    res_cycle = orch_cycle.run_negotiation()
    assert res_cycle["status"] == NegotiationOrchestrator.DEADLOCK_DETECTED
    assert res_cycle["deadlock_detected"] is True
    assert res_cycle["deadlock_type"] == "oscillation"
