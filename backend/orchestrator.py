"""
Negotiation orchestration.

The orchestrator owns the negotiation loop. It does not generate offers or
decide whether an offer is acceptable; those responsibilities belong to the
buyer/seller agents and the evaluator.

Agent interface
---------------
    agent.respond(history) -> dict

The response may use either the ``action`` key or the ``decision`` key
(the LLM service returns ``decision``). Supported actions are ``ACCEPT``,
``COUNTER`` and ``REJECT``. ``offer`` may be a number or a dictionary of
terms, so the controller stays independent of the negotiation domain.

Example agent response::

    {
        "message": "I can offer 40000",
        "offer": 40000,
        "action": "COUNTER"
    }

Evaluator interface
-------------------
    evaluator.evaluate(response) -> dict

Example evaluator result::

    {
        "decision": "COUNTER",
        "message": "Offer is within negotiation limits",
        "offer": 40000
    }

The evaluator may also return a dataclass/object with the same fields.
"""

from __future__ import annotations

import copy
from collections.abc import Mapping
from dataclasses import asdict, is_dataclass
from typing import Any, Dict, List, Optional
from token_tracker import tracker

class NegotiationOrchestrator:
    """Run a buyer-versus-seller negotiation from start to termination."""

    # Negotiation status values.
    NOT_STARTED = "NOT_STARTED"
    IN_PROGRESS = "IN_PROGRESS"
    AGREEMENT_REACHED = "AGREEMENT_REACHED"
    NEGOTIATION_FAILED = "NEGOTIATION_FAILED"
    MAX_ROUNDS_REACHED = "MAX_ROUNDS_REACHED"

    TERMINAL_STATUSES = frozenset(
        {AGREEMENT_REACHED, NEGOTIATION_FAILED, MAX_ROUNDS_REACHED}
    )

    VALID_ACTIONS = frozenset({"ACCEPT", "COUNTER", "REJECT"})
    VALID_SPEAKERS = ("buyer", "seller")

    def __init__(
        self,
        buyer: Any,
        seller: Any,
        evaluator: Optional[Any] = None,
        max_rounds: int = 10,
        starting_speaker: str = "buyer",
    ) -> None:
        if isinstance(max_rounds, bool) or not isinstance(max_rounds, int):
            raise ValueError("max_rounds must be a positive integer")
        if max_rounds < 1:
            raise ValueError("max_rounds must be at least 1")

        for role, agent in (("buyer", buyer), ("seller", seller)):
            if not callable(getattr(agent, "respond", None)):
                raise TypeError(f"{role} agent must provide a respond(history) method")

        if evaluator is not None and not callable(getattr(evaluator, "evaluate", None)):
            raise TypeError("evaluator must provide an evaluate(response) method")

        speaker = str(starting_speaker).strip().lower()
        if speaker not in self.VALID_SPEAKERS:
            raise ValueError("starting_speaker must be 'buyer' or 'seller'")

        self.buyer = buyer
        self.seller = seller
        self.evaluator = evaluator
        self.max_rounds = max_rounds
        self.starting_speaker = speaker

        # Negotiation state
        self.history: List[Dict[str, Any]] = []
        self.evaluations: List[Dict[str, Any]] = []
        self.current_round = 0
        self.rounds_completed = 0
        self.turn_count = 0
        self.current_speaker: Optional[str] = speaker
        self.last_speaker: Optional[str] = None
        self.status = self.NOT_STARTED
        self.final_offer: Any = None
        self.last_offer: Any = None
        self.termination_reason: Optional[str] = None
        self._last_offer_by_speaker: Dict[str, Any] = {
            "buyer": None,
            "seller": None,
        }

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    @property
    def is_finished(self) -> bool:
        """Return True once the negotiation has reached a terminal state."""

        return self.status in self.TERMINAL_STATUSES

    @property
    def is_in_progress(self) -> bool:
        """Return True while turns are still being exchanged."""

        return self.status == self.IN_PROGRESS

    def run_negotiation(self) -> Dict[str, Any]:
        """Run all turns until an agreement, a rejection, or the round limit."""

        if self.status != self.NOT_STARTED:
            raise RuntimeError("This negotiation has already been started")

        self._start()
        while self.status == self.IN_PROGRESS:
            self._step()

        return self.get_result()

    def step(self) -> Dict[str, Any]:
        """Execute exactly one turn and return the updated negotiation state.

        This is useful for API/frontend integrations that need to display each
        message as it happens. Call ``run_negotiation`` instead to run the
        whole negotiation at once.
        """

        self._step()
        return self.get_result()

    def run_turn(self) -> Dict[str, Any]:
        """Alias for :meth:`step`."""

        return self.step()

    def get_result(self) -> Dict[str, Any]:
        """Return a JSON-serialisable snapshot of the negotiation."""

        return {
            "status": self.status,
            "current_round": self.current_round,
            "max_rounds": self.max_rounds,
            "current_speaker": self.current_speaker,
            "history": self.get_conversation(),
            "final_offer": self._copy_value(self.final_offer),
            "termination_reason": self.termination_reason,
            "last_speaker": self.last_speaker,
            "last_offer": self._copy_value(self.last_offer),
            "turns": self.turn_count,
            "rounds_completed": self.rounds_completed,
            "evaluations": copy.deepcopy(self.evaluations),
        }

    def get_conversation(self) -> List[Dict[str, Any]]:
        """Return a copy of the buyer/seller conversation history."""

        return copy.deepcopy(self.history)

    def get_history(self) -> List[Dict[str, Any]]:
        """Alias for :meth:`get_conversation`."""

        return self.get_conversation()

    # ------------------------------------------------------------------
    # Internal turn execution
    # ------------------------------------------------------------------

    def _start(self) -> None:
        if self.status == self.NOT_STARTED:
            self.status = self.IN_PROGRESS
            self.current_round = 1
            self.current_speaker = self.starting_speaker

    def _step(self) -> None:
        if self.status == self.NOT_STARTED:
            self._start()

        if self.status != self.IN_PROGRESS:
            raise RuntimeError("This negotiation has already finished")

        speaker = self.current_speaker
        if speaker is None:
            raise RuntimeError("No speaker is scheduled for this turn")

        agent = self._agent_for(speaker)
        with tracker.turn(self.current_round, speaker):
            raw_response = agent.respond(self._history_snapshot())
        response = self._normalise_agent_response(raw_response)
        result = self._evaluate_response(response)

        self._record_turn(speaker, response, result)

        if self._apply_termination(speaker, response, result):
            return

        self._advance_turn(speaker)

    def _agent_for(self, speaker: str) -> Any:
        return self.buyer if speaker == "buyer" else self.seller

    @staticmethod
    def _other_speaker(speaker: str) -> str:
        return "seller" if speaker == "buyer" else "buyer"

    def _history_snapshot(self) -> List[Dict[str, Any]]:
        """Give agents a copy so they cannot mutate the controller's history."""

        return copy.deepcopy(self.history)

    # ------------------------------------------------------------------
    # Response / evaluation validation
    # ------------------------------------------------------------------

    @classmethod
    def _extract_action(
        cls,
        payload: Mapping[str, Any],
        source: str,
        prefer: str = "action",
    ) -> str:
        primary, secondary = (
            ("decision", "action") if prefer == "decision" else ("action", "decision")
        )

        action = payload.get(primary)
        if action is None or (isinstance(action, str) and not action.strip()):
            action = payload.get(secondary)
        if action is None or (isinstance(action, str) and not action.strip()):
            raise ValueError(f"{source} response must include 'action' or 'decision'")

        action = str(action).strip().upper()
        if action not in cls.VALID_ACTIONS:
            raise ValueError(f"Invalid {source} action: {action}")
        return action

    def _normalise_agent_response(self, response: Any) -> Dict[str, Any]:
        if not isinstance(response, Mapping):
            raise TypeError("Agent response must be a dictionary")

        data = dict(response)
        action = self._extract_action(data, "agent")
        data["action"] = action
        data["decision"] = action

        message = data.get("message", "")
        data["message"] = "" if message is None else str(message)

        if "offer" not in data and "counter_offer" in data:
            data["offer"] = data["counter_offer"]

        return data

    def _evaluate_response(self, response: Dict[str, Any]) -> Dict[str, Any]:
        if self.evaluator is None:
            return {
                "decision": response["action"],
                "message": "No evaluator configured",
                "offer": response.get("offer"),
            }

        result = self.evaluator.evaluate(dict(response))
        return self._normalise_evaluator_result(result)

    @classmethod
    def _normalise_evaluator_result(cls, result: Any) -> Dict[str, Any]:
        if result is None:
            raise TypeError("Evaluator result must be a dictionary or object")

        if is_dataclass(result) and not isinstance(result, type):
            data = asdict(result)
        elif isinstance(result, Mapping):
            data = dict(result)
        elif callable(getattr(result, "to_dict", None)):
            data = result.to_dict()
            if not isinstance(data, Mapping):
                raise TypeError("Evaluator to_dict() must return a dictionary")
            data = dict(data)
        elif hasattr(result, "__dict__"):
            data = dict(vars(result))
        else:
            raise TypeError("Evaluator result must be a dictionary or object")

        decision = cls._extract_action(data, "evaluator", prefer="decision")
        data["decision"] = decision

        message = data.get("message", "")
        data["message"] = "" if message is None else str(message)

        if not cls._has_offer(data.get("offer")) and cls._has_offer(
            data.get("counter_offer")
        ):
            data["offer"] = data["counter_offer"]

        return data

    # ------------------------------------------------------------------
    # History and offer tracking
    # ------------------------------------------------------------------

    def _record_turn(
        self,
        speaker: str,
        response: Dict[str, Any],
        result: Dict[str, Any],
    ) -> None:
        self.turn_count += 1
        self.last_speaker = speaker

        self.history.append(
            {
                "round": self.current_round,
                "speaker": speaker,
                "message": response.get("message", ""),
                "offer": self._copy_value(response.get("offer")),
                "action": response["action"],
            }
        )

        self.evaluations.append(
            {
                "round": self.current_round,
                "turn": self.turn_count,
                "speaker": speaker,
                "decision": result["decision"],
                "message": result.get("message", ""),
                "offer": self._copy_value(result.get("offer")),
            }
        )

        self._remember_offer(speaker, response.get("offer"))
        if not self._has_offer(response.get("offer")):
            self._remember_offer(speaker, result.get("offer"))

    def _remember_offer(self, speaker: str, offer: Any) -> None:
        if not self._has_offer(offer):
            return

        stored = self._copy_value(offer)
        self.last_offer = stored
        self._last_offer_by_speaker[speaker] = stored

    # ------------------------------------------------------------------
    # Termination and turn advancement
    # ------------------------------------------------------------------

    def _apply_termination(
        self,
        speaker: str,
        response: Dict[str, Any],
        result: Dict[str, Any],
    ) -> bool:
        decision = result["decision"]

        if decision == "ACCEPT":
            self.status = self.AGREEMENT_REACHED
            self.termination_reason = "Offer accepted"
            self.final_offer = self._resolve_final_offer(speaker, response, result)
            self.current_speaker = None
            return True

        if decision == "REJECT":
            self.status = self.NEGOTIATION_FAILED
            self.termination_reason = "Offer rejected"
            self.current_speaker = None
            return True

        return False

    def _resolve_final_offer(
        self,
        speaker: str,
        response: Dict[str, Any],
        result: Dict[str, Any],
    ) -> Any:
        """Find the offer that was accepted.

        Agents often omit the offer when they simply say "deal", so fall back
        to the evaluator's offer, the other side's last offer, and finally the
        most recent offer seen.
        """

        opponent = self._other_speaker(speaker)
        candidates = (
            result.get("offer"),
            response.get("offer"),
            self._last_offer_by_speaker[opponent],
            self.last_offer,
        )
        for candidate in candidates:
            if self._has_offer(candidate):
                return self._copy_value(candidate)
        return None

    def _advance_turn(self, speaker: str) -> None:
        # A round is one complete buyer turn plus one complete seller turn.
        if self.turn_count % 2 == 0:
            self.rounds_completed += 1

            if self.current_round >= self.max_rounds:
                self.status = self.MAX_ROUNDS_REACHED
                self.termination_reason = "Maximum negotiation rounds reached"
                self.current_speaker = None
                return

            self.current_round += 1

        self.current_speaker = self._other_speaker(speaker)

    # ------------------------------------------------------------------
    # Small helpers
    # ------------------------------------------------------------------

    @staticmethod
    def _has_offer(offer: Any) -> bool:
        if offer is None:
            return False
        if isinstance(offer, str):
            return bool(offer.strip())
        if isinstance(offer, Mapping):
            return len(offer) > 0
        if isinstance(offer, (list, tuple, set)):
            return len(offer) > 0
        return True

    @staticmethod
    def _copy_value(value: Any) -> Any:
        try:
            return copy.deepcopy(value)
        except Exception:
            return value

    def __repr__(self) -> str:
        return (
            f"NegotiationOrchestrator(status={self.status!r}, "
            f"round={self.current_round}/{self.max_rounds}, "
            f"turns={self.turn_count})"
        )
