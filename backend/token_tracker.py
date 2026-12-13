"""Token tracker for Gemini calls.

Records how many tokens every Gemini call uses, and groups them per run,
per turn (round + speaker), per speaker and per model.

Usage
-----
    from token_tracker import tracker

    run_id = tracker.start_run()                 # once, at the start of a negotiation
    with tracker.turn(round_no=1, speaker="buyer"):
        reply = get_agent_reply(prompt, system_instruction)
    print(tracker.summary(run_id))               # totals and turn-by-turn

llm_service.call_gemini calls tracker.record(response, model) after every
successful Gemini response, so nothing else needs to change.
"""
import contextvars
import threading
import time
import uuid
from collections import OrderedDict
from contextlib import contextmanager

_current_run = contextvars.ContextVar("token_run", default="default")
_current_turn = contextvars.ContextVar("token_turn", default=(None, None))

MAX_RUNS_KEPT = 50  # oldest runs are dropped so memory does not grow forever


def _count(usage, name):
    value = getattr(usage, name, None)
    return int(value) if isinstance(value, (int, float)) else 0


class TokenTracker:
    def __init__(self):
        self._runs = OrderedDict()   # run_id -> list of call entries
        self._lock = threading.Lock()

    # ----- context -----
    def start_run(self, run_id=None):
        """Begin a new run. Calls recorded afterwards belong to it."""
        run_id = run_id or uuid.uuid4().hex[:8]
        _current_run.set(run_id)
        with self._lock:
            self._runs[run_id] = []
            while len(self._runs) > MAX_RUNS_KEPT:
                self._runs.popitem(last=False)
        return run_id

    @contextmanager
    def turn(self, round_no, speaker):
        """Label every Gemini call made inside the block with a round and speaker."""
        token = _current_turn.set((round_no, speaker))
        try:
            yield
        finally:
            _current_turn.reset(token)

    # ----- recording -----
    def record(self, response, model=None):
        """Store the usage of one Gemini response. Never raises."""
        try:
            usage = getattr(response, "usage_metadata", None)
            prompt = _count(usage, "prompt_token_count")
            output = _count(usage, "candidates_token_count")
            thinking = _count(usage, "thoughts_token_count")
            total = _count(usage, "total_token_count") or (prompt + output + thinking)
            round_no, speaker = _current_turn.get()
            entry = {
                "round": round_no,
                "speaker": speaker,
                "model": model,
                "prompt_tokens": prompt,
                "output_tokens": output,
                "thinking_tokens": thinking,
                "total_tokens": total,
                "usage_missing": usage is None,
                "time": time.time(),
            }
            run_id = _current_run.get()
            with self._lock:
                self._runs.setdefault(run_id, []).append(entry)
            return entry
        except Exception:
            return None  # tracking must never break a negotiation

    # ----- reporting -----
    @staticmethod
    def _sum(entries):
        return {
            "calls": len(entries),
            "prompt_tokens": sum(e["prompt_tokens"] for e in entries),
            "output_tokens": sum(e["output_tokens"] for e in entries),
            "thinking_tokens": sum(e["thinking_tokens"] for e in entries),
            "total_tokens": sum(e["total_tokens"] for e in entries),
        }

    def summary(self, run_id=None):
        run_id = run_id or _current_run.get()
        with self._lock:
            entries = list(self._runs.get(run_id, []))
        by_turn, by_speaker, by_model = OrderedDict(), {}, {}
        for e in entries:
            by_turn.setdefault((e["round"], e["speaker"]), []).append(e)
            by_speaker.setdefault(e["speaker"], []).append(e)
            by_model.setdefault(e["model"], []).append(e)
        return {
            "run_id": run_id,
            "total": self._sum(entries),
            "by_turn": [
                {"round": r, "speaker": s, **self._sum(es)} for (r, s), es in by_turn.items()
            ],
            "by_speaker": {str(k): self._sum(v) for k, v in by_speaker.items()},
            "by_model": {str(k): self._sum(v) for k, v in by_model.items()},
        }

    def report(self, run_id=None):
        """Readable text version of summary(), handy for the terminal."""
        s = self.summary(run_id)
        t = s["total"]
        lines = [
            f"Token usage for run {s['run_id']}",
            f"{'Round':<7}{'Speaker':<10}{'Calls':<7}{'Prompt':<9}{'Output':<9}{'Think':<8}{'Total':<8}",
        ]
        for row in s["by_turn"]:
            lines.append(
                f"{str(row['round']):<7}{str(row['speaker']):<10}{row['calls']:<7}"
                f"{row['prompt_tokens']:<9}{row['output_tokens']:<9}"
                f"{row['thinking_tokens']:<8}{row['total_tokens']:<8}"
            )
        lines.append(
            f"{'TOTAL':<17}{t['calls']:<7}{t['prompt_tokens']:<9}{t['output_tokens']:<9}"
            f"{t['thinking_tokens']:<8}{t['total_tokens']:<8}"
        )
        return "\n".join(lines)

    def reset(self):
        with self._lock:
            self._runs.clear()


tracker = TokenTracker()
