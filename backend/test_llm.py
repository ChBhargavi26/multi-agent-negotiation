"""Run `python test_llm.py` for offline checks, or `python test_llm.py live` to call the real Gemini API."""
import sys

import config
import llm_service as llm


def expect_error(func, *args):
    """Return True if func(*args) raises LLMError."""
    try:
        func(*args)
    except llm.LLMError:
        return True
    return False


def offline_tests():
    # --- parse_json: fences, extra words, no JSON ---
    assert llm.parse_json('```json\n{"a": 1}\n```') == {"a": 1}
    assert llm.parse_json('Sure! {"a": 1} Hope that helps.') == {"a": 1}
    assert expect_error(llm.parse_json, "no json here")
    assert expect_error(llm.parse_json, "[1, 2, 3]")

    # --- validate_reply: good replies ---
    ok = llm.validate_reply({"decision": "COUNTER", "offer": {"price": 45000}, "message": "How about 45k?"})
    assert ok["decision"] == "counter" and ok["offer"]["price"] == 45000
    assert llm.validate_reply({"decision": "accept", "offer": {}, "message": "Deal."})["decision"] == "accept"

    # --- validate_reply: Gemini's other wording is accepted ---
    assert llm.validate_reply({"decision": "counteroffer", "offer": {"price": 1}, "message": "x"})["decision"] == "counter"
    assert llm.validate_reply({"decision": "Accepted", "offer": {}, "message": "x"})["decision"] == "accept"
    assert llm.validate_reply({"decision": "declined", "offer": {}, "message": "x"})["decision"] == "reject"

    # --- validate_reply: a plain number becomes {"price": number} ---
    assert llm.validate_reply({"decision": "counter", "offer": 45000, "message": "x"})["offer"] == {"price": 45000}

    # --- validate_reply: bad replies are rejected ---
    for bad in [{"decision": "maybe", "offer": {}, "message": "x"},
                {"decision": "counter", "offer": {}, "message": "x"},
                {"decision": "counter", "offer": 0, "message": "x"},
                {"decision": "counter", "offer": -5, "message": "x"},
                {"decision": "accept", "offer": {"p": 1}, "message": ""},
                {"decision": "accept", "offer": "bad", "message": "x"}]:
        assert expect_error(llm.validate_reply, bad), f"should have been rejected: {bad}"

    # --- get_agent_reply: invalid first answer, valid second answer (no Gemini call) ---
    original = llm.call_gemini
    try:
        answers = iter(["not json", '{"decision":"accept","offer":{"price":44000},"message":"Deal."}'])
        calls = []

        def fake_call(prompt, system_instruction=None, json_mode=True):
            calls.append(prompt)
            return next(answers)

        llm.call_gemini = fake_call
        reply = llm.get_agent_reply("test prompt")
        assert reply["decision"] == "accept" and reply["offer"]["price"] == 44000
        assert len(calls) == 2 and "previous answer was invalid" in calls[1]

        # --- always invalid: gives up after MAX_RETRIES, and the safe version never raises ---
        llm.call_gemini = lambda *a, **k: "still not json"
        assert expect_error(llm.get_agent_reply, "test prompt")
        safe = llm.get_agent_reply_safe("test prompt")
        assert "error" in safe and safe["message"] == ""
    finally:
        llm.call_gemini = original

    print("Offline tests passed.")


def live_test():
    reply = llm.get_agent_reply(
        'You are a buyer negotiating laptop prices. The seller offers $58000. Your target is $40000, limit $50000. '
        'Reply as JSON with keys decision (exactly one of: accept, counter, reject), '
        'offer (an object like {"price": 45000}), message, reasoning.',
        system_instruction="You are a negotiation agent. Reply with JSON only.")
    print(reply)
    from token_tracker import tracker
    print(tracker.report())


if __name__ == "__main__":
    live_test() if "live" in sys.argv else offline_tests()