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
    from concession import ConcessionStrategy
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
    from backend.concession import ConcessionStrategy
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
        self._deadlock_context: dict[str, Any] | None = None

    def set_deadlock_context(self, context: Mapping[str, Any] | None) -> None:
        """Attach or clear orchestrator deadlock-resolution context for the next turn."""
        self._deadlock_context = dict(context) if context is not None else None

    def _is_progressive_counter(self, offer: float, own_offers: Sequence[float]) -> bool:
        """Return True if offer strictly progresses beyond prior offers in this role's direction."""
        raise NotImplementedError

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
            if self._deadlock_context is not None and last_own_offer is not None:
                own_offers = analysis.get("own_offers", [])
                if not self._is_progressive_counter(parsed_offer, own_offers):
                    return None, (
                        f"LLM counteroffer {format_price(parsed_offer)} did not progress during deadlock resolution."
                    )
                if (
                    self._has_room_to_move(last_own_offer)
                    and last_opponent_offer is not None
                ):
                    gap = abs(last_opponent_offer - last_own_offer)
                    min_meaningful = max(gap * 0.02, 1.0)
                    if abs(parsed_offer - last_own_offer) < min_meaningful and gap > 1.0:
                        return None, (
                            f"LLM counteroffer {format_price(parsed_offer)} made negligible progress during deadlock."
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
            deadlock_context=self._deadlock_context,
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

    def _is_progressive_counter(self, offer: float, own_offers: Sequence[float]) -> bool:
        if not own_offers:
            return True
        return offer > max(own_offers)

    def _fallback_response(
        self,
        analysis: dict[str, Any],
        failure_reason: str,
    ) -> dict[str, Any]:
        last_opponent_offer = analysis["last_opponent_offer"]
        own_offers = analysis.get("own_offers") or []
        deadlock_active = self._deadlock_context is not None
        last_own_offer = (
            max(own_offers) if (deadlock_active and own_offers) else analysis["last_own_offer"]
        )
        target_compromise = (self._deadlock_context or {}).get("compromise_offer")

        move = ConcessionStrategy.suggest_buyer_move(
            target_price=self.target_price,
            max_budget=self.max_budget,
            last_own_offer=last_own_offer,
            last_opponent_offer=last_opponent_offer,
            personality=self.personality,
            deadlock_active=deadlock_active,
            target_compromise=target_compromise,
        )
        action = move["action"]
        offer = move["offer"]
        if action == "ACCEPT":
            message = f"That works within my budget. I accept {format_price(offer)}."
        elif action == "REJECT":
            message = (
                f"I cannot exceed my maximum budget for {format_price(offer)}, so I must decline."
            )
        elif last_opponent_offer is None:
            message = f"I would like to open with an offer of {format_price(offer)}."
        else:
            message = f"I can raise my offer to {format_price(offer)}."
        return {
            "action": action,
            "offer": offer,
            "message": message,
            "reason": f"Fallback {move['reason'].rstrip('.')} ({failure_reason})",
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
            deadlock_context=self._deadlock_context,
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

    def _is_progressive_counter(self, offer: float, own_offers: Sequence[float]) -> bool:
        if not own_offers:
            return True
        return offer < min(own_offers)

    def _fallback_response(
        self,
        analysis: dict[str, Any],
        failure_reason: str,
    ) -> dict[str, Any]:
        last_opponent_offer = analysis["last_opponent_offer"]
        own_offers = analysis.get("own_offers") or []
        deadlock_active = self._deadlock_context is not None
        last_own_offer = (
            min(own_offers) if (deadlock_active and own_offers) else analysis["last_own_offer"]
        )
        target_compromise = (self._deadlock_context or {}).get("compromise_offer")

        move = ConcessionStrategy.suggest_seller_move(
            asking_price=self.asking_price,
            min_price=self.min_price,
            last_own_offer=last_own_offer,
            last_opponent_offer=last_opponent_offer,
            personality=self.personality,
            deadlock_active=deadlock_active,
            target_compromise=target_compromise,
        )
        action = move["action"]
        offer = move["offer"]
        if action == "ACCEPT":
            message = f"We have a deal at {format_price(offer)}."
        elif action == "REJECT":
            message = (
                f"I cannot go below my minimum price, so I must decline {format_price(offer)}."
            )
        elif last_opponent_offer is None:
            message = f"My asking price is {format_price(offer)}."
        else:
            message = f"I can adjust my price to {format_price(offer)}."
        return {
            "action": action,
            "offer": offer,
            "message": message,
            "reason": f"Fallback {move['reason'].rstrip('.')} ({failure_reason})",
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
