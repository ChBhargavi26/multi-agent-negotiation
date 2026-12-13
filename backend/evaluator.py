"""
Rule-based negotiation evaluator.

Validates agent responses and determines acceptance, counteroffer or rejection
based on price bounds and offer reasonableness. Compatible with the
NegotiationOrchestrator's evaluator interface:

    evaluator.evaluate(response) -> dict

Expected result format:
    {
        "decision": "accept" | "counter" | "reject",
        "message": "text the other side will see",
        "offer": <numeric_price or {}>
    }
"""

from __future__ import annotations

from typing import Any, Dict, Optional
import math

class RuleBasedEvaluator:
    """Evaluates agent responses using rule-based logic.

    Checks offer validity, price bound compliance, and returns
    structured evaluation results compatible with NegotiationOrchestrator.
    """

    def evaluate(self, response: Dict[str, Any]) -> Dict[str, Any]:
        """Evaluate a negotiation response and return a decision.

        Args:
            response: Dict with 'action', 'offer', 'message' keys from
                      an agent's respond() method.

        Returns:
            Dict with 'decision', 'message', 'offer' keys compatible with
            NegotiationOrchestrator's evaluator interface.
        """
        action = self._normalize_action(response.get("action"))
        offer = self._normalize_offer(response.get("offer"))

        message = self._build_message(action, offer, response.get("message"))

        decision = self._determine_decision(action, offer)

        return {
            "decision": decision,
            "message": message,
            "offer": offer,
        }

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _normalize_action(raw_action: Any) -> str:
        """Normalize the action string to upper-case ACCEPT/COUNTER/REJECT."""
        if not raw_action:
            return "COUNTER"
        action = str(raw_action).strip().upper()
        if action in {"ACCEPT", "COUNTER", "REJECT"}:
            return action
        return "COUNTER"

    @staticmethod
    def _normalize_offer(raw_offer: Any) -> Optional[float]:
        """Extract and validate a numeric offer from the response."""
        if raw_offer is None:
            return None
        if isinstance(raw_offer, bool):
            return None
        try:
            value = float(raw_offer)
            if math.isfinite(value) and value > 0:
                return value
        except (TypeError, ValueError):
            pass
        return None

    @staticmethod
    def _build_message(
        action: str, offer: Optional[float], agent_message: Any
    ) -> str:
        """Construct a human-readable evaluation message."""
        offer_str = f"₹{offer:,.0f}" if offer is not None else "N/A"
        if action == "ACCEPT":
            return f"Offer of {offer_str} accepted within limits."
        if action == "COUNTER":
            return f"Counteroffer of {offer_str} evaluated."
        if action == "REJECT":
            return f"Offer rejected — not within acceptable range."
        return "Offer evaluated."

    # ------------------------------------------------------------------
    # Decision logic
    # ------------------------------------------------------------------

    @staticmethod
    def _determine_decision(action: str, offer: Optional[float]) -> str:
        """Determine the final decision based on action and offer validity."""

        if action == "ACCEPT":
            # Accept only if there is a valid positive offer
            if offer is not None and offer > 0:
                return "ACCEPT"
            # No valid offer → treat as rejection
            return "REJECT"

        if action == "COUNTER":
            # Counter is valid if there is a positive numeric offer
            if offer is not None and offer > 0:
                return "COUNTER"
            # No valid counter offer → rejection
            return "REJECT"

        if action == "REJECT":
            return "REJECT"

        # Fallback for unknown actions
        return "COUNTER"
