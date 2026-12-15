"""Unit tests for backend/concession.py: concessions, deadlock detection, and resolution."""

import os
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import pytest

from concession import (
    ConcessionStrategy,
    DeadlockDetector,
    extract_price,
    normalize_personality,
    propose_deadlock_resolution,
)


def test_extract_price_and_personality_normalization():
    assert extract_price(45000) == 45000.0
    assert extract_price("₹52,500") == 52500.0
    assert extract_price({"price": 48000}) == 48000.0
    assert extract_price({"amount": "$1,250.50"}) == 1250.5
    assert extract_price(0) is None
    assert extract_price(-100) is None
    assert extract_price(True) is None
    assert extract_price("invalid") is None

    assert normalize_personality("Risk_Averse") == "risk-averse"
    assert normalize_personality(None) == "balanced"
    with pytest.raises(ValueError):
        normalize_personality("reckless")


def test_concession_respects_buyer_max_budget_and_seller_min_price():
    buyer_move = ConcessionStrategy.suggest_buyer_move(
        target_price=40000,
        max_budget=45000,
        last_own_offer=44500,
        last_opponent_offer=55000,
        personality="balanced",
        deadlock_active=True,
    )
    assert buyer_move["action"] == "COUNTER"
    assert buyer_move["offer"] <= 45000

    buyer_at_limit = ConcessionStrategy.suggest_buyer_move(
        target_price=40000,
        max_budget=45000,
        last_own_offer=45000,
        last_opponent_offer=50000,
        personality="collaborative",
    )
    assert buyer_at_limit["action"] == "REJECT"

    seller_move = ConcessionStrategy.suggest_seller_move(
        asking_price=60000,
        min_price=48000,
        last_own_offer=48500,
        last_opponent_offer=40000,
        personality="balanced",
        deadlock_active=True,
    )
    assert seller_move["action"] == "COUNTER"
    assert seller_move["offer"] >= 48000

    seller_at_limit = ConcessionStrategy.suggest_seller_move(
        asking_price=60000,
        min_price=48000,
        last_own_offer=48000,
        last_opponent_offer=42000,
        personality="risk-averse",
    )
    assert seller_at_limit["action"] == "REJECT"


def test_all_four_personalities_concession_rates_and_deadlock_boost():
    buyer_normal = {}
    buyer_boosted = {}
    seller_normal = {}
    seller_boosted = {}

    for p in ("aggressive", "risk-averse", "collaborative", "balanced"):
        b1 = ConcessionStrategy.suggest_buyer_move(
            target_price=40000,
            max_budget=52000,
            last_own_offer=40000,
            last_opponent_offer=58000,
            personality=p,
            deadlock_active=False,
        )
        b2 = ConcessionStrategy.suggest_buyer_move(
            target_price=40000,
            max_budget=52000,
            last_own_offer=40000,
            last_opponent_offer=58000,
            personality=p,
            deadlock_active=True,
        )
        s1 = ConcessionStrategy.suggest_seller_move(
            asking_price=60000,
            min_price=48000,
            last_own_offer=60000,
            last_opponent_offer=40000,
            personality=p,
            deadlock_active=False,
        )
        s2 = ConcessionStrategy.suggest_seller_move(
            asking_price=60000,
            min_price=48000,
            last_own_offer=60000,
            last_opponent_offer=40000,
            personality=p,
            deadlock_active=True,
        )
        buyer_normal[p] = b1["offer"]
        buyer_boosted[p] = b2["offer"]
        seller_normal[p] = s1["offer"]
        seller_boosted[p] = s2["offer"]
        assert b2["offer"] >= b1["offer"]
        assert s2["offer"] <= s1["offer"]

    assert buyer_normal["aggressive"] <= buyer_normal["risk-averse"] <= buyer_normal["collaborative"] <= buyer_normal["balanced"]
    assert seller_normal["aggressive"] >= seller_normal["risk-averse"] >= seller_normal["collaborative"] >= seller_normal["balanced"]


def test_detector_distinguishes_convergence_from_stagnation_and_oscillation():
    detector = DeadlockDetector(repeat_threshold=2, stagnation_threshold=2)

    converging_history = [
        {"round": 1, "speaker": "buyer", "offer": 40000},
        {"round": 1, "speaker": "seller", "offer": 60000},
        {"round": 2, "speaker": "buyer", "offer": 44000},
        {"round": 2, "speaker": "seller", "offer": 56000},
        {"round": 3, "speaker": "buyer", "offer": 48000},
        {"round": 3, "speaker": "seller", "offer": 52000},
    ]
    converging_report = detector.inspect(converging_history)
    assert converging_report.detected is False
    assert converging_report.stagnant_rounds == 0

    oscillating_history = [
        {"round": 1, "speaker": "buyer", "offer": 42000},
        {"round": 1, "speaker": "seller", "offer": 58000},
        {"round": 2, "speaker": "buyer", "offer": 45000},
        {"round": 2, "speaker": "seller", "offer": 55000},
        {"round": 3, "speaker": "buyer", "offer": 42000},
    ]
    osc_report = detector.inspect(oscillating_history)
    assert osc_report.detected is True
    assert osc_report.kind == "oscillation"
    assert "buyer" in osc_report.oscillating_speakers


def test_propose_deadlock_resolution_close_offers_and_unresolvable():
    close = propose_deadlock_resolution(
        buyer_offer=49000,
        seller_offer=51000,
        buyer_target=44000,
        buyer_max_budget=52000,
        seller_asking=58000,
        seller_min_price=48000,
        buyer_personality="balanced",
        seller_personality="collaborative",
    )
    assert close.resolvable is True
    assert close.close_gap is True
    assert close.compromise_offer == 50000

    impossible = propose_deadlock_resolution(
        buyer_offer=40000,
        seller_offer=55000,
        buyer_target=35000,
        buyer_max_budget=42000,
        seller_asking=60000,
        seller_min_price=50000,
    )
    assert impossible.resolvable is False
    assert "No agreement is possible" in impossible.reason
