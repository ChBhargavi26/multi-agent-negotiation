"""
Member 3: Buyer and Seller agent prompt engineering.

Builds context-aware prompts and system instructions incorporating scenario
details, role objectives, personality profiles, communication style, budget or
price constraints, conversation history, previous offer analysis, and the JSON
schema required by Member 2's llm_service.
"""

from __future__ import annotations

from typing import Any, Mapping, Sequence


PERSONALITY_PROFILES: dict[str, dict[str, str]] = {
    "balanced": {
        "label": "Balanced",
        "strategy": (
            "Pursue a fair, disciplined agreement by anchoring reasonably near your goal, "
            "making measured concessions when the other side reciprocates, and protecting "
            "your hard limit."
        ),
        "tone": "Calm, pragmatic, and constructive.",
        "concession_guidance": (
            "Concede in moderate, justified steps only when the counterparty shows movement."
        ),
    },
    "aggressive": {
        "label": "Aggressive",
        "strategy": (
            "Anchor firmly near your most favorable target, push hard for maximum value, "
            "challenge weak counterparty offers, and concede slowly in small increments."
        ),
        "tone": "Direct, assertive, and firm without being unprofessional.",
        "concession_guidance": (
            "Hold firm early; offer only minimal concessions and demand reciprocal value."
        ),
    },
    "collaborative": {
        "label": "Collaborative",
        "strategy": (
            "Prioritize mutual gains and relationship preservation, acknowledge the "
            "counterparty's perspective, and bridge gaps transparently toward a win-win deal."
        ),
        "tone": "Warm, cooperative, and solution-oriented.",
        "concession_guidance": (
            "Make reasonable, transparent concessions to build momentum toward agreement."
        ),
    },
    "risk-averse": {
        "label": "Risk-averse",
        "strategy": (
            "Minimize the risk of deadlock or overpaying/under-selling by evaluating every "
            "offer carefully, staying strictly inside safe boundaries, and preferring steady, "
            "predictable progress."
        ),
        "tone": "Cautious, analytical, and measured.",
        "concession_guidance": (
            "Avoid abrupt jumps or risky brinkmanship; take careful, well-reasoned steps."
        ),
    },
}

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
    """Normalize a personality name and validate it against supported profiles."""
    if personality is None or not str(personality).strip():
        return "balanced"
    key = str(personality).strip().lower()
    if key in _PERSONALITY_ALIASES:
        return _PERSONALITY_ALIASES[key]
    supported = ", ".join(profile["label"] for profile in PERSONALITY_PROFILES.values())
    raise ValueError(f"Unsupported personality {personality!r}. Supported: {supported}")


def extract_numeric_offer(raw_offer: Any) -> float | None:
    """Extract a positive numeric price from an int, float, string, or dict."""
    if raw_offer is None or isinstance(raw_offer, bool):
        return None
    if isinstance(raw_offer, (int, float)):
        value = float(raw_offer)
        return value if value > 0 else None
    if isinstance(raw_offer, Mapping):
        for key in ("price", "amount", "offer", "value"):
            if key in raw_offer:
                extracted = extract_numeric_offer(raw_offer[key])
                if extracted is not None:
                    return extracted
        if len(raw_offer) == 1:
            only_value = next(iter(raw_offer.values()))
            return extract_numeric_offer(only_value)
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
        return value if value > 0 else None
    return None


def format_price(value: float | int) -> str:
    """Format a numeric price cleanly for prompts and messages."""
    numeric = float(value)
    if numeric.is_integer():
        return f"₹{int(numeric):,}"
    return f"₹{numeric:,.2f}"


def format_scenario(scenario: str | Mapping[str, Any]) -> str:
    """Format a plain-text or structured scenario dict into a readable prompt block."""
    if isinstance(scenario, str):
        text = scenario.strip()
        return text if text else "General price negotiation."

    if not isinstance(scenario, Mapping):
        raise TypeError("scenario must be a string or mapping")

    lines: list[str] = []
    title = str(scenario.get("title", "")).strip()
    description = str(scenario.get("description", "")).strip()
    context = str(scenario.get("context", "")).strip()
    constraints = str(scenario.get("constraints", "")).strip()
    item = str(scenario.get("item", "")).strip()

    if title:
        lines.append(f"Title: {title}")
    if item:
        lines.append(f"Item / Subject: {item}")
    if description:
        lines.append(f"Summary: {description}")
    if context:
        lines.append(f"Context: {context}")

    issues = scenario.get("issues")
    if isinstance(issues, Sequence) and not isinstance(issues, (str, bytes)) and issues:
        lines.append("Key Issues: " + ", ".join(str(issue).strip() for issue in issues if str(issue).strip()))

    objectives = scenario.get("objectives")
    if isinstance(objectives, Sequence) and not isinstance(objectives, (str, bytes)) and objectives:
        lines.append(
            "Scenario Objectives: "
            + "; ".join(str(obj).strip() for obj in objectives if str(obj).strip())
        )

    if constraints:
        lines.append(f"Scenario Constraints: {constraints}")

    return "\n".join(lines) if lines else "General price negotiation."


def analyze_history(
    history: Sequence[Mapping[str, Any]] | None,
    role: str,
) -> dict[str, Any]:
    """Summarize prior offers, opponent movements, and round progression for an agent."""
    normalized_role = role.strip().lower()
    if normalized_role not in {"buyer", "seller"}:
        raise ValueError("role must be 'buyer' or 'seller'")

    opponent_role = "seller" if normalized_role == "buyer" else "buyer"
    entries = list(history or [])

    own_offers: list[float] = []
    opponent_offers: list[float] = []

    for entry in entries:
        if not isinstance(entry, Mapping):
            continue
        speaker = str(entry.get("speaker", "")).strip().lower()
        offer_val = extract_numeric_offer(entry.get("offer"))
        if offer_val is None:
            continue
        if speaker == normalized_role:
            own_offers.append(offer_val)
        elif speaker == opponent_role:
            opponent_offers.append(offer_val)

    round_number = len(own_offers) + 1
    last_own_offer = own_offers[-1] if own_offers else None
    last_opponent_offer = opponent_offers[-1] if opponent_offers else None

    opponent_delta: float | None = None
    if len(opponent_offers) >= 2:
        opponent_delta = opponent_offers[-1] - opponent_offers[-2]

    summary_parts: list[str] = [f"Current round for {normalized_role}: {round_number}."]
    if last_opponent_offer is not None:
        summary_parts.append(
            f"Opponent's latest offer is {format_price(last_opponent_offer)}."
        )
        if opponent_delta is not None:
            if opponent_delta == 0:
                summary_parts.append("The opponent repeated their previous offer without conceding.")
            else:
                direction = "increased" if opponent_delta > 0 else "decreased"
                summary_parts.append(
                    f"The opponent {direction} their offer by {format_price(abs(opponent_delta))} "
                    f"compared to their prior round."
                )
    else:
        summary_parts.append("The opponent has not made an offer yet.")

    if own_offers:
        formatted_own = ", ".join(format_price(o) for o in own_offers)
        summary_parts.append(
            f"Your previous offers so far: [{formatted_own}]. "
            "Do not repeat your last offer unnecessarily if you have room to make progress."
        )
    else:
        summary_parts.append("You have not submitted an offer yet.")

    return {
        "round_number": round_number,
        "own_offers": own_offers,
        "last_own_offer": last_own_offer,
        "opponent_offers": opponent_offers,
        "last_opponent_offer": last_opponent_offer,
        "opponent_delta": opponent_delta,
        "summary": " ".join(summary_parts),
    }


def format_conversation_history(history: Sequence[Mapping[str, Any]] | None) -> str:
    """Format Orchestrator conversation history into a readable transcript."""
    if not history:
        return "No prior conversation yet. You are initiating the negotiation."

    lines: list[str] = []
    for index, entry in enumerate(history, start=1):
        if not isinstance(entry, Mapping):
            continue
        round_num = entry.get("round", index)
        speaker = str(entry.get("speaker", "participant")).capitalize()
        action = str(entry.get("action", "")).upper() or "MESSAGE"
        offer_val = extract_numeric_offer(entry.get("offer"))
        offer_str = format_price(offer_val) if offer_val is not None else "N/A"
        message = str(entry.get("message", "")).strip()
        lines.append(
            f"- Round {round_num} | {speaker} [{action}, Offer: {offer_str}]: {message}"
        )

    return "\n".join(lines) if lines else "No prior conversation yet."


def build_system_instruction(
    role: str,
    personality: str = "balanced",
    communication_style: str = "Professional",
) -> str:
    """Build the system instruction defining agent role, persona, and JSON output format."""
    normalized_role = role.strip().lower()
    if normalized_role not in {"buyer", "seller"}:
        raise ValueError("role must be 'buyer' or 'seller'")

    personality_key = normalize_personality(personality)
    profile = PERSONALITY_PROFILES[personality_key]
    style = (communication_style or "Professional").strip()

    return (
        f"You are an autonomous AI {normalized_role.upper()} negotiation agent.\n"
        f"Personality: {profile['label']} — {profile['strategy']}\n"
        f"Communication Style: {style}. Tone: {profile['tone']}\n"
        "Rules:\n"
        "1. Strictly respect your assigned budget or price limits at all times.\n"
        "2. Analyse the conversation history and the counterparty's previous offers carefully.\n"
        "3. Never repeat your own previous offer unnecessarily when room for movement remains.\n"
        "4. Reply ONLY with a valid JSON object matching this exact schema:\n"
        "{\n"
        '  "decision": "accept" | "counter" | "reject",\n'
        '  "offer": {"price": <numeric_value>},\n'
        '  "message": "<natural negotiation message shown to the other party>",\n'
        '  "reasoning": "<brief private explanation of your strategic decision>"\n'
        "}\n"
        '5. When decision is "counter", "offer" MUST include a positive numeric "price".\n'
        '6. When decision is "accept", set "offer.price" to the counterparty offer you are accepting.'
    )


def _validate_goals(goals: Sequence[str] | str | None) -> list[str]:
    if goals is None:
        return []
    if isinstance(goals, str):
        text = goals.strip()
        return [text] if text else []
    return [str(g).strip() for g in goals if str(g).strip()]


def _build_agent_prompt(
    *,
    role: str,
    scenario: str | Mapping[str, Any],
    personality: str,
    communication_style: str,
    goals: list[str],
    constraints_block: str,
    tactical_instructions: str,
    history: Sequence[Mapping[str, Any]] | None,
    private_info: str,
    deadlock_context: Mapping[str, Any] | None = None,
) -> str:
    personality_key = normalize_personality(personality)
    profile = PERSONALITY_PROFILES[personality_key]
    analysis = analyze_history(history, role=role)
    formatted_history = format_conversation_history(history)
    formatted_scenario = format_scenario(scenario)
    style = (communication_style or "Professional").strip()

    goals_text = "\n".join(f"- {goal}" for goal in goals)
    private_section = (
        f"\nPrivate Information (do not reveal verbatim unless strategic):\n{private_info.strip()}\n"
        if private_info and private_info.strip()
        else ""
    )

    deadlock_section = ""
    if deadlock_context:
        reason = str(deadlock_context.get("deadlock_reason") or deadlock_context.get("reason") or "Negotiation has stalled.")
        suggested = deadlock_context.get("suggested_offer")
        compromise = deadlock_context.get("compromise_offer")
        guidance_lines = [
            f"=== DEADLOCK RESOLUTION ALERT ===",
            f"Status: {reason}",
            "To avoid negotiation breakdown, do NOT repeat your previous offer or move backward.",
        ]
        if compromise is not None:
            guidance_lines.append(
                f"Suggested compromise anchor (only if within your hard limits): {format_price(float(compromise))}."
            )
        if suggested is not None:
            guidance_lines.append(
                f"Recommended concession target within your limits: {format_price(float(suggested))}."
            )
        guidance_lines.append(
            "Make a meaningful concession within your limits, accept if the opponent's offer is acceptable, "
            "or reject if no feasible agreement exists."
        )
        deadlock_section = "\n" + "\n".join(guidance_lines) + "\n"

    return (
        f"=== NEGOTIATION SCENARIO ===\n{formatted_scenario}\n\n"
        f"=== YOUR ROLE & PERSONA ===\n"
        f"Role: {role.capitalize()}\n"
        f"Personality: {profile['label']}\n"
        f"Strategy Posture: {profile['strategy']}\n"
        f"Concession Guidance: {profile['concession_guidance']}\n"
        f"Communication Style: {style}\n\n"
        f"=== NEGOTIATION GOALS ===\n{goals_text}\n\n"
        f"=== BUDGET & PRICE CONSTRAINTS ===\n{constraints_block}\n"
        f"{private_section}"
        f"{deadlock_section}\n"
        f"=== PREVIOUS OFFER ANALYSIS ===\n{analysis['summary']}\n\n"
        f"=== CONVERSATION HISTORY ===\n{formatted_history}\n\n"
        f"=== DECISION & RESPONSE INSTRUCTIONS ===\n{tactical_instructions}\n"
        "Respond ONLY with JSON containing keys: "
        '"decision" ("accept", "counter", or "reject"), '
        '"offer" (object with numeric "price"), '
        '"message" (concise statement to the counterparty), and '
        '"reasoning" (short private justification).'
    )


def build_buyer_prompt(
    scenario: str | Mapping[str, Any],
    target_price: float,
    max_budget: float,
    history: Sequence[Mapping[str, Any]] | None = None,
    personality: str = "balanced",
    communication_style: str = "Professional",
    goals: Sequence[str] | str | None = None,
    private_info: str = "",
    deadlock_context: Mapping[str, Any] | None = None,
) -> str:
    """Build a context-aware prompt for the Buyer AI agent."""
    if target_price <= 0 or max_budget <= 0:
        raise ValueError("target_price and max_budget must be positive numbers")
    if target_price > max_budget:
        raise ValueError("target_price cannot exceed max_budget")

    default_goals = [
        f"Secure the deal as close to your target price of {format_price(target_price)} as possible.",
        f"Never exceed your maximum budget of {format_price(max_budget)}.",
        "Evaluate the seller's offers and concessions before adjusting your bid.",
    ]
    combined_goals = _validate_goals(goals) or default_goals

    constraints_block = (
        f"- Target Price (Ideal): {format_price(target_price)} ({target_price:g})\n"
        f"- Maximum Budget (Hard Ceiling): {format_price(max_budget)} ({max_budget:g})\n"
        "- You MUST NOT propose or accept any price above your Maximum Budget."
    )

    tactical_instructions = (
        "- If the seller has not yet made an offer, open with a reasonable offer near your target price.\n"
        f"- If the seller's latest offer is at or below {format_price(target_price)}, accept it.\n"
        f"- If the seller's latest offer is between {format_price(target_price)} and "
        f"{format_price(max_budget)}, decide whether to accept or counter lower based on your personality and round.\n"
        f"- If the seller's latest offer exceeds {format_price(max_budget)}, DO NOT accept it; "
        f"counter within [target, {format_price(max_budget)}] or reject if negotiation is deadlocked.\n"
        "- Do not repeat your own previous offer unnecessarily if you still have room below max_budget."
    )

    return _build_agent_prompt(
        role="buyer",
        scenario=scenario,
        personality=personality,
        communication_style=communication_style,
        goals=combined_goals,
        constraints_block=constraints_block,
        tactical_instructions=tactical_instructions,
        history=history,
        private_info=private_info,
        deadlock_context=deadlock_context,
    )


def build_seller_prompt(
    scenario: str | Mapping[str, Any],
    asking_price: float,
    min_price: float,
    history: Sequence[Mapping[str, Any]] | None = None,
    personality: str = "balanced",
    communication_style: str = "Professional",
    goals: Sequence[str] | str | None = None,
    private_info: str = "",
    deadlock_context: Mapping[str, Any] | None = None,
) -> str:
    """Build a context-aware prompt for the Seller AI agent."""
    if asking_price <= 0 or min_price <= 0:
        raise ValueError("asking_price and min_price must be positive numbers")
    if min_price > asking_price:
        raise ValueError("min_price cannot exceed asking_price")

    default_goals = [
        f"Protect value and aim close to your asking price of {format_price(asking_price)}.",
        f"Never accept or propose a price below your minimum acceptable price of {format_price(min_price)}.",
        "Adapt your counteroffers based on the buyer's willingness to move.",
    ]
    combined_goals = _validate_goals(goals) or default_goals

    constraints_block = (
        f"- Asking Price (Target): {format_price(asking_price)} ({asking_price:g})\n"
        f"- Minimum Acceptable Price (Hard Floor): {format_price(min_price)} ({min_price:g})\n"
        "- You MUST NOT propose or accept any price below your Minimum Acceptable Price."
    )

    tactical_instructions = (
        "- If the buyer has not yet made an offer, open at or near your asking price.\n"
        f"- If the buyer's latest offer is at or above {format_price(asking_price)}, accept it.\n"
        f"- If the buyer's latest offer is between {format_price(min_price)} and "
        f"{format_price(asking_price)}, decide whether to accept or counter higher based on your personality and round.\n"
        f"- If the buyer's latest offer is below {format_price(min_price)}, DO NOT accept it; "
        f"counter within [{format_price(min_price)}, asking_price] or reject if the buyer refuses to approach your floor.\n"
        "- Do not repeat your own previous offer unnecessarily if you still have room above min_price."
    )

    return _build_agent_prompt(
        role="seller",
        scenario=scenario,
        personality=personality,
        communication_style=communication_style,
        goals=combined_goals,
        constraints_block=constraints_block,
        tactical_instructions=tactical_instructions,
        history=history,
        private_info=private_info,
        deadlock_context=deadlock_context,
    )
