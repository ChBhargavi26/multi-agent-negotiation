"""Concession strategies, deadlock detection, and deadlock resolution (Milestone 3)."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
import math
from typing import Any, Mapping, Optional, Sequence


PERSONALITY_STEP_RATES: dict[str, float] = {
    "aggressive": 0.15,
    "risk-averse": 0.30,
    "collaborative": 0.35,
    "balanced": 0.50,
}

DEADLOCK_STEP_RATES: dict[str, float] = {
    "aggressive": 0.35,
    "risk-averse": 0.50,
    "collaborative": 0.60,
    "balanced": 0.70,
}

MIN_STEP_FRACTION = 0.20
DEADLOCK_MIN_STEP_FRACTION = 0.35

_PERSONALITY_ALIASES: dict[str, str] = {
    "balanced": "balanced",
    "default": "balanced",
    "aggressive": "aggressive",
    "collaborative": "collaborative",
    "risk-averse": "risk-averse",
    "risk_averse": "risk-averse",
    "risk averse": "risk-averse",
}


def normalize_personality(personality: str | None) -> str:
    """Normalize personality names to one of the four supported profiles."""
    if personality is None or not str(personality).strip():
        return "balanced"
    key = str(personality).strip().lower()
    if key in _PERSONALITY_ALIASES:
        return _PERSONALITY_ALIASES[key]
    raise ValueError(
        f"Unsupported personality {personality!r}. "
        "Supported: Aggressive, Balanced, Collaborative, Risk-averse"
    )


def extract_price(raw_offer: Any) -> Optional[float]:
    """Extract a positive finite numeric price from a scalar, string, or dict."""
    if raw_offer is None or isinstance(raw_offer, bool):
        return None
    if isinstance(raw_offer, (int, float)):
        value = float(raw_offer)
        return value if math.isfinite(value) and value > 0 else None
    if isinstance(raw_offer, Mapping):
        for key in ("price", "amount", "offer", "value"):
            if key in raw_offer:
                extracted = extract_price(raw_offer[key])
                if extracted is not None:
                    return extracted
        if len(raw_offer) == 1:
            return extract_price(next(iter(raw_offer.values())))
        return None
    if isinstance(raw_offer, str):
        cleaned = raw_offer.strip().replace(",", "")
        for symbol in ("₹", "$", "€", "£", "INR", "USD"):
            cleaned = cleaned.replace(symbol, "")
        cleaned = cleaned.strip()
        if not cleaned:
            return None
        try:
            value = float(cleaned)
        except ValueError:
            return None
        return value if math.isfinite(value) and value > 0 else None
    return None


def normalize_price(value: float | int) -> int | float:
    """Round a numeric offer cleanly to 2 decimal places, returning int if whole."""
    rounded = round(float(value), 2)
    if rounded.is_integer():
        return int(rounded)
    return rounded


def format_currency(value: float | int) -> str:
    """Format a price with the platform's rupee symbol."""
    numeric = float(value)
    if numeric.is_integer():
        return f"₹{int(numeric):,}"
    return f"₹{numeric:,.2f}"


class ConcessionStrategy:
    """Calculate personality-aware, limit-safe concessions for buyer and seller."""

    @staticmethod
    def step_rate(personality: str, deadlock_active: bool = False) -> float:
        key = normalize_personality(personality)
        table = DEADLOCK_STEP_RATES if deadlock_active else PERSONALITY_STEP_RATES
        return table[key]

    @classmethod
    def suggest_buyer_move(
        cls,
        *,
        target_price: float,
        max_budget: float,
        last_own_offer: Optional[float],
        last_opponent_offer: Optional[float],
        personality: str = "balanced",
        deadlock_active: bool = False,
        target_compromise: Optional[float] = None,
    ) -> dict[str, Any]:
        """Compute a bounded Buyer move within [target_price, max_budget]."""
        key = normalize_personality(personality)
        rate = cls.step_rate(key, deadlock_active=deadlock_active)
        min_fraction = DEADLOCK_MIN_STEP_FRACTION if deadlock_active else MIN_STEP_FRACTION

        if last_opponent_offer is None:
            anchor_factor = 0.95 if key == "aggressive" else 1.0
            opening = normalize_price(min(max_budget, max(1.0, target_price * anchor_factor)))
            return {
                "action": "COUNTER",
                "offer": opening,
                "reason": "Opening buyer offer near target price.",
            }

        if last_opponent_offer <= target_price:
            accepted = normalize_price(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted,
                "reason": "Seller offer is at or below buyer target price.",
            }

        anchor = last_own_offer if last_own_offer is not None else target_price
        ceiling = min(max_budget, last_opponent_offer)

        if anchor >= max_budget:
            if last_opponent_offer <= max_budget:
                accepted = normalize_price(last_opponent_offer)
                return {
                    "action": "ACCEPT",
                    "offer": accepted,
                    "reason": "Seller offer is within buyer maximum budget.",
                }
            return {
                "action": "REJECT",
                "offer": normalize_price(last_opponent_offer),
                "reason": "Seller offer exceeds buyer maximum budget and no concession room remains.",
            }

        gap = max(0.0, ceiling - anchor)
        min_step = (max_budget - target_price) * min_fraction
        proposed = anchor + max(gap * rate, min_step, 1.0)
        if deadlock_active and target_compromise is not None:
            bounded_compromise = min(max_budget, max(anchor + 1.0, target_compromise))
            if bounded_compromise < last_opponent_offer:
                proposed = max(proposed, bounded_compromise)
        proposed = min(proposed, max_budget)

        if last_opponent_offer <= max_budget and proposed >= last_opponent_offer:
            accepted = normalize_price(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted,
                "reason": "Concession meets seller offer within buyer maximum budget.",
            }

        if proposed >= last_opponent_offer:
            proposed = max(anchor, last_opponent_offer - 1.0)
            if proposed > max_budget or proposed <= anchor:
                return {
                    "action": "REJECT",
                    "offer": normalize_price(last_opponent_offer),
                    "reason": "Seller offer remains above buyer maximum budget.",
                }

        return {
            "action": "COUNTER",
            "offer": normalize_price(proposed),
            "reason": (
                "Deadlock-resolution buyer concession within budget."
                if deadlock_active
                else "Bounded buyer concession within budget."
            ),
        }

    @classmethod
    def suggest_seller_move(
        cls,
        *,
        asking_price: float,
        min_price: float,
        last_own_offer: Optional[float],
        last_opponent_offer: Optional[float],
        personality: str = "balanced",
        deadlock_active: bool = False,
        target_compromise: Optional[float] = None,
    ) -> dict[str, Any]:
        """Compute a bounded Seller move within [min_price, asking_price]."""
        key = normalize_personality(personality)
        rate = cls.step_rate(key, deadlock_active=deadlock_active)
        min_fraction = DEADLOCK_MIN_STEP_FRACTION if deadlock_active else MIN_STEP_FRACTION

        if last_opponent_offer is None:
            opening = normalize_price(asking_price)
            return {
                "action": "COUNTER",
                "offer": opening,
                "reason": "Opening seller ask at asking price.",
            }

        if last_opponent_offer >= asking_price:
            accepted = normalize_price(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted,
                "reason": "Buyer offer meets or exceeds seller asking price.",
            }

        anchor = last_own_offer if last_own_offer is not None else asking_price
        floor = max(min_price, last_opponent_offer)

        if anchor <= min_price:
            if last_opponent_offer >= min_price:
                accepted = normalize_price(last_opponent_offer)
                return {
                    "action": "ACCEPT",
                    "offer": accepted,
                    "reason": "Buyer offer meets seller minimum acceptable price.",
                }
            return {
                "action": "REJECT",
                "offer": normalize_price(last_opponent_offer),
                "reason": "Buyer offer is below seller minimum price and no concession room remains.",
            }

        gap = max(0.0, anchor - floor)
        min_step = (asking_price - min_price) * min_fraction
        proposed = anchor - max(gap * rate, min_step, 1.0)
        if deadlock_active and target_compromise is not None:
            bounded_compromise = max(min_price, min(anchor - 1.0, target_compromise))
            if bounded_compromise > last_opponent_offer:
                proposed = min(proposed, bounded_compromise)
        proposed = max(proposed, min_price)

        if last_opponent_offer >= min_price and proposed <= last_opponent_offer:
            accepted = normalize_price(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted,
                "reason": "Concession meets buyer offer above seller minimum price.",
            }

        if proposed <= last_opponent_offer:
            proposed = min(anchor, last_opponent_offer + 1.0)
            if proposed < min_price or proposed >= anchor:
                return {
                    "action": "REJECT",
                    "offer": normalize_price(last_opponent_offer),
                    "reason": "Buyer offer remains below seller minimum acceptable price.",
                }

        return {
            "action": "COUNTER",
            "offer": normalize_price(proposed),
            "reason": (
                "Deadlock-resolution seller concession above minimum price."
                if deadlock_active
                else "Bounded seller concession above minimum price."
            ),
        }


@dataclass
class DeadlockReport:
    """Structured snapshot of deadlock detection analysis on a conversation."""

    detected: bool = False
    kind: Optional[str] = None
    reason: Optional[str] = None
    round_number: int = 0
    stagnant_rounds: int = 0
    buyer_repeat_count: int = 0
    seller_repeat_count: int = 0
    oscillating_speakers: list[str] = field(default_factory=list)
    last_buyer_offer: Optional[float] = None
    last_seller_offer: Optional[float] = None
    current_gap: Optional[float] = None
    previous_gap: Optional[float] = None

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


class DeadlockDetector:
    """Detect repeated offers, stagnation, lack of progress, and oscillation."""

    def __init__(
        self,
        repeat_threshold: int = 2,
        stagnation_threshold: int = 2,
        min_progress_ratio: float = 0.01,
        tolerance: float = 1e-6,
    ) -> None:
        if repeat_threshold < 1:
            raise ValueError("repeat_threshold must be at least 1")
        if stagnation_threshold < 1:
            raise ValueError("stagnation_threshold must be at least 1")
        if min_progress_ratio < 0:
            raise ValueError("min_progress_ratio must be non-negative")
        self.repeat_threshold = repeat_threshold
        self.stagnation_threshold = stagnation_threshold
        self.min_progress_ratio = min_progress_ratio
        self.tolerance = tolerance

    def _trailing_repeat_count(self, offers: Sequence[float]) -> int:
        if len(offers) < 2:
            return 0
        latest = offers[-1]
        count = 0
        for value in reversed(offers[:-1]):
            if math.isclose(value, latest, rel_tol=0.0, abs_tol=self.tolerance):
                count += 1
            else:
                break
        return count

    def _non_zero_deltas(self, offers: Sequence[float]) -> list[float]:
        deltas: list[float] = []
        for idx in range(1, len(offers)):
            diff = offers[idx] - offers[idx - 1]
            if abs(diff) > self.tolerance:
                deltas.append(diff)
        return deltas

    def _has_recent_reversal(self, offers: Sequence[float]) -> bool:
        deltas = self._non_zero_deltas(offers)
        return (
            len(deltas) >= 2
            and (deltas[-2] * deltas[-1] < 0)
            and (min(offers[:-1]) - self.tolerance <= offers[-1] <= max(offers[:-1]) + self.tolerance)
        )

    def _is_oscillating(self, offers: Sequence[float]) -> bool:
        if len(offers) < 3:
            return False
        # ABA bounce-back or return to any earlier distinct offer (e.g. A -> B -> C -> A).
        if not math.isclose(offers[-1], offers[-2], rel_tol=0.0, abs_tol=self.tolerance):
            for earlier in offers[:-2]:
                if math.isclose(offers[-1], earlier, rel_tol=0.0, abs_tol=self.tolerance):
                    return True
        # Varying-price zigzag oscillation: 2+ consecutive direction reversals that remain inside prior bounds.
        deltas = self._non_zero_deltas(offers)
        if (
            len(deltas) >= 3
            and (deltas[-3] * deltas[-2] < 0)
            and (deltas[-2] * deltas[-1] < 0)
            and (min(offers[:-1]) - self.tolerance <= offers[-1] <= max(offers[:-1]) + self.tolerance)
        ):
            return True
        return False

    @staticmethod
    def _extract_round_gaps(history: Sequence[Mapping[str, Any]]) -> list[tuple[int, float]]:
        """Build ordered (round, gap) snapshots across completed rounds."""
        latest_by_speaker: dict[str, Optional[float]] = {"buyer": None, "seller": None}
        round_snapshots: list[tuple[int, float]] = []
        turns_in_round: dict[int, set[str]] = {}

        for entry in history:
            if not isinstance(entry, Mapping):
                continue
            if str(entry.get("action", "")).strip().upper() == "REJECT":
                continue
            speaker = str(entry.get("speaker", "")).strip().lower()
            if speaker not in {"buyer", "seller"}:
                continue
            price = extract_price(entry.get("offer"))
            if price is not None:
                latest_by_speaker[speaker] = price
            round_no = int(entry.get("round") or 1)
            turns_in_round.setdefault(round_no, set()).add(speaker)
            if (
                len(turns_in_round[round_no]) == 2
                and latest_by_speaker["buyer"] is not None
                and latest_by_speaker["seller"] is not None
            ):
                gap = max(0.0, latest_by_speaker["seller"] - latest_by_speaker["buyer"])
                if round_snapshots and round_snapshots[-1][0] == round_no:
                    round_snapshots[-1] = (round_no, gap)
                else:
                    round_snapshots.append((round_no, gap))

        return round_snapshots

    def inspect(self, history: Sequence[Mapping[str, Any]] | None) -> DeadlockReport:
        """Inspect conversation history for deadlock patterns without false positives."""
        entries = list(history or [])
        buyer_offers: list[float] = []
        seller_offers: list[float] = []
        last_round = 0

        for entry in entries:
            if not isinstance(entry, Mapping):
                continue
            last_round = max(last_round, int(entry.get("round") or 0))
            if str(entry.get("action", "")).strip().upper() == "REJECT":
                continue
            speaker = str(entry.get("speaker", "")).strip().lower()
            price = extract_price(entry.get("offer"))
            if price is None:
                continue
            if speaker == "buyer":
                buyer_offers.append(price)
            elif speaker == "seller":
                seller_offers.append(price)

        buyer_repeats = self._trailing_repeat_count(buyer_offers)
        seller_repeats = self._trailing_repeat_count(seller_offers)
        oscillating_speakers: list[str] = []
        if self._is_oscillating(buyer_offers):
            oscillating_speakers.append("buyer")
        if self._is_oscillating(seller_offers):
            oscillating_speakers.append("seller")
        if (
            not oscillating_speakers
            and self._has_recent_reversal(buyer_offers)
            and self._has_recent_reversal(seller_offers)
        ):
            oscillating_speakers = ["buyer", "seller"]

        round_gaps = self._extract_round_gaps(entries)
        current_gap = round_gaps[-1][1] if round_gaps else None
        previous_gap = round_gaps[-2][1] if len(round_gaps) >= 2 else None

        last_buyer = buyer_offers[-1] if buyer_offers else None
        last_seller = seller_offers[-1] if seller_offers else None

        # If offers already overlap (buyer >= seller), agents are not deadlocked.
        if last_buyer is not None and last_seller is not None and last_buyer >= last_seller - self.tolerance:
            return DeadlockReport(
                detected=False,
                round_number=last_round,
                buyer_repeat_count=buyer_repeats,
                seller_repeat_count=seller_repeats,
                last_buyer_offer=last_buyer,
                last_seller_offer=last_seller,
                current_gap=0.0,
                previous_gap=previous_gap,
            )

        stagnant_rounds = 0
        zero_progress_streak = 0
        latest_gap_reduction_ratio: Optional[float] = None
        if len(round_gaps) >= 2:
            last_prev, last_curr = round_gaps[-2][1], round_gaps[-1][1]
            if last_prev > self.tolerance:
                latest_gap_reduction_ratio = (last_prev - last_curr) / last_prev

            for idx in range(len(round_gaps) - 1, 0, -1):
                prev_g = round_gaps[idx - 1][1]
                curr_g = round_gaps[idx][1]
                reduction = prev_g - curr_g
                min_needed = max(prev_g * self.min_progress_ratio, self.tolerance)
                if reduction <= min_needed:
                    stagnant_rounds += 1
                    if reduction <= self.tolerance:
                        zero_progress_streak += 1
                else:
                    break

        # 1. Oscillation check (highest specificity).
        if oscillating_speakers:
            who = " and ".join(oscillating_speakers)
            return DeadlockReport(
                detected=True,
                kind="oscillation",
                reason=f"Oscillating offers detected from {who} without convergence.",
                round_number=last_round,
                stagnant_rounds=stagnant_rounds,
                buyer_repeat_count=buyer_repeats,
                seller_repeat_count=seller_repeats,
                oscillating_speakers=oscillating_speakers,
                last_buyer_offer=last_buyer,
                last_seller_offer=last_seller,
                current_gap=current_gap,
                previous_gap=previous_gap,
            )

        # 2. Both agents repeatedly submitting unchanged offers.
        if buyer_repeats >= self.repeat_threshold and seller_repeats >= self.repeat_threshold:
            return DeadlockReport(
                detected=True,
                kind="repeated_both",
                reason=(
                    f"Both buyer ({format_currency(last_buyer)}) and seller "
                    f"({format_currency(last_seller)}) repeated offers without conceding."
                ),
                round_number=last_round,
                stagnant_rounds=stagnant_rounds,
                buyer_repeat_count=buyer_repeats,
                seller_repeat_count=seller_repeats,
                last_buyer_offer=last_buyer,
                last_seller_offer=last_seller,
                current_gap=current_gap,
                previous_gap=previous_gap,
            )

        # Avoid false positives when the overall gap is shrinking rapidly (>= 15% in the latest round).
        rapid_convergence = (
            latest_gap_reduction_ratio is not None and latest_gap_reduction_ratio >= 0.15
        )

        # 3. Single-sided repeated offers when overall progress is not rapid.
        if buyer_repeats >= self.repeat_threshold and not rapid_convergence:
            return DeadlockReport(
                detected=True,
                kind="repeated_buyer",
                reason=(
                    f"Buyer repeated the same offer ({format_currency(last_buyer)}) "
                    f"for {buyer_repeats + 1} consecutive turns without closing the gap."
                ),
                round_number=last_round,
                stagnant_rounds=stagnant_rounds,
                buyer_repeat_count=buyer_repeats,
                seller_repeat_count=seller_repeats,
                last_buyer_offer=last_buyer,
                last_seller_offer=last_seller,
                current_gap=current_gap,
                previous_gap=previous_gap,
            )

        if seller_repeats >= self.repeat_threshold and not rapid_convergence:
            return DeadlockReport(
                detected=True,
                kind="repeated_seller",
                reason=(
                    f"Seller repeated the same offer ({format_currency(last_seller)}) "
                    f"for {seller_repeats + 1} consecutive turns without closing the gap."
                ),
                round_number=last_round,
                stagnant_rounds=stagnant_rounds,
                buyer_repeat_count=buyer_repeats,
                seller_repeat_count=seller_repeats,
                last_buyer_offer=last_buyer,
                last_seller_offer=last_seller,
                current_gap=current_gap,
                previous_gap=previous_gap,
            )

        # 4. Stagnation / lack of meaningful progress across consecutive rounds.
        if stagnant_rounds >= self.stagnation_threshold:
            if zero_progress_streak >= self.stagnation_threshold:
                kind = "stagnation"
                reason = (
                    f"Negotiation stagnant for {stagnant_rounds} consecutive round transitions "
                    "with zero gap reduction."
                )
            else:
                kind = "no_progress"
                reason = (
                    f"Neither agent made meaningful progress for {stagnant_rounds} consecutive "
                    "round transitions."
                )
            return DeadlockReport(
                detected=True,
                kind=kind,
                reason=reason,
                round_number=last_round,
                stagnant_rounds=stagnant_rounds,
                buyer_repeat_count=buyer_repeats,
                seller_repeat_count=seller_repeats,
                last_buyer_offer=last_buyer,
                last_seller_offer=last_seller,
                current_gap=current_gap,
                previous_gap=previous_gap,
            )

        return DeadlockReport(
            detected=False,
            round_number=last_round,
            stagnant_rounds=stagnant_rounds,
            buyer_repeat_count=buyer_repeats,
            seller_repeat_count=seller_repeats,
            last_buyer_offer=last_buyer,
            last_seller_offer=last_seller,
            current_gap=current_gap,
            previous_gap=previous_gap,
        )


@dataclass
class ResolutionProposal:
    """Outcome of deadlock resolution analysis and suggested compromise moves."""

    resolvable: bool
    reason: str
    compromise_offer: Optional[float] = None
    suggested_buyer_offer: Optional[float] = None
    suggested_seller_offer: Optional[float] = None
    close_gap: bool = False

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def propose_deadlock_resolution(
    *,
    buyer_offer: Optional[float],
    seller_offer: Optional[float],
    buyer_target: Optional[float] = None,
    buyer_max_budget: Optional[float] = None,
    seller_asking: Optional[float] = None,
    seller_min_price: Optional[float] = None,
    buyer_personality: str = "balanced",
    seller_personality: str = "balanced",
    close_gap_ratio: float = 0.08,
) -> ResolutionProposal:
    """Evaluate feasibility and propose bounded concessions or compromise offers."""
    if buyer_offer is None or seller_offer is None:
        return ResolutionProposal(
            resolvable=True,
            reason="Insufficient offer history on both sides; continue with standard concession.",
        )

    if buyer_offer >= seller_offer:
        mid = normalize_price((buyer_offer + seller_offer) / 2.0)
        return ResolutionProposal(
            resolvable=True,
            reason="Buyer and seller offers already overlap; agreement is immediately possible.",
            compromise_offer=mid,
            suggested_buyer_offer=normalize_price(seller_offer),
            suggested_seller_offer=normalize_price(buyer_offer),
            close_gap=True,
        )

    # Check whether known hard limits have a Zone of Possible Agreement (ZOPA).
    if buyer_max_budget is not None and seller_min_price is not None:
        if buyer_max_budget < seller_min_price:
            return ResolutionProposal(
                resolvable=False,
                reason=(
                    f"No agreement is possible: buyer max budget ({format_currency(buyer_max_budget)}) "
                    f"is below seller minimum price ({format_currency(seller_min_price)})."
                ),
            )

    if buyer_max_budget is not None and buyer_offer >= buyer_max_budget:
        if seller_min_price is not None and seller_offer <= seller_min_price:
            return ResolutionProposal(
                resolvable=False,
                reason="Both parties have reached their hard limits without reaching agreement.",
            )
        if seller_min_price is None and seller_offer > buyer_max_budget:
            # Buyer cannot go higher; only seller can move if willing.
            pass

    gap = seller_offer - buyer_offer
    midpoint = (buyer_offer + seller_offer) / 2.0
    is_close = gap <= max(midpoint * close_gap_ratio, 100.0)

    # Compute bounded compromise if it falls inside known limits.
    low_bound = seller_min_price if seller_min_price is not None else buyer_offer
    high_bound = buyer_max_budget if buyer_max_budget is not None else seller_offer
    if low_bound <= high_bound:
        clamped_mid = normalize_price(min(high_bound, max(low_bound, midpoint)))
    else:
        clamped_mid = None

    # Suggest next buyer and seller moves using escalated deadlock concession rates.
    suggested_buyer: Optional[float] = None
    if buyer_max_budget is not None:
        b_target = buyer_target if buyer_target is not None else buyer_offer
        b_move = ConcessionStrategy.suggest_buyer_move(
            target_price=min(b_target, buyer_max_budget),
            max_budget=buyer_max_budget,
            last_own_offer=buyer_offer,
            last_opponent_offer=seller_offer,
            personality=buyer_personality,
            deadlock_active=True,
            target_compromise=clamped_mid if is_close else None,
        )
        if b_move["action"] in {"COUNTER", "ACCEPT"}:
            suggested_buyer = float(b_move["offer"])
    else:
        b_rate = DEADLOCK_STEP_RATES[normalize_personality(buyer_personality)]
        suggested_buyer = normalize_price(buyer_offer + max(gap * b_rate * 0.5, 1.0))

    suggested_seller: Optional[float] = None
    if seller_min_price is not None:
        s_ask = seller_asking if seller_asking is not None else seller_offer
        s_move = ConcessionStrategy.suggest_seller_move(
            asking_price=max(s_ask, seller_min_price),
            min_price=seller_min_price,
            last_own_offer=seller_offer,
            last_opponent_offer=buyer_offer,
            personality=seller_personality,
            deadlock_active=True,
            target_compromise=clamped_mid if is_close else None,
        )
        if s_move["action"] in {"COUNTER", "ACCEPT"}:
            suggested_seller = float(s_move["offer"])
    else:
        s_rate = DEADLOCK_STEP_RATES[normalize_personality(seller_personality)]
        suggested_seller = normalize_price(max(1.0, seller_offer - max(gap * s_rate * 0.5, 1.0)))

    # If neither side can improve upon its current offer, deadlock cannot be resolved by concessions.
    buyer_stuck = suggested_buyer is None or suggested_buyer <= buyer_offer
    seller_stuck = suggested_seller is None or suggested_seller >= seller_offer
    if buyer_stuck and seller_stuck:
        return ResolutionProposal(
            resolvable=False,
            reason="Neither agent can make a further valid concession within configured limits.",
        )

    if is_close and clamped_mid is not None:
        return ResolutionProposal(
            resolvable=True,
            reason=(
                f"Offers are close (gap {format_currency(gap)}); "
                f"proposing compromise near {format_currency(clamped_mid)}."
            ),
            compromise_offer=clamped_mid,
            suggested_buyer_offer=suggested_buyer,
            suggested_seller_offer=suggested_seller,
            close_gap=True,
        )

    return ResolutionProposal(
        resolvable=True,
        reason=(
            "Proposing escalated concessions within limits to break negotiation deadlock."
        ),
        compromise_offer=clamped_mid,
        suggested_buyer_offer=suggested_buyer,
        suggested_seller_offer=suggested_seller,
        close_gap=False,
    )
