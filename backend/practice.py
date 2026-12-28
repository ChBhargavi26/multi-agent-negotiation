
"""Member 2 (Milestone 3): Human Practice Mode.
One human vs one AI agent.
"""

from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from llm_service import LLMError, get_agent_reply
from token_tracker import tracker

router = APIRouter(prefix="/practice", tags=["practice"])


STYLES = {
    "aggressive": (
        "Open firm, concede slowly in small steps "
        "and push back on weak offers."
    ),
    "collaborative": (
        "Look for win-win terms, concede at a steady "
        "pace and stay friendly."
    ),
    "risk-averse": (
        "Avoid risk. Prefer a safe, reasonable deal "
        "over a perfect one and concede carefully."
    ),
    "balanced": "Be fair and concede at a moderate pace.",
}

_FALLBACK_STEP_RATES = {
    "aggressive": 0.30,
    "risk-averse": 0.38,
    "balanced": 0.48,
    "collaborative": 0.60,
}


def _last_ai_offer(history: List["Turn"]) -> Optional[float]:
    for turn in reversed(history):
        if str(turn.speaker).strip().lower() == "ai" and turn.offer is not None:
            return float(turn.offer)
    return None


class Turn(BaseModel):
    speaker: str
    message: str = ""
    offer: Optional[float] = None
    action: str = ""


class AiSetup(BaseModel):
    role: str
    goal_price: float
    limit_price: float
    personality: str = "balanced"
    communication_style: str = "Professional"


class PracticeRequest(BaseModel):
    scenario: str
    ai: AiSetup
    history: List[Turn] = Field(default_factory=list)
    human_offer: Optional[float] = None
    human_message: str = ""
    round_no: int = 1
    max_rounds: int = 8
    use_fallback: bool = False


def _price(raw) -> Optional[float]:
    if isinstance(raw, bool) or raw is None:
        return None

    if isinstance(raw, dict):
        for key in ("price", "amount", "offer", "value"):
            if key in raw:
                return _price(raw[key])
        return None

    try:
        value = float(
            str(raw)
            .replace(",", "")
            .replace("₹", "")
            .replace("$", "")
            .strip()
        )
    except (ValueError, TypeError):
        return None

    return value if value > 0 else None


def _fallback_reply(req: PracticeRequest) -> dict:
    ai = req.ai
    human_offer = req.human_offer
    target = ai.goal_price
    limit = ai.limit_price
    prev_ai = _last_ai_offer(req.history)
    rate = _FALLBACK_STEP_RATES.get(ai.personality.strip().lower(), 0.48)

    if ai.role == "buyer":
        if human_offer is None:
            offer = target
            decision = "counter"

        elif human_offer <= target:
            offer = human_offer
            decision = "accept"

        elif human_offer <= limit:
            if req.round_no >= req.max_rounds:
                offer = human_offer
                decision = "accept"
            elif prev_ai is not None and prev_ai < human_offer:
                gap = human_offer - prev_ai
                step = max(1, round(gap * rate))
                offer = min(limit, round(prev_ai + step))
                if offer >= human_offer or (gap / max(human_offer, 1.0)) <= 0.02:
                    offer = human_offer
                    decision = "accept"
                else:
                    decision = "counter"
            else:
                offer = min(limit, round((target + human_offer) / 2))
                decision = "counter"

        else:
            offer = limit
            decision = "counter"

    else:
        if human_offer is None:
            offer = target
            decision = "counter"

        elif human_offer >= target:
            offer = human_offer
            decision = "accept"

        elif human_offer >= limit:
            if req.round_no >= req.max_rounds:
                offer = human_offer
                decision = "accept"
            elif prev_ai is not None and prev_ai > human_offer:
                gap = prev_ai - human_offer
                step = max(1, round(gap * rate))
                offer = max(limit, round(prev_ai - step))
                if offer <= human_offer or (gap / max(prev_ai, 1.0)) <= 0.02:
                    offer = human_offer
                    decision = "accept"
                else:
                    decision = "counter"
            else:
                offer = max(limit, round((target + human_offer) / 2))
                decision = "counter"

        else:
            offer = limit
            decision = "counter"

    amount = f"{offer:,.0f}"

    if decision == "accept":
        message = f"I accept your offer of ₹{amount}."
    elif ai.role == "buyer":
        message = f"I can offer ₹{amount}."
    else:
        message = f"The best I can do is ₹{amount}."

    return {
        "decision": decision,
        "offer": offer,
        "message": message,
        "reasoning": (
            "A local rule-based fallback generated this response "
            "because Gemini was unavailable."
        ),
    }


def _fallback_reason(error: LLMError) -> str:
    detail = str(error).lower()

    if any(
        marker in detail
        for marker in ("permission_denied", "403", "billing", "free tier")
    ):
        return (
            "Gemini returned 403 Permission Denied. "
            "Check billing and API access; local rule-based fallback is active."
        )

    if any(
        marker in detail
        for marker in ("api key", "401", "unauthenticated")
    ):
        return (
            "Gemini rejected the API key. "
            "Check that it is active and correctly configured; "
            "local rule-based fallback is active."
        )

    if any(
        marker in detail
        for marker in ("quota", "429", "resource_exhausted")
    ):
        return (
            "Gemini quota or rate limit was reached. "
            "Check your project's quota; local rule-based fallback is active."
        )

    return (
        "Gemini request failed. "
        "Local rule-based negotiation is active."
    )


def _build_prompt(req: PracticeRequest) -> str:
    ai = req.ai
    buyer = ai.role == "buyer"

    style = STYLES.get(
        ai.personality.lower(),
        STYLES["balanced"]
    )

    if buyer:
        direction = (
            f"You are the BUYER. You want to pay as little as possible. "
            f"Target price: {ai.goal_price:,.0f}. "
            f"HARD LIMIT: never accept or offer more than "
            f"{ai.limit_price:,.0f}."
        )
    else:
        direction = (
            f"You are the SELLER. You want to get as much as possible. "
            f"Asking price: {ai.goal_price:,.0f}. "
            f"HARD LIMIT: never accept or offer less than "
            f"{ai.limit_price:,.0f}."
        )

    lines = []

    for turn in req.history:
        who = "Human" if turn.speaker == "human" else "You"

        offer_text = (
            f" [offer {turn.offer:,.0f}]"
            if turn.offer is not None
            else ""
        )

        lines.append(
            f"{who}: {turn.message}{offer_text}"
        )

    now_offer = (
        f"{req.human_offer:,.0f}"
        if req.human_offer is not None
        else "no price stated"
    )

    return f"""
Scenario: {req.scenario}

{direction}

Personality: {ai.personality}.
{style}

Communication style: {ai.communication_style}.

Never reveal your hard limit to the human.

Round {req.round_no} of {req.max_rounds}.

Conversation so far:
{chr(10).join(lines) if lines else "(nothing yet)"}

The human now says:
"{req.human_message}"

Human offer: {now_offer}

Decide: accept, counter or reject.

Reply with JSON only:
{{
    "decision": "accept | counter | reject",
    "offer": {{"price": 12345}},
    "message": "Your response to the human",
    "reasoning": "Short private explanation"
}}
"""


@router.post("/turn")
def practice_turn(req: PracticeRequest):

    try:
        ai = req.ai

        # Validate AI role.
        if ai.role not in ("buyer", "seller"):
            raise HTTPException(
                status_code=422,
                detail="AI role must be buyer or seller."
            )

        # Validate prices.
        if ai.goal_price <= 0 or ai.limit_price <= 0:
            raise HTTPException(
                status_code=422,
                detail="Invalid AI negotiation prices."
            )

        if ai.role == "buyer" and ai.goal_price > ai.limit_price:
            raise HTTPException(
                status_code=422,
                detail="Buyer goal_price cannot exceed limit_price."
            )

        if ai.role == "seller" and ai.goal_price < ai.limit_price:
            raise HTTPException(
                status_code=422,
                detail="Seller goal_price cannot be below limit_price."
            )

        if req.round_no < 1 or req.max_rounds < 1:
            raise HTTPException(
                status_code=422,
                detail="Round numbers must be positive."
            )

        if req.round_no > req.max_rounds:
            raise HTTPException(
                status_code=422,
                detail="Current round cannot exceed maximum rounds."
            )

        if req.human_offer is not None and req.human_offer <= 0:
            raise HTTPException(
                status_code=422,
                detail="Human offer must be greater than zero."
            )

        buyer = ai.role == "buyer"

        within = (
            (lambda price: price <= ai.limit_price)
            if buyer
            else (lambda price: price >= ai.limit_price)
        )

        human_offer = req.human_offer

        fallback_used = req.use_fallback

        fallback_reason = (
            "Local fallback is selected for this session."
            if fallback_used
            else None
        )

        run_id = tracker.start_run()

        # Generate AI response.
        if fallback_used:
            reply = _fallback_reply(req)

        else:
            try:
                with tracker.turn(req.round_no, ai.role):
                    reply = get_agent_reply(
                        _build_prompt(req),
                        system_instruction=(
                            "You are a negotiation agent. "
                            "Reply with valid JSON only."
                        ),
                    )

            except LLMError as exc:
                fallback_used = True
                fallback_reason = _fallback_reason(exc)
                reply = _fallback_reply(req)

        decision = str(
            reply.get("decision", "counter")
        ).lower()

        if decision not in ("accept", "counter", "reject"):
            decision = "counter"

        offer = _price(reply.get("offer"))

        message = str(
            reply.get("message", "The AI has responded.")
        )

        reasoning = str(
            reply.get("reasoning", "")
        )

        notes = []

        # Validate acceptance.
        if decision == "accept":

            if human_offer is None or not within(human_offer):
                decision = "counter"
                notes.append(
                    "Acceptance overridden because the human offer "
                    "is outside the AI's limit."
                )

            else:
                offer = human_offer

        # Validate counteroffer.
        if decision == "counter":

            if offer is None or not within(offer):
                offer = ai.limit_price

                message = (
                    f"The best I can do is ₹{offer:,.0f}."
                )

                notes.append(
                    "Counteroffer adjusted to respect the AI's hard limit."
                )

            # Prevent backward regression from previous AI offer in multi-turn chat.
            prev_ai = _last_ai_offer(req.history)
            if prev_ai is not None and not fallback_used:
                if buyer and offer < prev_ai and within(prev_ai):
                    offer = prev_ai
                    message = f"I can hold at ₹{offer:,.0f}."
                    notes.append("Prevented buyer counteroffer from moving below prior offer.")
                elif not buyer and offer > prev_ai and within(prev_ai):
                    offer = prev_ai
                    message = f"I can hold at ₹{offer:,.0f}."
                    notes.append("Prevented seller counteroffer from moving above prior ask.")

            # Accept a human offer that is already better
            # for the AI than its proposed counter.
            if human_offer is not None and within(human_offer):

                if (
                    (buyer and human_offer <= offer)
                    or (not buyer and human_offer >= offer)
                ):
                    decision = "accept"
                    offer = human_offer

                    message = (
                        f"That works for me. "
                        f"I accept your offer of ₹{offer:,.0f}."
                    )

                    notes.append(
                        "The human offer was better than the counteroffer."
                    )

        # Rejection.
        if decision == "reject":
            offer = None

        # Final status.
        status = (
            "AGREEMENT_REACHED"
            if decision == "accept"
            else "REJECTED"
            if decision == "reject"
            else "IN_PROGRESS"
        )

        return {
            "decision": decision,
            "offer": offer,
            "message": message,
            "reasoning": (
                reasoning + " " + " ".join(notes)
            ).strip(),
            "status": status,
            "final_offer": (
                offer if decision == "accept" else None
            ),
            "round": req.round_no,
            "fallback": fallback_used,
            "fallback_reason": fallback_reason,
            "usage": tracker.summary(run_id),
        }

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=str(exc)
        ) from exc
