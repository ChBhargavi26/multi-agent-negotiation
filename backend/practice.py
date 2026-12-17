"""Member 2 (Milestone 3): Human Practice Mode. One human vs one AI agent."""

from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from llm_service import LLMError, get_agent_reply

router = APIRouter(prefix="/practice", tags=["practice"])

STYLES = {
    "aggressive": "Open firm, concede slowly in small steps and push back on weak offers.",
    "collaborative": "Look for win-win terms, concede at a steady pace and stay friendly.",
    "risk-averse": "Avoid risk. Prefer a safe, reasonable deal over a perfect one and concede carefully.",
    "balanced": "Be fair and concede at a moderate pace.",
}


class Turn(BaseModel):
    speaker: str  # "human" or "ai"
    message: str = ""
    offer: Optional[float] = None
    action: str = ""


class AiSetup(BaseModel):
    role: str  # "buyer" or "seller"
    goal_price: float   # buyer: target price, seller: asking price
    limit_price: float  # buyer: maximum budget, seller: minimum price
    personality: str = "balanced"
    communication_style: str = "Professional"


class PracticeRequest(BaseModel):
    scenario: str
    ai: AiSetup
    history: List[Turn] = []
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
        value = float(str(raw).replace(",", "").replace("₹", "").replace("$", "").strip())
    except ValueError:
        return None
    return value if value > 0 else None


def _fallback_reply(req: PracticeRequest) -> dict:
    ai = req.ai
    human_offer = req.human_offer
    target = ai.goal_price
    limit = ai.limit_price
    at_round_limit = req.round_no >= req.max_rounds

    if ai.role == "buyer":
        if human_offer is None:
            offer = target
            decision = "counter"
        elif human_offer <= target or (at_round_limit and human_offer <= limit):
            offer = human_offer
            decision = "accept"
        else:
            ceiling = min(human_offer, limit)
            offer = min(limit, max(target, round((target + ceiling) / 2)))
            decision = "accept" if human_offer <= limit and offer >= human_offer else "counter"
    elif human_offer is None:
        offer = target
        decision = "counter"
    elif human_offer >= target or (at_round_limit and human_offer >= limit):
        offer = human_offer
        decision = "accept"
    else:
        anchor = max(human_offer, limit)
        offer = max(limit, round((target + anchor) / 2))
        decision = "counter"

    amount = f"{offer:,.0f}"
    message = (
        f"I can offer ₹{amount}."
        if ai.role == "buyer" and decision == "counter"
        else f"I can move to ₹{amount}."
        if decision == "counter"
        else f"I accept your offer of ₹{amount}."
    )
    return {
        "decision": decision,
        "offer": offer,
        "message": message,
        "reasoning": "A local rule-based fallback generated this response because Gemini was unavailable.",
    }


def _fallback_reason(error: LLMError) -> str:
    detail = str(error).lower()
    if any(marker in detail for marker in ("permission_denied", "403", "billing", "free tier")):
        return (
            "Gemini returned 403 Permission Denied. Check billing and API access for "
            "the project linked to your API key."
        )
    if any(marker in detail for marker in ("api key", "401", "unauthenticated")):
        return "Gemini rejected the API key. Check that it is active and belongs to the intended project."
    if any(marker in detail for marker in ("quota", "429", "resource_exhausted")):
        return "Gemini quota or rate limit was reached. Check the project's plan and quota."
    return "Gemini request failed. Local rule-based negotiation is active."


def _build_prompt(req: PracticeRequest) -> str:
    ai = req.ai
    buyer = ai.role == "buyer"
    style = STYLES.get(ai.personality.lower(), STYLES["balanced"])
    direction = (
        f"You are the BUYER. You want to pay as little as possible. Target price: {ai.goal_price:,.0f}. "
        f"HARD LIMIT: never accept or offer more than {ai.limit_price:,.0f}."
        if buyer else
        f"You are the SELLER. You want to get as much as possible. Asking price: {ai.goal_price:,.0f}. "
        f"HARD LIMIT: never accept or offer less than {ai.limit_price:,.0f}."
    )
    lines = []
    for t in req.history:
        who = "Human" if t.speaker == "human" else "You"
        offer = f" [offer {t.offer:,.0f}]" if t.offer is not None else ""
        lines.append(f"{who}: {t.message}{offer}")
    now_offer = f"{req.human_offer:,.0f}" if req.human_offer is not None else "no price stated"
    return f"""Scenario: {req.scenario}
{direction}
Personality: {ai.personality}. {style}
Communication style: {ai.communication_style}.
Never reveal your hard limit to the human.

Round {req.round_no} of {req.max_rounds}.
Conversation so far:
{chr(10).join(lines) if lines else "(nothing yet)"}

The human now says: "{req.human_message}" with an offer of: {now_offer}.

Decide: accept, counter or reject. If you counter, give a price.
Reply with JSON only, with these keys:
decision (accept | counter | reject), offer (an object like {{"price": 12345}}),
message (what you say to the human, 1 to 3 sentences),
reasoning (one short private note on why)."""


@router.post("/turn")
def practice_turn(req: PracticeRequest):
    try:
        ai = req.ai
        buyer = ai.role == "buyer"
        within = (lambda p: p <= ai.limit_price) if buyer else (lambda p: p >= ai.limit_price)
        h = req.human_offer

        fallback_used = req.use_fallback
        fallback_reason = (
            "Local fallback is selected for this session. Reset the session to retry Gemini."
            if fallback_used
            else None
        )
        if fallback_used:
            reply = _fallback_reply(req)
        else:
            try:
                reply = get_agent_reply(
                    _build_prompt(req),
                    system_instruction="You are a negotiation agent. Reply with JSON only.",
                )
            except LLMError as exc:
                fallback_used = True
                fallback_reason = _fallback_reason(exc)
                reply = _fallback_reply(req)
        decision = str(reply.get("decision", "counter")).lower()
        offer = _price(reply.get("offer"))
        message = str(reply.get("message", ""))
        reasoning = str(reply.get("reasoning", ""))
        notes = []

        # Code-side guards: the AI can never break its own hard limit.
        if decision == "accept" and (h is None or not within(h)):
            decision = "counter"
            notes.append("Accept overridden: human offer is outside the AI's limit.")
        if decision == "counter":
            if offer is None or not within(offer):
                offer = ai.limit_price
                message = f"The best I can do is {offer:,.0f}."
                notes.append("Counter clamped to the AI's hard limit.")
            # Never counter with something worse for the AI than the human's own offer.
            if h is not None and within(h) and ((buyer and offer >= h) or (not buyer and offer <= h)):
                decision, offer = "accept", h
                message = f"That works for me. I accept your offer of {h:,.0f}."
                notes.append("Human offer already beats the counter, so it was accepted.")
        if decision == "accept":
            offer = h
        if decision == "reject":
            offer = None
        if decision not in ("accept", "counter", "reject"):
            decision = "counter"
            offer = offer if offer and within(offer) else ai.limit_price
            message = f"The best I can do is {offer:,.0f}."

        status = "AGREEMENT_REACHED" if decision == "accept" else "REJECTED" if decision == "reject" else "IN_PROGRESS"
        return {
            "decision": decision,
            "offer": offer,
            "message": message,
            "reasoning": (reasoning + " " + " ".join(notes)).strip(),
            "status": status,
            "final_offer": offer if decision == "accept" else None,
            "round": req.round_no,
            "fallback": fallback_used,
            "fallback_reason": fallback_reason,
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))