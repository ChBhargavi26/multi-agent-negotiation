"""Demonstration script for the Negotiation Orchestrator Agent.

Run from the backend directory:
    python run_orchestrator.py

This script demonstrates a complete buyer-seller negotiation using:
- BuyerAgent (target: 40000, max: 45000)
- SellerAgent (asking: 60000, min: 40000)
- RuleBasedEvaluator
- NegotiationOrchestrator
"""

from __future__ import annotations

import sys
import os

# Ensure the backend package is importable
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from agents import BuyerAgent, SellerAgent  # type: ignore
from evaluator import RuleBasedEvaluator  # type: ignore
from orchestrator import NegotiationOrchestrator  # type: ignore


def demonstration() -> None:
    """Run a full negotiation demonstration matching the required scenario."""
    
    # ── Configuration ──────────────────────────────────────────────
    scenario = "Laptop negotiation: buyer targets 40000-45000; seller asks 60000, minimum 40000."
    max_rounds = 5
    starting_speaker = "buyer"

    # ── Agents ─────────────────────────────────────────────────────
    buyer = BuyerAgent(
        scenario=scenario,
        target_price=40_000,
        max_budget=45_000,
        personality="balanced",
        communication_style="Professional",
        name="Buyer",
    )

    seller = SellerAgent(
        scenario=scenario,
        asking_price=60_000,
        min_price=40_000,
        personality="balanced",
        communication_style="Professional",
        name="Seller",
    )

    # ── Evaluator ──────────────────────────────────────────────────
    evaluator = RuleBasedEvaluator()

    # ── Orchestrator ───────────────────────────────────────────────
    orch = NegotiationOrchestrator(
        buyer=buyer,
        seller=seller,
        evaluator=evaluator,
        max_rounds=max_rounds,
        starting_speaker=starting_speaker,
    )

    # ── Run negotiation ────────────────────────────────────────────
    result = orch.run_negotiation()

    # ── Present output ─────────────────────────────────────────────
    print("\n===== PACTORA NEGOTIATION DEMONSTRATION =====\n")
    print(f"Scenario: {scenario}")
    print(f"Buyer: target {buyer.target_price:,}, max budget {buyer.max_budget:,}")
    print(f"Seller: asking {seller.asking_price:,}, min acceptable {seller.min_price:,}")
    print(f"Max rounds: {max_rounds} | Starting speaker: {starting_speaker}\n")

    print("===== NEGOTIATION RESULT =====")
    print(f"Status:       {result['status']}")
    offer = result["final_offer"]
    if offer is not None:
        print(f"Final offer:  {offer:,.0f}")
    else:
        print("Final offer:  None")
    print(f"Rounds:       {result['current_round']}/{result['max_rounds']}")
    print(f"Turns:        {result['turns']}")
    print(f"Rounds done:  {result['rounds_completed']}")
    print(f"Reason:       {result['termination_reason']}\n")

    print("===== CONVERSATION HISTORY =====")
    for item in result["history"]:
        item_offer = item.get("offer")
        offer_str = f"{item_offer:,.0f}" if item_offer is not None else "N/A"
        # Replace ₹ with Rs for safe console output, and format message
        message = item["message"].replace("₹", "Rs")
        print(
            f"Round {item['round']:2d} | {item['speaker']:6s} "
            f"[{item['action']:8s}] Offer: {offer_str:>10s} — {message}"
        )

    print("===== EVALUATIONS =====")
    for eval_item in result["evaluations"]:
        eval_offer = eval_item.get("offer")
        eval_offer_str = f"{eval_offer:,.0f}" if eval_offer else "N/A"
        message = eval_item["message"].replace("₹", "Rs")
        print(
            f"Round {eval_item['round']:2d} | {eval_item['speaker']:6s} "
            f"[{eval_item['decision']:8s}] Offer: {eval_offer_str:>10s} — {message}"
        )

    # ── Conclusion ─────────────────────────────────────────────────
    if result["status"] == "AGREEMENT_REACHED":
        print(
            f"\nAgreement reached at {result['final_offer']:,.0f}! "
            f"{result['rounds_completed']} round{'s' if result['rounds_completed'] != 1 else ''} completed.\n"
        )
    else:
        print(f"\nNegotiation {result['termination_reason'].lower()}.\n")


if __name__ == "__main__":
    demonstration()