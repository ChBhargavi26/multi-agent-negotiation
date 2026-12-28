"""
Gemini connection for the negotiation backend (Member 2).

Other members only need ONE function:

    from llm_service import get_agent_reply
    reply = get_agent_reply(prompt, system_instruction)

It always returns a checked dict in this agreed format:

    {
      "decision":  "accept" | "counter" | "reject",
      "offer":     {...terms, for example {"price": 45000, "delivery_days": 30}},
      "message":   "text the other side will see",
      "reasoning": "short private note on why"
    }

If the API fails or the answer is invalid after all retries, it raises LLMError
(or returns a safe fallback reply when you call get_agent_reply_safe).

Token usage of every successful Gemini call is recorded by token_tracker.
"""
import json
import re
import time

import config
from token_tracker import tracker


class LLMError(Exception):
    """Gemini could not give a usable answer."""


_client = None
_model_cooldowns: dict[str, float] = {}

# Gemini sometimes uses a different word for the same decision. Map them to the agreed ones.
DECISION_ALIASES = {
    "counteroffer": "counter", "counter_offer": "counter", "counter-offer": "counter",
    "counter offer": "counter", "countered": "counter",
    "accepted": "accept", "accepts": "accept", "agree": "accept", "agreed": "accept",
    "rejected": "reject", "rejects": "reject", "decline": "reject", "declined": "reject",
}


def _get_client():
    """Create the Gemini client once, on first use."""
    global _client
    if _client is None:
        from google import genai
        from google.genai import types
        _client = genai.Client(
            api_key=config.require_api_key(),
            http_options=types.HttpOptions(
                timeout=config.REQUEST_TIMEOUT_SECONDS * 1000,
                retry_options=types.HttpRetryOptions(attempts=1),
            ),
        )
    return _client


def call_gemini(prompt: str, system_instruction: str | None = None, json_mode: bool = True) -> str:
    """Send a prompt to Gemini and return the raw text. Retries on API errors, then tries the fallback model."""
    try:
        config.require_api_key()
    except RuntimeError as exc:
        raise LLMError(str(exc)) from exc

    from google.genai import types

    cfg = types.GenerateContentConfig(
        system_instruction=system_instruction,
        temperature=config.TEMPERATURE,
        response_mime_type="application/json" if json_mode else None,
    )
    last_error = None
    now = time.monotonic()
    models = list(dict.fromkeys([config.GEMINI_MODEL, config.GEMINI_FALLBACK_MODEL]))  # primary, then fallback
    for idx, model in enumerate(models):
        is_last = idx == len(models) - 1
        if not is_last and _model_cooldowns.get(model, 0.0) > now:
            continue
        delay = config.RETRY_DELAY_SECONDS
        for attempt in range(1, config.MAX_RETRIES + 1):
            try:
                response = _get_client().models.generate_content(model=model, contents=prompt, config=cfg)
                tracker.record(response, model)  # token tracking: count this call's tokens
                text = (response.text or "").strip()
                if text:
                    return text
                last_error = LLMError(f"Empty response from {model}")
            except Exception as exc:  # network, quota, rate limit, bad key, model not found ...
                last_error = exc
                err_text = str(exc)
                if "API key" in err_text or "GEMINI_API_KEY" in err_text or "PERMISSION_DENIED" in err_text:
                    raise LLMError(f"Gemini rejected the API key: {exc}") from exc
                if "429" in err_text or "RESOURCE_EXHAUSTED" in err_text:
                    if "PerDay" in err_text or not is_last:
                        cooldown = 900.0 if "PerDay" in err_text else 30.0
                        _model_cooldowns[model] = time.monotonic() + cooldown
                        break  # fail over immediately instead of sleeping through retries
                if "404" in err_text or "NOT_FOUND" in err_text:
                    _model_cooldowns[model] = time.monotonic() + 900.0
                    break
            if attempt < config.MAX_RETRIES:
                time.sleep(delay)
                delay *= 2
    raise LLMError(f"Gemini request failed after retries: {last_error}")


def parse_json(text: str) -> dict:
    """Turn the model's text into a dict. Handles ```json fences and extra words around the JSON."""
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip(), flags=re.IGNORECASE)
    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if not match:
            raise LLMError("No JSON object found in the model reply")
        try:
            data = json.loads(match.group(0))
        except json.JSONDecodeError as exc:
            raise LLMError(f"Invalid JSON in the model reply: {exc}") from exc
    if not isinstance(data, dict):
        raise LLMError("Model reply is JSON but not an object")
    return data


def validate_reply(data: dict) -> dict:
    """Check the agreed fields and clean them up. Raises LLMError if the reply is unusable."""
    decision = str(data.get("decision", "")).strip().lower()
    decision = DECISION_ALIASES.get(decision, decision)  # accept common variants such as "counteroffer"
    if decision not in config.VALID_DECISIONS:
        raise LLMError(f"decision must be one of {config.VALID_DECISIONS}, got {decision!r}")
    offer = data.get("offer", {})
    if offer is None:
        offer = {}
    if isinstance(offer, (int, float)) and not isinstance(offer, bool):
        if offer <= 0:
            raise LLMError("offer price must be positive")
        offer = {"price": offer}  # Gemini sometimes sends just the number
    if not isinstance(offer, dict):
        raise LLMError("offer must be an object")
    if decision == "counter" and not offer:
        raise LLMError("a counter must include an offer")
    message = str(data.get("message", "")).strip()
    if not message:
        raise LLMError("message is empty")
    return {
        "decision": decision,
        "offer": offer,
        "message": message,
        "reasoning": str(data.get("reasoning", "")).strip(),
    }


def get_agent_reply(prompt: str, system_instruction: str | None = None) -> dict:
    """Ask Gemini for one negotiation move. Retries with a correction note if the answer is invalid."""
    current_prompt = prompt
    last_error = None
    for _ in range(config.MAX_RETRIES):
        text = call_gemini(current_prompt, system_instruction, json_mode=True)
        try:
            return validate_reply(parse_json(text))
        except LLMError as exc:
            last_error = exc
            current_prompt = (
                f"{prompt}\n\nYour previous answer was invalid ({exc}). Reply again with ONLY a JSON object "
                'with keys "decision" (accept, counter or reject), "offer" (object), "message" and "reasoning".'
            )
    raise LLMError(f"Gemini kept returning invalid replies: {last_error}")


def get_agent_reply_safe(prompt: str, system_instruction: str | None = None) -> dict:
    """Same as get_agent_reply, but never raises. On failure it returns a marked fallback reply
    so the Orchestrator can decide what to do (for example, retry the turn or end the session)."""
    try:
        return get_agent_reply(prompt, system_instruction)
    except LLMError as exc:
        return {"decision": "counter", "offer": {}, "message": "", "reasoning": "", "error": str(exc)}