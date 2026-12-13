import pytest
from orchestrator import NegotiationOrchestrator


class MockAgent:
    def __init__(self, response):
        self.response = response

    def respond(self, history):
        return self.response.copy()


class MockEvaluator:
    def evaluate(self, response):
        return {
            "decision": response["action"],
            "message": "Mock evaluation",
            "offer": response.get("offer")
        }


def test_agreement():
    buyer = MockAgent({
        "message": "I accept",
        "offer": 40000,
        "action": "ACCEPT"
    })

    seller = MockAgent({
        "message": "Counteroffer",
        "offer": 45000,
        "action": "COUNTER"
    })

    evaluator = MockEvaluator()

    orchestrator = NegotiationOrchestrator(
        buyer, seller, evaluator, max_rounds=5
    )

    result = orchestrator.run_negotiation()

    assert result["status"] == "AGREEMENT_REACHED"
    assert result["final_offer"] == 40000


def test_max_rounds():
    buyer = MockAgent({
        "message": "Counteroffer",
        "offer": 30000,
        "action": "COUNTER"
    })

    seller = MockAgent({
        "message": "Counteroffer",
        "offer": 35000,
        "action": "COUNTER"
    })

    evaluator = MockEvaluator()

    orchestrator = NegotiationOrchestrator(
        buyer, seller, evaluator, max_rounds=2
    )

    result = orchestrator.run_negotiation()

    assert result["status"] == "MAX_ROUNDS_REACHED"
    assert result["current_round"] == 2


class ScriptedAgent:
    """Returns one prepared response per turn and records what it saw."""

    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls = []

    def respond(self, history):
        self.calls.append([dict(item) for item in history])
        if not self.responses:
            raise AssertionError("Agent was asked for too many turns")
        return self.responses.pop(0)


class LowerCaseEvaluator:
    def evaluate(self, response):
        return {
            "decision": response["action"].lower(),
            "message": "Evaluated",
        }


class RejectingEvaluator:
    def evaluate(self, response):
        return {
            "decision": "REJECT",
            "message": "Offer is outside the allowed range",
            "offer": response.get("offer"),
        }


def test_turn_order_rounds_and_history():
    buyer = ScriptedAgent(
        {"message": "Buyer offers 30000", "offer": 30000, "action": "COUNTER"},
        {"message": "Buyer accepts 40000", "offer": 40000, "action": "ACCEPT"},
    )
    seller = ScriptedAgent(
        {"message": "Seller offers 40000", "offer": 40000, "action": "COUNTER"},
    )

    orchestrator = NegotiationOrchestrator(
        buyer, seller, MockEvaluator(), max_rounds=3
    )
    result = orchestrator.run_negotiation()

    assert [item["speaker"] for item in result["history"]] == [
        "buyer", "seller", "buyer"
    ]
    assert [item["round"] for item in result["history"]] == [1, 1, 2]
    assert [len(call) for call in buyer.calls] == [0, 2]
    assert [len(call) for call in seller.calls] == [1]
    assert result["status"] == "AGREEMENT_REACHED"
    assert result["current_round"] == 2
    assert result["current_speaker"] is None
    assert result["turns"] == 3
    assert result["final_offer"] == 40000


def test_decision_key_and_dict_offer_are_supported():
    buyer = ScriptedAgent({
        "message": "I can do 40000",
        "offer": {"price": 40000},
        "decision": "counter",
    })
    seller = ScriptedAgent({
        "message": "Deal",
        "offer": {},
        "decision": "accept",
    })

    orchestrator = NegotiationOrchestrator(
        buyer, seller, LowerCaseEvaluator(), max_rounds=2
    )
    result = orchestrator.run_negotiation()

    assert result["status"] == "AGREEMENT_REACHED"
    assert result["final_offer"] == {"price": 40000}
    assert result["history"][0]["action"] == "COUNTER"
    assert result["evaluations"][0]["decision"] == "COUNTER"


def test_step_executes_one_turn_at_a_time():
    buyer = ScriptedAgent(
        {"message": "Buyer offers 30000", "offer": 30000, "action": "COUNTER"},
        {"message": "Buyer accepts 40000", "offer": 40000, "action": "ACCEPT"},
    )
    seller = ScriptedAgent(
        {"message": "Seller offers 40000", "offer": 40000, "action": "COUNTER"},
    )

    orchestrator = NegotiationOrchestrator(
        buyer, seller, MockEvaluator(), max_rounds=5
    )

    state = orchestrator.step()
    assert state["status"] == "IN_PROGRESS"
    assert state["current_speaker"] == "seller"
    assert state["current_round"] == 1
    assert len(state["history"]) == 1

    state = orchestrator.step()
    assert state["status"] == "IN_PROGRESS"
    assert state["current_speaker"] == "buyer"
    assert state["current_round"] == 2
    assert len(state["history"]) == 2

    state = orchestrator.step()
    assert state["status"] == "AGREEMENT_REACHED"
    assert state["current_speaker"] is None

    with pytest.raises(RuntimeError):
        orchestrator.step()


def test_rejection_terminates_immediately():
    buyer = ScriptedAgent({
        "message": "No deal",
        "offer": None,
        "action": "REJECT",
    })
    seller = ScriptedAgent({
        "message": "Unused",
        "offer": 45000,
        "action": "COUNTER",
    })

    orchestrator = NegotiationOrchestrator(
        buyer, seller, MockEvaluator(), max_rounds=5
    )
    result = orchestrator.run_negotiation()

    assert result["status"] == "NEGOTIATION_FAILED"
    assert result["termination_reason"] == "Offer rejected"
    assert result["current_round"] == 1
    assert result["current_speaker"] is None
    assert len(result["history"]) == 1
    assert seller.calls == []


def test_evaluator_can_reject_agent_counter():
    buyer = ScriptedAgent({
        "message": "Buyer offers 30000",
        "offer": 30000,
        "action": "COUNTER",
    })
    seller = ScriptedAgent({
        "message": "Unused",
        "offer": 45000,
        "action": "COUNTER",
    })

    orchestrator = NegotiationOrchestrator(
        buyer, seller, RejectingEvaluator(), max_rounds=5
    )
    result = orchestrator.run_negotiation()

    assert result["status"] == "NEGOTIATION_FAILED"
    assert result["final_offer"] is None
    assert len(result["history"]) == 1
    assert seller.calls == []


def test_seller_can_start_and_accept_without_offer():
    buyer = ScriptedAgent({
        "message": "Buyer accepts",
        "offer": None,
        "action": "ACCEPT",
    })
    seller = ScriptedAgent({
        "message": "Seller asks 45000",
        "offer": 45000,
        "action": "COUNTER",
    })

    orchestrator = NegotiationOrchestrator(
        buyer,
        seller,
        MockEvaluator(),
        max_rounds=1,
        starting_speaker="seller",
    )
    result = orchestrator.run_negotiation()

    assert [item["speaker"] for item in result["history"]] == [
        "seller", "buyer"
    ]
    assert result["status"] == "AGREEMENT_REACHED"
    assert result["final_offer"] == 45000
    assert result["current_round"] == 1


def test_agent_action_is_used_without_evaluator():
    buyer = MockAgent({
        "message": "I accept",
        "offer": 40000,
        "action": "ACCEPT",
    })
    seller = MockAgent({
        "message": "Unused",
        "offer": 45000,
        "action": "COUNTER",
    })

    orchestrator = NegotiationOrchestrator(buyer, seller, max_rounds=5)
    result = orchestrator.run_negotiation()

    assert result["status"] == "AGREEMENT_REACHED"
    assert result["final_offer"] == 40000


def test_invalid_action_and_configuration():
    with pytest.raises(ValueError):
        NegotiationOrchestrator(
            MockAgent({"action": "COUNTER"}),
            MockAgent({"action": "COUNTER"}),
            MockEvaluator(),
            max_rounds=0,
        )

    buyer = ScriptedAgent({
        "message": "Unclear",
        "offer": 30000,
        "action": "MAYBE",
    })
    seller = ScriptedAgent({
        "message": "Unused",
        "offer": 45000,
        "action": "COUNTER",
    })
    

    orchestrator = NegotiationOrchestrator(
        buyer, seller, MockEvaluator(), max_rounds=2
    )

    with pytest.raises(ValueError):
        orchestrator.run_negotiation()
