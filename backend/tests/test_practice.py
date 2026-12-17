import practice
from llm_service import LLMError
from practice import AiSetup, PracticeRequest


def _seller_request(**overrides):
    values = {
        "scenario": "Software licence",
        "ai": AiSetup(role="seller", goal_price=85000, limit_price=50000),
        "human_offer": 55000,
        "human_message": "I can offer 55000.",
    }
    values.update(overrides)
    return PracticeRequest(**values)


def test_gemini_error_returns_marked_local_counteroffer(monkeypatch):
    def unavailable(prompt, *, system_instruction):
        assert prompt
        assert system_instruction
        raise LLMError("Gemini project has no billing")

    monkeypatch.setattr(practice, "get_agent_reply", unavailable)

    result = practice.practice_turn(_seller_request())

    assert result["fallback"] is True
    assert result["decision"] == "counter"
    assert result["offer"] == 70000
    assert "70,000" in result["message"]
    assert "local rule-based" in result["fallback_reason"]


def test_selected_fallback_skips_gemini_and_accepts_asking_price(monkeypatch):
    def unexpected_call(prompt, *, system_instruction):
        raise AssertionError(
            f"Gemini should not be called for {len(prompt)} characters: {system_instruction}"
        )

    monkeypatch.setattr(practice, "get_agent_reply", unexpected_call)

    result = practice.practice_turn(
        _seller_request(human_offer=85000, use_fallback=True)
    )

    assert result["fallback"] is True
    assert result["decision"] == "accept"
    assert result["offer"] == 85000
