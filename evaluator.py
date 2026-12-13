"""
Negotiation decision engine.

Example:
    from evaluator import NegotiationEvaluator

    engine = NegotiationEvaluator(
        role="seller",
        min_offer=700,
        max_offer=1000,
        target_offer=850,
    )
    result = engine.evaluate(650)
    print(result)

The configured range is the range this participant is willing to accept.
For a seller, min_offer is normally the lowest acceptable price.
For a buyer, max_offer is normally the highest acceptable price.
"""

from __future__ import annotations

from dataclasses import dataclass, asdict
from datetime import datetime, timezone
from enum import Enum
from typing import Any, Dict, List, Optional, Union
import math


Number = Union[int, float]


class Decision(str, Enum):
    ACCEPT = "ACCEPT"
    COUNTER = "COUNTER"
    REJECT = "REJECT"


class NegotiationStatus(str, Enum):
    OPEN = "OPEN"
    AGREEMENT = "AGREEMENT"
    BREAKDOWN = "BREAKDOWN"


@dataclass
class OfferRecord:
    round_number: int
    offer: float
    decision: str
    counter_offer: Optional[float]
    reason: str
    timestamp: str


@dataclass
class EvaluationResult:
    decision: str
    status: str
    offer: float
    counter_offer: Optional[float]
    round_number: int
    reason: str

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


class NegotiationEvaluator:
    """Validates offers and decides whether to accept, counter, or reject."""

    def __init__(
        self,
        role: str,
        min_offer: Number,
        max_offer: Number,
        target_offer: Optional[Number] = None,
        max_rounds: int = 10,
        absolute_min: Number = 0,
        absolute_max: Optional[Number] = None,
        concession_step: Optional[Number] = None,
    ) -> None:
        role = role.lower().strip()
        if role not in {"buyer", "seller"}:
            raise ValueError("role must be either 'buyer' or 'seller'")
        self._validate_number(min_offer, "min_offer")
        self._validate_number(max_offer, "max_offer")
        if min_offer > max_offer:
            raise ValueError("min_offer cannot be greater than max_offer")
        if target_offer is None:
            target_offer = (float(min_offer) + float(max_offer)) / 2
        self._validate_number(target_offer, "target_offer")
        if not min_offer <= target_offer <= max_offer:
            raise ValueError("target_offer must be inside the acceptable range")
        if not isinstance(max_rounds, int) or isinstance(max_rounds, bool) or max_rounds < 1:
            raise ValueError("max_rounds must be a positive integer")
        self._validate_number(absolute_min, "absolute_min", allow_zero=True)
        if absolute_max is not None:
            self._validate_number(absolute_max, "absolute_max")
            if absolute_max < absolute_min:
                raise ValueError("absolute_max cannot be below absolute_min")
        if concession_step is not None:
            self._validate_number(concession_step, "concession_step")
        self.role = role
        self.min_offer = float(min_offer)
        self.max_offer = float(max_offer)
        self.target_offer = float(target_offer)
        self.max_rounds = max_rounds
        self.absolute_min = float(absolute_min)
        self.absolute_max = float(absolute_max) if absolute_max is not None else None
        self.concession_step = float(concession_step) if concession_step is not None else None
        self.history: List[OfferRecord] = []
        self.status = NegotiationStatus.OPEN

    @staticmethod
    def _validate_number(value: Any, name: str, allow_zero: bool = False) -> None:
        if isinstance(value, bool) or not isinstance(value, (int, float)):
            raise ValueError(f"{name} must be a number")
        if not math.isfinite(float(value)):
            raise ValueError(f"{name} must be finite")
        if value < 0 if allow_zero else value <= 0:
            qualifier = "zero or greater" if allow_zero else "greater than zero"
            raise ValueError(f"{name} must be {qualifier}")

    def _validate_offer(self, offer: Any) -> float:
        self._validate_number(offer, "offer")
        amount = float(offer)
        if amount < self.absolute_min:
            raise ValueError(f"Offer is below the absolute minimum ({self.absolute_min:g})")
        if self.absolute_max is not None and amount > self.absolute_max:
            raise ValueError(f"Offer exceeds the absolute maximum ({self.absolute_max:g})")
        return amount

    def evaluate(self, offer: Number) -> EvaluationResult:
        """Evaluate one incoming offer and add it to the negotiation history."""
        if self.status != NegotiationStatus.OPEN:
            raise RuntimeError(f"Negotiation is already {self.status.value.lower()}")
        amount = self._validate_offer(offer)
        round_number = len(self.history) + 1

        if self.min_offer <= amount <= self.max_offer:
            decision = Decision.ACCEPT
            counter = None
            reason = "Offer is within the participant's acceptable range."
            self.status = NegotiationStatus.AGREEMENT
        else:
            counter = self._make_counter(amount, round_number)
            if counter is None:
                decision = Decision.REJECT
                reason = "No valid counteroffer is possible within the configured limits."
                self.status = NegotiationStatus.BREAKDOWN
            else:
                decision = Decision.COUNTER
                reason = "Offer is outside the acceptable range; a counteroffer is proposed."
                if round_number >= self.max_rounds:
                    # The final allowed response is a rejection if agreement was not reached.
                    decision = Decision.REJECT
                    counter = None
                    reason = "Maximum negotiation rounds reached without an agreement."
                    self.status = NegotiationStatus.BREAKDOWN

        record = OfferRecord(
            round_number=round_number,
            offer=amount,
            decision=decision.value,
            counter_offer=counter,
            reason=reason,
            timestamp=datetime.now(timezone.utc).isoformat(),
        )
        self.history.append(record)
        return EvaluationResult(
            decision=decision.value,
            status=self.status.value,
            offer=amount,
            counter_offer=counter,
            round_number=round_number,
            reason=reason,
        )

    def _make_counter(self, offer: float, round_number: int) -> Optional[float]:
        """Move a counter gradually from the target toward the incoming offer."""
        if self.role == "seller":
            # Seller counters upward when the buyer's offer is below the minimum.
            if offer >= self.min_offer:
                return None
            floor = self.min_offer
            start = self.target_offer
            direction = -1
        else:
            # Buyer counters downward when the seller's asking price is above the maximum.
            if offer <= self.max_offer:
                return None
            floor = self.max_offer
            start = self.target_offer
            direction = 1

        if self.concession_step is not None:
            step = self.concession_step
        else:
            # Default: reduce the gap by 25% each round, with a small minimum movement.
            gap = abs(start - offer)
            step = max(gap * 0.25, 0.01)

        movement = step * round_number
        if self.role == "seller":
            candidate = max(floor, start - movement)
            # A counter must be above the other party's offer to remain meaningful.
            if candidate <= offer:
                candidate = floor
        else:
            candidate = min(floor, start + movement)
            if candidate >= offer:
                candidate = floor

        candidate = round(candidate, 2)
        if candidate < self.absolute_min:
            return None
        if self.absolute_max is not None and candidate > self.absolute_max:
            return None
        if self.role == "seller" and candidate < self.min_offer:
            return None
        if self.role == "buyer" and candidate > self.max_offer:
            return None
        return candidate

    def record_opponent_counter(self, offer: Number) -> EvaluationResult:
        """Alias for evaluate(), useful when processing a counter from the other party."""
        return self.evaluate(offer)

    def get_history(self) -> List[Dict[str, Any]]:
        return [asdict(item) for item in self.history]

    def get_summary(self) -> Dict[str, Any]:
        return {
            "role": self.role,
            "status": self.status.value,
            "rounds_used": len(self.history),
            "max_rounds": self.max_rounds,
            "agreement_reached": self.status == NegotiationStatus.AGREEMENT,
            "last_offer": self.history[-1].offer if self.history else None,
            "history": self.get_history(),
        }

    def close_negotiation(self, reason: str = "Negotiation closed by user.") -> None:
        """Manually end an open negotiation as a breakdown."""
        if self.status == NegotiationStatus.OPEN:
            self.status = NegotiationStatus.BREAKDOWN
