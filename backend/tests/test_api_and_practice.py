"""API and Human-vs-AI Practice Mode tests using FastAPI TestClient and deterministic mocks."""

import os
import sys
from unittest.mock import patch

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from fastapi.testclient import TestClient

import agents
import config
import llm_service
import main
import practice

client = TestClient(main.app)


# ======================================================================
# E. FASTAPI ENDPOINT TESTS (/health & /negotiate/run)
# ======================================================================


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_api_negotiate_run_successful_agreement():
    replies = iter([
        {"decision": "counter", "offer": {"price": 44000}, "message": "I offer ₹44,000.", "reasoning": "Open."},
        {"decision": "counter", "offer": {"price": 56000}, "message": "I ask ₹56,000.", "reasoning": "Ask."},
        {"decision": "counter", "offer": {"price": 49000}, "message": "I can do ₹49,000.", "reasoning": "Step up."},
        {"decision": "counter", "offer": {"price": 50000}, "message": "I can drop to ₹50,000.", "reasoning": "Meet."},
        {"decision": "accept", "offer": {"price": 50000}, "message": "Deal at ₹50,000.", "reasoning": "Accepted."},
    ])

    with patch.object(agents, "get_agent_reply_safe", side_effect=lambda *a, **k: next(replies)):
        response = client.post(
            "/negotiate/run",
            json={
                "scenario": "Vendor Pricing Negotiation: enterprise laptop procurement.",
                "buyer": {
                    "target_price": 44000,
                    "max_budget": 52000,
                    "personality": "balanced",
                    "communication_style": "Professional",
                },
                "seller": {
                    "asking_price": 56000,
                    "min_price": 48000,
                    "personality": "collaborative",
                    "communication_style": "Friendly",
                },
                "max_rounds": 5,
            },
        )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "AGREEMENT_REACHED"
    assert data["final_offer"] == 50000
    assert data["deadlock_detected"] is False
    assert data["history"][0]["reasoning"] == "Open."
    assert "usage" in data
    assert "total" in data["usage"]


def test_missing_api_key_fails_fast_without_retry_delay():
    with patch.object(config, "GEMINI_API_KEY", ""), patch.object(llm_service.time, "sleep") as mock_sleep:
        try:
            llm_service.call_gemini("hello")
            assert False, "Expected LLMError when GEMINI_API_KEY is missing"
        except llm_service.LLMError as exc:
            assert "GEMINI_API_KEY is missing" in str(exc)
        mock_sleep.assert_not_called()


def test_quota_429_switches_to_fallback_without_sleep():
    calls = []

    class FakeResp:
        text = '{"decision":"counter","offer":{"price":50000},"message":"Hi","reasoning":"ok"}'
        usage_metadata = None

    class FakeModels:
        def generate_content(self, *, model, contents, config):
            calls.append(model)
            if model == "primary-model":
                raise RuntimeError("429 RESOURCE_EXHAUSTED PerDay free_tier limit exceeded")
            return FakeResp()

    class FakeClient:
        models = FakeModels()

    llm_service._model_cooldowns.clear()
    with (
        patch.object(config, "GEMINI_API_KEY", "fake-key"),
        patch.object(config, "GEMINI_MODEL", "primary-model"),
        patch.object(config, "GEMINI_FALLBACK_MODEL", "fallback-model"),
        patch.object(llm_service, "_get_client", return_value=FakeClient()),
        patch.object(llm_service.time, "sleep") as mock_sleep,
    ):
        out1 = llm_service.call_gemini("hello")
        out2 = llm_service.call_gemini("hello again")

    assert "50000" in out1 and "50000" in out2
    assert calls == ["primary-model", "fallback-model", "fallback-model"]
    mock_sleep.assert_not_called()
    llm_service._model_cooldowns.clear()


def test_api_negotiate_run_deadlock_response():
    # Non-overlapping hard limits where LLM repeats at limits -> DEADLOCK_DETECTED.
    def fake_llm(prompt, system_instruction=None):
        if "BUYER" in (system_instruction or ""):
            return {
                "decision": "counter",
                "offer": {"price": 42000},
                "message": "₹42,000 is my maximum budget.",
                "reasoning": "At ceiling.",
            }
        return {
            "decision": "counter",
            "offer": {"price": 52000},
            "message": "₹52,000 is my minimum price.",
            "reasoning": "At floor.",
        }

    with patch.object(agents, "get_agent_reply_safe", side_effect=fake_llm):
        response = client.post(
            "/negotiate/run",
            json={
                "scenario": "Job Offer Negotiation",
                "buyer": {"target_price": 38000, "max_budget": 42000, "personality": "aggressive"},
                "seller": {"asking_price": 58000, "min_price": 52000, "personality": "aggressive"},
                "max_rounds": 6,
            },
        )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "DEADLOCK_DETECTED"
    assert data["deadlock_detected"] is True
    assert data["deadlock_resolved"] is False
    assert "No agreement is possible" in data["termination_reason"]


def test_api_negotiate_run_max_rounds_response():
    # Slow steady convergence that runs out of rounds at max_rounds=2 -> MAX_ROUNDS_REACHED.
    replies = iter([
        {"decision": "counter", "offer": {"price": 40000}, "message": "₹40,000", "reasoning": "R1 buyer"},
        {"decision": "counter", "offer": {"price": 60000}, "message": "₹60,000", "reasoning": "R1 seller"},
        {"decision": "counter", "offer": {"price": 42000}, "message": "₹42,000", "reasoning": "R2 buyer"},
        {"decision": "counter", "offer": {"price": 58000}, "message": "₹58,000", "reasoning": "R2 seller"},
    ])

    with patch.object(agents, "get_agent_reply_safe", side_effect=lambda *a, **k: next(replies)):
        response = client.post(
            "/negotiate/run",
            json={
                "scenario": "Project Budget Allocation",
                "buyer": {"target_price": 40000, "max_budget": 52000, "personality": "aggressive"},
                "seller": {"asking_price": 60000, "min_price": 48000, "personality": "aggressive"},
                "max_rounds": 2,
            },
        )

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "MAX_ROUNDS_REACHED"
    assert data["current_round"] == 2
    assert data["deadlock_detected"] is False


def test_api_negotiate_run_invalid_payloads_and_error_handling():
    # Missing required fields -> FastAPI 422 validation error.
    missing = client.post("/negotiate/run", json={"scenario": "Incomplete"})
    assert missing.status_code == 422

    # Invalid domain bounds (target_price > max_budget) -> 500 with detail.
    bad_bounds = client.post(
        "/negotiate/run",
        json={
            "scenario": "Bad bounds",
            "buyer": {"target_price": 60000, "max_budget": 50000},
            "seller": {"asking_price": 60000, "min_price": 45000},
            "max_rounds": 5,
        },
    )
    assert bad_bounds.status_code == 500
    assert "target_price cannot exceed max_budget" in bad_bounds.json()["detail"]

    # Invalid max_rounds -> 500 with detail.
    bad_rounds = client.post(
        "/negotiate/run",
        json={
            "scenario": "Bad rounds",
            "buyer": {"target_price": 40000, "max_budget": 50000},
            "seller": {"asking_price": 60000, "min_price": 45000},
            "max_rounds": 0,
        },
    )
    assert bad_rounds.status_code == 500
    assert "max_rounds" in bad_rounds.json()["detail"]


# ======================================================================
# D2 & E. HUMAN VS AI PRACTICE MODE TESTS (/practice/turn)
# ======================================================================


def test_practice_mode_seller_ai_counter_and_accept_flow():
    with patch.object(
        practice,
        "get_agent_reply",
        return_value={
            "decision": "counter",
            "offer": {"price": 54000},
            "message": "I can bring the price down to ₹54,000.",
            "reasoning": "Balanced concession above 48k floor.",
        },
    ):
        r1 = client.post(
            "/practice/turn",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "ai": {
                    "role": "seller",
                    "goal_price": 60000,
                    "limit_price": 48000,
                    "personality": "balanced",
                    "communication_style": "Professional",
                },
                "history": [],
                "human_offer": 45000,
                "human_message": "Can we start at 45,000?",
                "round_no": 1,
                "max_rounds": 5,
            },
        )
    assert r1.status_code == 200
    d1 = r1.json()
    assert d1["decision"] == "counter"
    assert d1["offer"] == 54000
    assert d1["status"] == "IN_PROGRESS"

    with patch.object(
        practice,
        "get_agent_reply",
        return_value={
            "decision": "accept",
            "offer": {"price": 51000},
            "message": "₹51,000 works for us. Deal!",
            "reasoning": "Above min_price.",
        },
    ):
        r2 = client.post(
            "/practice/turn",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "ai": {
                    "role": "seller",
                    "goal_price": 60000,
                    "limit_price": 48000,
                    "personality": "balanced",
                },
                "history": [
                    {"speaker": "human", "message": "Can we start at 45,000?", "offer": 45000, "action": "COUNTER"},
                    {"speaker": "ai", "message": d1["message"], "offer": 54000, "action": "COUNTER"},
                ],
                "human_offer": 51000,
                "human_message": "How about 51,000?",
                "round_no": 2,
                "max_rounds": 5,
            },
        )
    assert r2.status_code == 200
    d2 = r2.json()
    assert d2["decision"] == "accept"
    assert d2["status"] == "AGREEMENT_REACHED"
    assert d2["final_offer"] == 51000


def test_practice_mode_buyer_ai_hard_limit_guards():
    # Guard 1: AI tries to accept human offer ABOVE buyer's limit_price -> overridden to counter.
    with patch.object(
        practice,
        "get_agent_reply",
        return_value={
            "decision": "accept",
            "offer": {"price": 58000},
            "message": "Okay 58k.",
            "reasoning": "Exceeds limit.",
        },
    ):
        r_override = client.post(
            "/practice/turn",
            json={
                "scenario": "Job Offer Negotiation",
                "ai": {"role": "buyer", "goal_price": 45000, "limit_price": 52000, "personality": "aggressive"},
                "history": [],
                "human_offer": 58000,
                "human_message": "I want 58,000.",
                "round_no": 1,
                "max_rounds": 5,
            },
        )
    assert r_override.status_code == 200
    d_override = r_override.json()
    assert d_override["decision"] == "counter"
    assert d_override["offer"] == 52000
    assert d_override["status"] == "IN_PROGRESS"
    assert "outside the AI's limit" in d_override["reasoning"]

    # Guard 2: Human offer (49,000) beats AI counter (51,000) within buyer limit (52,000) -> auto-accepts 49,000.
    with patch.object(
        practice,
        "get_agent_reply",
        return_value={
            "decision": "counter",
            "offer": {"price": 51000},
            "message": "How about 51,000?",
            "reasoning": "Countering.",
        },
    ):
        r_auto = client.post(
            "/practice/turn",
            json={
                "scenario": "Project Budget Allocation",
                "ai": {"role": "buyer", "goal_price": 45000, "limit_price": 52000, "personality": "collaborative"},
                "history": [],
                "human_offer": 49000,
                "human_message": "I can do 49,000.",
                "round_no": 2,
                "max_rounds": 5,
            },
        )
    assert r_auto.status_code == 200
    d_auto = r_auto.json()
    assert d_auto["decision"] == "accept"
    assert d_auto["final_offer"] == 49000
    assert d_auto["status"] == "AGREEMENT_REACHED"


def test_practice_mode_reject_and_error_handling():
    with patch.object(
        practice,
        "get_agent_reply",
        return_value={
            "decision": "reject",
            "offer": {},
            "message": "That is too far from our budget.",
            "reasoning": "No deal.",
        },
    ):
        r_rej = client.post(
            "/practice/turn",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "ai": {"role": "buyer", "goal_price": 40000, "limit_price": 45000},
                "human_offer": 75000,
                "human_message": "Take 75,000.",
                "round_no": 3,
                "max_rounds": 5,
            },
        )
    assert r_rej.status_code == 200
    assert r_rej.json()["status"] == "REJECTED"
    assert r_rej.json()["final_offer"] is None

    with patch.object(practice, "get_agent_reply", side_effect=RuntimeError("LLM outage")):
        r_err = client.post(
            "/practice/turn",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "ai": {"role": "seller", "goal_price": 60000, "limit_price": 50000},
                "human_offer": 45000,
                "human_message": "45k?",
                "round_no": 1,
                "max_rounds": 5,
            },
        )
    assert r_err.status_code == 500
    assert "LLM outage" in r_err.json()["detail"]


# ======================================================================
# DEADLOCK CHECK API TESTS (/deadlock/check)
# ======================================================================


def test_deadlock_check_endpoint_converging_and_deadlocked_histories():
    converging = client.post(
        "/deadlock/check",
        json={
            "history": [
                {"round": 1, "speaker": "buyer", "offer": 45000, "action": "COUNTER"},
                {"round": 1, "speaker": "seller", "offer": 60000, "action": "COUNTER"},
                {"round": 2, "speaker": "buyer", "offer": 50000, "action": "COUNTER"},
                {"round": 2, "speaker": "seller", "offer": 55000, "action": "COUNTER"},
            ],
            "buyer_target": 45000,
            "buyer_max_budget": 54000,
            "seller_asking": 60000,
            "seller_min_price": 50000,
        },
    )
    assert converging.status_code == 200
    c_data = converging.json()
    assert c_data["detected"] is False
    assert c_data["resolution"] is None

    deadlocked = client.post(
        "/deadlock/check",
        json={
            "history": [
                {"round": 1, "speaker": "buyer", "offer": 45000, "action": "COUNTER"},
                {"round": 1, "speaker": "seller", "offer": 60000, "action": "COUNTER"},
                {"round": 2, "speaker": "buyer", "offer": 45000, "action": "COUNTER"},
                {"round": 2, "speaker": "seller", "offer": 59000, "action": "COUNTER"},
                {"round": 3, "speaker": "buyer", "offer": 45000, "action": "COUNTER"},
            ],
            "buyer_target": 45000,
            "buyer_max_budget": 55000,
            "seller_asking": 60000,
            "seller_min_price": 50000,
            "buyer_personality": "balanced",
            "seller_personality": "collaborative",
        },
    )
    assert deadlocked.status_code == 200
    d_data = deadlocked.json()
    assert d_data["detected"] is True
    assert d_data["kind"] == "repeated_buyer"
    assert d_data["resolution"] is not None
    assert d_data["resolution"]["resolvable"] is True
    assert d_data["resolution"]["suggested_buyer_offer"] > 45000


def test_api_all_four_runtime_deadlock_scenarios():
    # 1. Both agents repeatedly offer the same prices (at non-overlapping limits -> DEADLOCK_DETECTED)
    def same_price_llm(prompt, system_instruction=None):
        if "BUYER" in (system_instruction or ""):
            return {"decision": "counter", "offer": {"price": 45000}, "message": "45k", "reasoning": "Repeat"}
        return {"decision": "counter", "offer": {"price": 60000}, "message": "60k", "reasoning": "Repeat"}

    with patch.object(agents, "get_agent_reply_safe", side_effect=same_price_llm):
        r1 = client.post(
            "/negotiate/run",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "buyer": {"target_price": 40000, "max_budget": 45000, "personality": "aggressive"},
                "seller": {"asking_price": 65000, "min_price": 60000, "personality": "aggressive"},
                "max_rounds": 5,
            },
        ).json()
    assert r1["status"] == "DEADLOCK_DETECTED"
    assert r1["deadlock_detected"] is True

    # 2. Both agents make extremely small price changes (50/turn on 20,000 gap) -> deadlock detected & resolved
    b_tiny = iter([40000, 40050, 40100, 40150, 50000])
    s_tiny = iter([60000, 59950, 59900, 59850, 50000])

    def tiny_llm(prompt, system_instruction=None):
        p = next(b_tiny if "BUYER" in (system_instruction or "") else s_tiny)
        decision = "accept" if p == 50000 else "counter"
        return {"decision": decision, "offer": {"price": p}, "message": f"{p}", "reasoning": "Tiny step"}

    with patch.object(agents, "get_agent_reply_safe", side_effect=tiny_llm):
        r2 = client.post(
            "/negotiate/run",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "buyer": {"target_price": 40000, "max_budget": 55000, "personality": "aggressive"},
                "seller": {"asking_price": 60000, "min_price": 48000, "personality": "aggressive"},
                "max_rounds": 5,
            },
        ).json()
    assert r2["deadlock_detected"] is True
    assert r2["deadlock_type"] == "no_progress"
    assert r2["deadlock_resolved"] is True

    # 3. Both agents keep oscillating between varying prices -> oscillation detected & resolved
    b_osc = iter([42000, 46000, 43000, 46500, 43500])
    s_osc = iter([58000, 54000, 57000, 53500, 56500])

    def osc_llm(prompt, system_instruction=None):
        p = next(b_osc if "BUYER" in (system_instruction or "") else s_osc, 50000)
        return {"decision": "counter", "offer": {"price": p}, "message": f"{p}", "reasoning": "Oscillating"}

    with patch.object(agents, "get_agent_reply_safe", side_effect=osc_llm):
        r3 = client.post(
            "/negotiate/run",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "buyer": {"target_price": 42000, "max_budget": 55000, "personality": "balanced"},
                "seller": {"asking_price": 58000, "min_price": 48000, "personality": "balanced"},
                "max_rounds": 5,
            },
        ).json()
    assert r3["deadlock_detected"] is True
    assert r3["deadlock_type"] == "oscillation"
    assert r3["deadlock_resolved"] is True

    # 4. Both agents make meaningful concessions -> NO deadlock triggered
    b_conv = iter([40000, 44000, 48000, 50000])
    s_conv = iter([60000, 55000, 51000])

    def conv_llm(prompt, system_instruction=None):
        if "BUYER" in (system_instruction or ""):
            p = next(b_conv)
            return {"decision": "accept" if p == 50000 else "counter", "offer": {"price": p}, "message": f"{p}", "reasoning": "Converging"}
        p = next(s_conv)
        return {"decision": "counter", "offer": {"price": p}, "message": f"{p}", "reasoning": "Converging"}

    with patch.object(agents, "get_agent_reply_safe", side_effect=conv_llm):
        r4 = client.post(
            "/negotiate/run",
            json={
                "scenario": "Vendor Pricing Negotiation",
                "buyer": {"target_price": 40000, "max_budget": 55000, "personality": "balanced"},
                "seller": {"asking_price": 60000, "min_price": 48000, "personality": "balanced"},
                "max_rounds": 5,
            },
        ).json()
    assert r4["status"] == "AGREEMENT_REACHED"
    assert r4["deadlock_detected"] is False
    assert r4["deadlock_events"] == []

