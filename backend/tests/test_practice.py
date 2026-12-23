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


def test_multiturn_fallback_concedes_progressively_instead_of_stalling():
    history = [
        {"speaker": "human", "message": "I offer 60000.", "offer": 60000, "action": "COUNTER"},
        {"speaker": "ai", "message": "I can do 72500.", "offer": 72500, "action": "COUNTER"},
    ]
    r2 = practice.practice_turn(
        _seller_request(
            history=history,
            human_offer=60000,
            human_message="Still 60000.",
            round_no=2,
            max_rounds=6,
            use_fallback=True,
        )
    )
    assert r2["decision"] == "counter"
    assert r2["offer"] < 72500
    assert r2["offer"] >= 60000


def test_live_llm_counter_prevents_backward_regression(monkeypatch):
    monkeypatch.setattr(
        practice,
        "get_agent_reply",
        lambda prompt, *, system_instruction: {
            "decision": "counter",
            "offer": {"price": 76000},
            "message": "Actually 76,000.",
            "reasoning": "Regression attempt.",
        },
    )
    result = practice.practice_turn(
        _seller_request(
            history=[
                {"speaker": "human", "message": "I offer 60000.", "offer": 60000, "action": "COUNTER"},
                {"speaker": "ai", "message": "I can do 70000.", "offer": 70000, "action": "COUNTER"},
            ],
            human_offer=62000,
            round_no=2,
            max_rounds=6,
        )
    )
    assert result["decision"] == "counter"
    assert result["offer"] == 70000
    assert "Prevented seller counteroffer" in result["reasoning"]
