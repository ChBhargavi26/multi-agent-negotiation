"""
Concession strategies for a negotiation.

Strategies return a suggested counteroffer. They do not accept/reject offers;
that decision belongs to NegotiationEvaluator.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
import math
from typing import Optional


class Strategy(str, Enum):
    LINEAR = "linear"
    GRADUAL = "gradual"
    FIRM = "firm"


@dataclass
class ConcessionStrategy:
    role: str
    minimum: float
    maximum: float
    target: float
    strategy: Strategy = Strategy.GRADUAL
    max_rounds: int = 10
    concession_rate: float = 0.25

    def __post_init__(self) -> None:
        self.role = self.role.lower().strip()
        if self.role not in {"buyer", "seller"}:
            raise ValueError("role must be 'buyer' or 'seller'")
        values = (self.minimum, self.maximum, self.target, self.concession_rate)
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) for v in values):
            raise ValueError("Strategy values must be finite numbers")
        if self.minimum <= 0 or self.maximum < self.minimum:
            raise ValueError("Require 0 < minimum <= maximum")
        if not self.minimum <= self.target <= self.maximum:
            raise ValueError("target must be inside [minimum, maximum]")
        if self.max_rounds < 1:
            raise ValueError("max_rounds must be positive")
        if not 0 < self.concession_rate <= 1:
            raise ValueError("concession_rate must be in (0, 1]")
        if isinstance(self.strategy, str):
            self.strategy = Strategy(self.strategy.lower())

    def suggest(self, incoming_offer: float, round_number: int) -> Optional[float]:
        """Return a valid counteroffer, or None if the offer should not be countered."""
        if isinstance(incoming_offer, bool) or not isinstance(incoming_offer, (int, float)):
            raise ValueError("incoming_offer must be numeric")
        if not math.isfinite(incoming_offer) or incoming_offer <= 0:
            raise ValueError("incoming_offer must be a positive finite number")
        if not isinstance(round_number, int) or round_number < 1:
            raise ValueError("round_number must be a positive integer")
        if self.minimum <= incoming_offer <= self.maximum:
            return None
        if round_number >= self.max_rounds:
            return None

        gap = abs(self.target - incoming_offer)
        if self.strategy == Strategy.FIRM:
            fraction = min(0.10 * round_number, 0.30)
        elif self.strategy == Strategy.LINEAR:
            fraction = min(round_number / self.max_rounds, 1.0)
        else:
            fraction = min(self.concession_rate * round_number, 0.75)

        # Seller moves down from target; buyer moves up from target.
        if self.role == "seller":
            proposed = self.target - (gap * fraction)
            proposed = max(self.minimum, proposed)
            # Never counter at or below the incoming buyer offer.
            if proposed <= incoming_offer:
                proposed = self.minimum
        else:
            proposed = self.target + (gap * fraction)
            proposed = min(self.maximum, proposed)
            # Never counter at or above the incoming seller asking price.
            if proposed >= incoming_offer:
                proposed = self.maximum

        proposed = round(float(proposed), 2)
        if not self.minimum <= proposed <= self.maximum:
            return None
        return proposed
