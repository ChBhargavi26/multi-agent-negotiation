"""Offline tests for token_tracker (no Gemini key needed)."""
from types import SimpleNamespace

from token_tracker import TokenTracker


def fake_response(prompt, output, thinking=0, total=None):
    usage = SimpleNamespace(
        prompt_token_count=prompt,
        candidates_token_count=output,
        thoughts_token_count=thinking,
        total_token_count=total if total is not None else prompt + output + thinking,
    )
    return SimpleNamespace(usage_metadata=usage)


def test_totals_and_turn_by_turn():
    t = TokenTracker()
    run = t.start_run("r1")
    with t.turn(1, "buyer"):
        t.record(fake_response(100, 40), "m")
    with t.turn(1, "seller"):
        t.record(fake_response(150, 50), "m")
    with t.turn(2, "buyer"):
        t.record(fake_response(200, 60), "m")

    s = t.summary(run)
    assert s["total"]["calls"] == 3
    assert s["total"]["prompt_tokens"] == 450
    assert s["total"]["output_tokens"] == 150
    assert s["total"]["total_tokens"] == 600
    assert [(r["round"], r["speaker"]) for r in s["by_turn"]] == [
        (1, "buyer"), (1, "seller"), (2, "buyer")]
    assert s["by_speaker"]["buyer"]["total_tokens"] == 400
    assert s["by_speaker"]["seller"]["total_tokens"] == 200


def test_retry_in_same_turn_is_counted_as_extra_call():
    t = TokenTracker()
    run = t.start_run("r2")
    with t.turn(1, "buyer"):
        t.record(fake_response(100, 10), "m")   # invalid reply
        t.record(fake_response(120, 30), "m")   # re-ask
    row = t.summary(run)["by_turn"][0]
    assert row["calls"] == 2
    assert row["total_tokens"] == 260


def test_thinking_tokens_included():
    t = TokenTracker()
    run = t.start_run("r3")
    t.record(fake_response(10, 5, thinking=20), "m")
    s = t.summary(run)["total"]
    assert s["thinking_tokens"] == 20
    assert s["total_tokens"] == 35


def test_missing_usage_does_not_crash():
    t = TokenTracker()
    run = t.start_run("r4")
    entry = t.record(SimpleNamespace(), "m")
    assert entry["usage_missing"] is True
    assert t.summary(run)["total"]["total_tokens"] == 0


def test_runs_are_separate_and_report_prints():
    t = TokenTracker()
    a = t.start_run("a")
    t.record(fake_response(10, 5), "m")
    b = t.start_run("b")
    t.record(fake_response(20, 5), "m")
    assert t.summary(a)["total"]["total_tokens"] == 15
    assert t.summary(b)["total"]["total_tokens"] == 25
    assert "TOTAL" in t.report(b)
