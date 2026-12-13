"""
Member 3: Buyer and Seller AI negotiation agents.

Expected Orchestrator interface:
    agent.respond(history) -> dict

Expected response format:
    {
        "action": "COUNTER",
        "offer": 52000,
        "message": "I can offer ₹52,000.",
        "reason": "The previous offer is below my target."
    }
"""

from __future__ import annotations

import math
from typing import Any, Callable, Mapping, Sequence

try:
    from llm_service import get_agent_reply_safe
    from prompts import (
        analyze_history,
        build_buyer_prompt,
        build_seller_prompt,
        build_system_instruction,
        extract_numeric_offer,
        format_price,
        normalize_personality,
    )
except ImportError:  # pragma: no cover - fallback when imported as backend.agents
    from backend.llm_service import get_agent_reply_safe
    from backend.prompts import (
        analyze_history,
        build_buyer_prompt,
        build_seller_prompt,
        build_system_instruction,
        extract_numeric_offer,
        format_price,
        normalize_personality,
    )


VALID_ACTIONS = {"ACCEPT", "COUNTER", "REJECT"}

_PERSONALITY_STEP_RATES: dict[str, float] = {
    "aggressive": 0.15,
    "balanced": 0.50,
    "risk-averse": 0.30,
    "collaborative": 0.35,
}


def _validate_positive_number(value: Any, field_name: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f"{field_name} must be a number")
    numeric = float(value)
    if not math.isfinite(numeric) or numeric <= 0:
        raise ValueError(f"{field_name} must be a positive finite number")
    return numeric


def _normalize_number(value: float | int) -> int | float:
    rounded = round(float(value), 2)
    if rounded.is_integer():
        return int(rounded)
    return rounded


class BaseNegotiationAgent:
    """Base negotiation agent handling LLM calls, validation, and safe fallbacks."""

    role: str = ""

    def __init__(
        self,
        *,
        scenario: str | Mapping[str, Any],
        personality: str = "balanced",
        communication_style: str = "Professional",
        goals: Sequence[str] | str | None = None,
        private_info: str = "",
        name: str | None = None,
        llm_fn: Callable[..., dict[str, Any]] | None = None,
    ) -> None:
        self.scenario = scenario
        self.personality = normalize_personality(personality)
        self.communication_style = (communication_style or "Professional").strip()
        self.goals = goals
        self.private_info = private_info
        self.name = name or self.role.capitalize()
        self._llm_fn = llm_fn or get_agent_reply_safe

    def build_prompt(self, history: Sequence[Mapping[str, Any]] | None) -> str:
        raise NotImplementedError

    def _is_offer_within_limits(self, offer: float) -> bool:
        raise NotImplementedError

    def _is_acceptable_opponent_offer(self, opponent_offer: float) -> bool:
        return self._is_offer_within_limits(opponent_offer)

    def _is_rational_counter(
        self,
        offer: float,
        last_opponent_offer: float | None,
    ) -> bool:
        raise NotImplementedError

    def _has_room_to_move(self, last_own_offer: float | None) -> bool:
        raise NotImplementedError

    def _fallback_response(
        self,
        analysis: dict[str, Any],
        failure_reason: str,
    ) -> dict[str, Any]:
        raise NotImplementedError

    def _validate_and_convert_reply(
        self,
        raw_reply: Any,
        analysis: dict[str, Any],
    ) -> tuple[dict[str, Any] | None, str | None]:
        """Validate Member 2's LLM reply and convert to Orchestrator format without clamping."""
        if not isinstance(raw_reply, Mapping):
            return None, "LLM reply was not a dictionary."
        if raw_reply.get("error"):
            return None, f"LLM service error: {raw_reply['error']}"

        action = str(raw_reply.get("decision", "")).strip().upper()
        if action not in VALID_ACTIONS:
            return None, f"Unsupported LLM decision: {raw_reply.get('decision')!r}"

        message = str(raw_reply.get("message", "")).strip()
        if not message:
            return None, "LLM reply message was empty."

        reason = str(raw_reply.get("reasoning", "")).strip() or "Strategic negotiation decision."
        parsed_offer = extract_numeric_offer(raw_reply.get("offer"))
        last_opponent_offer = analysis["last_opponent_offer"]
        last_own_offer = analysis["last_own_offer"]

        if action == "ACCEPT":
            if last_opponent_offer is None:
                return None, "Cannot ACCEPT before the counterparty has made an offer."
            if not self._is_acceptable_opponent_offer(last_opponent_offer):
                return None, (
                    f"Counterparty offer {format_price(last_opponent_offer)} violates {self.role} limits."
                )
            if parsed_offer is not None and not self._is_offer_within_limits(parsed_offer):
                return None, (
                    f"LLM accept offer {format_price(parsed_offer)} violates {self.role} limits."
                )
            accepted_offer = _normalize_number(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted_offer,
                "message": message,
                "reason": reason,
            }, None

        if action == "COUNTER":
            if parsed_offer is None or not math.isfinite(parsed_offer):
                return None, "COUNTER decision lacked a valid positive numeric offer."
            if not self._is_offer_within_limits(parsed_offer):
                return None, (
                    f"LLM counteroffer {format_price(parsed_offer)} violates {self.role} limits."
                )
            if not self._is_rational_counter(parsed_offer, last_opponent_offer):
                return None, (
                    f"LLM counteroffer {format_price(parsed_offer)} is worse than or equal to "
                    f"opponent's latest offer {format_price(last_opponent_offer)}."
                )
            if (
                last_own_offer is not None
                and math.isclose(parsed_offer, last_own_offer, rel_tol=0.0, abs_tol=1e-6)
                and self._has_room_to_move(last_own_offer)
            ):
                return None, (
                    f"LLM repeated previous offer {format_price(last_own_offer)} despite room to negotiate."
                )
            return {
                "action": "COUNTER",
                "offer": _normalize_number(parsed_offer),
                "message": message,
                "reason": reason,
            }, None

        # action == "REJECT"
        if last_opponent_offer is None:
            return None, "Cannot REJECT on an opening turn before receiving an offer."
        rejected_offer = (
            _normalize_number(last_opponent_offer)
            if last_opponent_offer is not None
            else (_normalize_number(parsed_offer) if parsed_offer is not None else None)
        )
        return {
            "action": "REJECT",
            "offer": rejected_offer,
            "message": message,
            "reason": reason,
        }, None

    def respond(self, history: Sequence[Mapping[str, Any]] | None = None) -> dict[str, Any]:
        """Generate one validated negotiation turn compatible with NegotiationOrchestrator."""
        analysis = analyze_history(history, role=self.role)
        prompt = self.build_prompt(history)
        system_instruction = build_system_instruction(
            role=self.role,
            personality=self.personality,
            communication_style=self.communication_style,
        )

        try:
            raw_reply = self._llm_fn(prompt, system_instruction=system_instruction)
        except Exception as exc:
            return self._fallback_response(analysis, f"LLM invocation raised an exception: {exc}")

        converted, error_reason = self._validate_and_convert_reply(raw_reply, analysis)
        if converted is not None:
            return converted

        return self._fallback_response(analysis, error_reason or "Invalid LLM response.")


class BuyerAgent(BaseNegotiationAgent):
    """Autonomous Buyer agent with target price, max budget, and personality strategy."""

    role = "buyer"

    def __init__(
        self,
        scenario: str | Mapping[str, Any],
        target_price: float,
        max_budget: float,
        personality: str = "balanced",
        communication_style: str = "Professional",
        goals: Sequence[str] | str | None = None,
        private_info: str = "",
        name: str = "Buyer",
        llm_fn: Callable[..., dict[str, Any]] | None = None,
    ) -> None:
        self.target_price = _validate_positive_number(target_price, "target_price")
        self.max_budget = _validate_positive_number(max_budget, "max_budget")
        if self.target_price > self.max_budget:
            raise ValueError("target_price cannot exceed max_budget")
        super().__init__(
            scenario=scenario,
            personality=personality,
            communication_style=communication_style,
            goals=goals,
            private_info=private_info,
            name=name,
            llm_fn=llm_fn,
        )

    def build_prompt(self, history: Sequence[Mapping[str, Any]] | None) -> str:
        return build_buyer_prompt(
            scenario=self.scenario,
            target_price=self.target_price,
            max_budget=self.max_budget,
            history=history,
            personality=self.personality,
            communication_style=self.communication_style,
            goals=self.goals,
            private_info=self.private_info,
        )

    def _is_offer_within_limits(self, offer: float) -> bool:
        return 0 < offer <= self.max_budget

    def _is_rational_counter(
        self,
        offer: float,
        last_opponent_offer: float | None,
    ) -> bool:
        if last_opponent_offer is None:
            return True
        return offer < last_opponent_offer

    def _has_room_to_move(self, last_own_offer: float | None) -> bool:
        if last_own_offer is None:
            return True
        return last_own_offer < self.max_budget

    def _fallback_response(
        self,
        analysis: dict[str, Any],
        failure_reason: str,
    ) -> dict[str, Any]:
        last_opponent_offer = analysis["last_opponent_offer"]
        last_own_offer = analysis["last_own_offer"]
        step_rate = _PERSONALITY_STEP_RATES[self.personality]

        if last_opponent_offer is None:
            anchor_factor = 0.95 if self.personality == "aggressive" else 1.0
            opening = _normalize_number(min(self.max_budget, max(1.0, self.target_price * anchor_factor)))
            return {
                "action": "COUNTER",
                "offer": opening,
                "message": f"I would like to open with an offer of {format_price(opening)}.",
                "reason": f"Fallback opening offer ({failure_reason})",
            }

        if last_opponent_offer <= self.target_price:
            accepted = _normalize_number(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted,
                "message": f"Your offer of {format_price(accepted)} meets my target. I accept.",
                "reason": f"Fallback accepted offer within target ({failure_reason})",
            }

        anchor = last_own_offer if last_own_offer is not None else self.target_price
        ceiling = min(self.max_budget, last_opponent_offer)

        if anchor >= self.max_budget:
            if last_opponent_offer <= self.max_budget:
                accepted = _normalize_number(last_opponent_offer)
                return {
                    "action": "ACCEPT",
                    "offer": accepted,
                    "message": f"I can agree to {format_price(accepted)} within my budget.",
                    "reason": f"Fallback accepted offer at budget limit ({failure_reason})",
                }
            return {
                "action": "REJECT",
                "offer": _normalize_number(last_opponent_offer),
                "message": (
                    f"I cannot exceed my maximum budget for {format_price(last_opponent_offer)}, "
                    "so I must decline."
                ),
                "reason": f"Fallback rejected offer exceeding max_budget ({failure_reason})",
            }

        gap = ceiling - anchor
        min_step = (self.max_budget - self.target_price) * 0.20
        proposed = anchor + max(gap * step_rate, min_step, 1.0)
        proposed = min(proposed, self.max_budget)

        if last_opponent_offer <= self.max_budget and proposed >= last_opponent_offer:
            accepted = _normalize_number(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted,
                "message": f"That works within my budget. I accept {format_price(accepted)}.",
                "reason": f"Fallback accepted reasonable seller offer ({failure_reason})",
            }

        if proposed >= last_opponent_offer:
            proposed = max(anchor, last_opponent_offer - 1.0)
            if proposed > self.max_budget or proposed <= anchor:
                return {
                    "action": "REJECT",
                    "offer": _normalize_number(last_opponent_offer),
                    "message": (
                        f"Unfortunately, {format_price(last_opponent_offer)} remains above my "
                        "maximum budget."
                    ),
                    "reason": f"Fallback rejected unattainable offer ({failure_reason})",
                }

        normalized_offer = _normalize_number(proposed)
        return {
            "action": "COUNTER",
            "offer": normalized_offer,
            "message": f"I can raise my offer to {format_price(normalized_offer)}.",
            "reason": f"Fallback bounded buyer counter ({failure_reason})",
        }


class SellerAgent(BaseNegotiationAgent):
    """Autonomous Seller agent with asking price, min acceptable price, and personality strategy."""

    role = "seller"

    def __init__(
        self,
        scenario: str | Mapping[str, Any],
        asking_price: float,
        min_price: float,
        personality: str = "balanced",
        communication_style: str = "Professional",
        goals: Sequence[str] | str | None = None,
        private_info: str = "",
        name: str = "Seller",
        llm_fn: Callable[..., dict[str, Any]] | None = None,
    ) -> None:
        self.asking_price = _validate_positive_number(asking_price, "asking_price")
        self.min_price = _validate_positive_number(min_price, "min_price")
        if self.min_price > self.asking_price:
            raise ValueError("min_price cannot exceed asking_price")
        super().__init__(
            scenario=scenario,
            personality=personality,
            communication_style=communication_style,
            goals=goals,
            private_info=private_info,
            name=name,
            llm_fn=llm_fn,
        )

    def build_prompt(self, history: Sequence[Mapping[str, Any]] | None) -> str:
        return build_seller_prompt(
            scenario=self.scenario,
            asking_price=self.asking_price,
            min_price=self.min_price,
            history=history,
            personality=self.personality,
            communication_style=self.communication_style,
            goals=self.goals,
            private_info=self.private_info,
        )

    def _is_offer_within_limits(self, offer: float) -> bool:
        return offer >= self.min_price

    def _is_rational_counter(
        self,
        offer: float,
        last_opponent_offer: float | None,
    ) -> bool:
        if last_opponent_offer is None:
            return True
        return offer > last_opponent_offer

    def _has_room_to_move(self, last_own_offer: float | None) -> bool:
        if last_own_offer is None:
            return True
        return last_own_offer > self.min_price

    def _fallback_response(
        self,
        analysis: dict[str, Any],
        failure_reason: str,
    ) -> dict[str, Any]:
        last_opponent_offer = analysis["last_opponent_offer"]
        last_own_offer = analysis["last_own_offer"]
        step_rate = _PERSONALITY_STEP_RATES[self.personality]

        if last_opponent_offer is None:
            opening = _normalize_number(self.asking_price)
            return {
                "action": "COUNTER",
                "offer": opening,
                "message": f"My asking price is {format_price(opening)}.",
                "reason": f"Fallback opening ask ({failure_reason})",
            }

        if last_opponent_offer >= self.asking_price:
            accepted = _normalize_number(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted,
                "message": f"Your offer of {format_price(accepted)} works well. I accept.",
                "reason": f"Fallback accepted offer at or above asking price ({failure_reason})",
            }

        anchor = last_own_offer if last_own_offer is not None else self.asking_price
        floor = max(self.min_price, last_opponent_offer)

        if anchor <= self.min_price:
            if last_opponent_offer >= self.min_price:
                accepted = _normalize_number(last_opponent_offer)
                return {
                    "action": "ACCEPT",
                    "offer": accepted,
                    "message": f"I can accept your offer of {format_price(accepted)}.",
                    "reason": f"Fallback accepted offer meeting minimum price ({failure_reason})",
                }
            return {
                "action": "REJECT",
                "offer": _normalize_number(last_opponent_offer),
                "message": (
                    f"I cannot go below my minimum price, so I must decline "
                    f"{format_price(last_opponent_offer)}."
                ),
                "reason": f"Fallback rejected offer below min_price ({failure_reason})",
            }

        gap = anchor - floor
        min_step = (self.asking_price - self.min_price) * 0.20
        proposed = anchor - max(gap * step_rate, min_step, 1.0)
        proposed = max(proposed, self.min_price)

        if last_opponent_offer >= self.min_price and proposed <= last_opponent_offer:
            accepted = _normalize_number(last_opponent_offer)
            return {
                "action": "ACCEPT",
                "offer": accepted,
                "message": f"We have a deal at {format_price(accepted)}.",
                "reason": f"Fallback accepted buyer offer above minimum ({failure_reason})",
            }

        if proposed <= last_opponent_offer:
            proposed = min(anchor, last_opponent_offer + 1.0)
            if proposed < self.min_price or proposed >= anchor:
                return {
                    "action": "REJECT",
                    "offer": _normalize_number(last_opponent_offer),
                    "message": (
                        f"I am unable to accept {format_price(last_opponent_offer)} as it is "
                        "below my minimum acceptable price."
                    ),
                    "reason": f"Fallback rejected below-floor offer ({failure_reason})",
                }

        normalized_offer = _normalize_number(proposed)
        return {
            "action": "COUNTER",
            "offer": normalized_offer,
            "message": f"I can adjust my price to {format_price(normalized_offer)}.",
            "reason": f"Fallback bounded seller counter ({failure_reason})",
        }


def buyer_agent(
    history: Sequence[Mapping[str, Any]] | None = None,
    *,
    scenario: str | Mapping[str, Any],
    target_price: float,
    max_budget: float,
    personality: str = "balanced",
    communication_style: str = "Professional",
    goals: Sequence[str] | str | None = None,
    private_info: str = "",
    name: str = "Buyer",
    llm_fn: Callable[..., dict[str, Any]] | None = None,
) -> BuyerAgent | dict[str, Any]:
    """
    Create a BuyerAgent or run one buyer turn if `history` is provided.

    Pass `history=None` (omitted) to obtain a configured `BuyerAgent` instance for
    `NegotiationOrchestrator`, or pass `history` (including `[]`) to get a turn response dict.
    """
    agent = BuyerAgent(
        scenario=scenario,
        target_price=target_price,
        max_budget=max_budget,
        personality=personality,
        communication_style=communication_style,
        goals=goals,
        private_info=private_info,
        name=name,
        llm_fn=llm_fn,
    )
    if history is None:
        return agent
    return agent.respond(history)


def seller_agent(
    history: Sequence[Mapping[str, Any]] | None = None,
    *,
    scenario: str | Mapping[str, Any],
    asking_price: float,
    min_price: float,
    personality: str = "balanced",
    communication_style: str = "Professional",
    goals: Sequence[str] | str | None = None,
    private_info: str = "",
    name: str = "Seller",
    llm_fn: Callable[..., dict[str, Any]] | None = None,
) -> SellerAgent | dict[str, Any]:
    """
    Create a SellerAgent or run one seller turn if `history` is provided.

    Pass `history=None` (omitted) to obtain a configured `SellerAgent` instance for
    `NegotiationOrchestrator`, or pass `history` (including `[]`) to get a turn response dict.
    """
    agent = SellerAgent(
        scenario=scenario,
        asking_price=asking_price,
        min_price=min_price,
        personality=personality,
        communication_style=communication_style,
        goals=goals,
        private_info=private_info,
        name=name,
        llm_fn=llm_fn,
    )
    if history is None:
        return agent
    return agent.respond(history)
