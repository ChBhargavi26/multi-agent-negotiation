"""Offline tests for Member 3: Buyer and Seller AI agents and prompt engineering."""

import os
import sys
import unittest
from unittest.mock import patch

# Ensure backend/ is importable whether tests are run from repo root or backend/.
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

import agents  # noqa: E402
from agents import BuyerAgent, SellerAgent, buyer_agent, seller_agent  # noqa: E402
from orchestrator import NegotiationOrchestrator  # noqa: E402
from prompts import (  # noqa: E402
    PERSONALITY_PROFILES,
    analyze_history,
    build_buyer_prompt,
    build_seller_prompt,
    build_system_instruction,
    normalize_personality,
)


class MockEvaluator:
    """Simple evaluator mirroring Orchestrator's expected evaluator interface."""

    def evaluate(self, response):
        return {
            "decision": response["action"],
            "message": "Evaluated agent response",
            "offer": response.get("offer"),
        }


class TestPrompts(unittest.TestCase):
    def setUp(self):
        self.scenario = {
            "title": "Laptop Procurement",
            "description": "Negotiate bulk business laptop pricing",
            "context": "A startup is buying a developer workstation from an enterprise vendor.",
            "issues": ["Unit price", "Warranty"],
            "objectives": ["Secure favorable price"],
            "constraints": "Budget is strictly capped.",
        }

    def test_buyer_prompt_contains_all_required_sections(self):
        history = [
            {
                "round": 1,
                "speaker": "buyer",
                "message": "Opening at 42000",
                "offer": 42000,
                "action": "COUNTER",
            },
            {
                "round": 1,
                "speaker": "seller",
                "message": "Asking 58000",
                "offer": 58000,
                "action": "COUNTER",
            },
        ]
        prompt = build_buyer_prompt(
            scenario=self.scenario,
            target_price=45000,
            max_budget=52000,
            history=history,
            personality="collaborative",
            communication_style="Friendly and cooperative",
            goals=["Keep price under 52000", "Maintain vendor goodwill"],
            private_info="Q4 hardware budget expires next week.",
        )

        self.assertIn("Laptop Procurement", prompt)
        self.assertIn("Role: Buyer", prompt)
        self.assertIn("Collaborative", prompt)
        self.assertIn("Friendly and cooperative", prompt)
        self.assertIn("Keep price under 52000", prompt)
        self.assertIn("45,000", prompt)
        self.assertIn("52,000", prompt)
        self.assertIn("Q4 hardware budget expires next week.", prompt)
        self.assertIn("Round 1 | Seller [COUNTER, Offer: ₹58,000]", prompt)
        self.assertIn("Opponent's latest offer is ₹58,000", prompt)
        self.assertIn('"decision"', prompt)
        self.assertIn('"offer"', prompt)

    def test_seller_prompt_contains_all_required_sections(self):
        history = [
            {
                "round": 1,
                "speaker": "buyer",
                "message": "Can you do 44000?",
                "offer": 44000,
                "action": "COUNTER",
            }
        ]
        prompt = build_seller_prompt(
            scenario="Used car sale for ₹60,000 list price.",
            asking_price=60000,
            min_price=50000,
            history=history,
            personality="aggressive",
            communication_style="Direct and assertive",
        )

        self.assertIn("Used car sale", prompt)
        self.assertIn("Role: Seller", prompt)
        self.assertIn("Aggressive", prompt)
        self.assertIn("Direct and assertive", prompt)
        self.assertIn("60,000", prompt)
        self.assertIn("50,000", prompt)
        self.assertIn("Opponent's latest offer is ₹44,000", prompt)
        self.assertIn("Minimum Acceptable Price", prompt)

    def test_all_four_personalities_influence_prompts_and_system_instructions(self):
        self.assertEqual(
            set(PERSONALITY_PROFILES.keys()),
            {"balanced", "aggressive", "collaborative", "risk-averse"},
        )
        prompts_by_personality = {}
        for personality in ("balanced", "aggressive", "collaborative", "risk-averse"):
            sys_instr = build_system_instruction("buyer", personality=personality)
            prompt = build_buyer_prompt(
                scenario="Software license renewal",
                target_price=40000,
                max_budget=50000,
                personality=personality,
            )
            self.assertIn(PERSONALITY_PROFILES[personality]["label"], sys_instr)
            self.assertIn(PERSONALITY_PROFILES[personality]["strategy"], prompt)
            prompts_by_personality[personality] = prompt

        self.assertEqual(len(set(prompts_by_personality.values())), 4)
        self.assertEqual(normalize_personality("Risk_Averse"), "risk-averse")
        self.assertEqual(normalize_personality(None), "balanced")
        with self.assertRaises(ValueError):
            normalize_personality("reckless")

    def test_analyze_history_tracks_concessions(self):
        history = [
            {"round": 1, "speaker": "buyer", "offer": 40000, "action": "COUNTER", "message": "m1"},
            {"round": 1, "speaker": "seller", "offer": 60000, "action": "COUNTER", "message": "m2"},
            {"round": 2, "speaker": "buyer", "offer": 44000, "action": "COUNTER", "message": "m3"},
            {"round": 2, "speaker": "seller", "offer": 55000, "action": "COUNTER", "message": "m4"},
        ]
        analysis = analyze_history(history, role="buyer")
        self.assertEqual(analysis["round_number"], 3)
        self.assertEqual(analysis["own_offers"], [40000.0, 44000.0])
        self.assertEqual(analysis["last_own_offer"], 44000.0)
        self.assertEqual(analysis["last_opponent_offer"], 55000.0)
        self.assertEqual(analysis["opponent_delta"], -5000.0)
        self.assertIn("decreased their offer by ₹5,000", analysis["summary"])


class TestBuyerAndSellerAgents(unittest.TestCase):
    def test_buyer_parses_valid_llm_response(self):
        captured = {}

        def fake_llm(prompt, system_instruction=None):
            captured["prompt"] = prompt
            captured["system"] = system_instruction
            return {
                "decision": "counter",
                "offer": {"price": 46000},
                "message": "I can raise my offer to ₹46,000.",
                "reasoning": "Moving halfway toward seller while staying below target.",
            }

        buyer = BuyerAgent(
            scenario="Office desk purchase",
            target_price=45000,
            max_budget=52000,
            personality="balanced",
            llm_fn=fake_llm,
        )
        history = [
            {"round": 1, "speaker": "buyer", "offer": 42000, "action": "COUNTER", "message": "42k"},
            {"round": 1, "speaker": "seller", "offer": 55000, "action": "COUNTER", "message": "55k"},
        ]
        result = buyer.respond(history)

        self.assertEqual(
            result,
            {
                "action": "COUNTER",
                "offer": 46000,
                "message": "I can raise my offer to ₹46,000.",
                "reason": "Moving halfway toward seller while staying below target.",
            },
        )
        self.assertIn("Office desk purchase", captured["prompt"])
        self.assertIn("BUYER", captured["system"])

    def test_seller_parses_valid_llm_accept(self):
        def fake_llm(prompt, system_instruction=None):
            return {
                "decision": "accept",
                "offer": {},
                "message": "₹52,000 works for us. Deal!",
                "reasoning": "Offer is above minimum acceptable price.",
            }

        seller = SellerAgent(
            scenario="Office desk sale",
            asking_price=58000,
            min_price=50000,
            personality="collaborative",
            llm_fn=fake_llm,
        )
        history = [
            {"round": 1, "speaker": "buyer", "offer": 52000, "action": "COUNTER", "message": "52k"},
        ]
        result = seller.respond(history)

        self.assertEqual(result["action"], "ACCEPT")
        self.assertEqual(result["offer"], 52000)
        self.assertEqual(result["message"], "₹52,000 works for us. Deal!")
        self.assertEqual(result["reason"], "Offer is above minimum acceptable price.")

    def test_buyer_does_not_clamp_over_budget_offer_and_uses_safe_fallback(self):
        # LLM proposes 60000, exceeding max_budget=50000. Must NOT blindly clamp to 50000.
        def fake_llm(prompt, system_instruction=None):
            return {
                "decision": "counter",
                "offer": {"price": 60000},
                "message": "Okay, I will pay ₹60,000.",
                "reasoning": "Trying to close fast.",
            }

        buyer = BuyerAgent(
            scenario="Server rack purchase",
            target_price=42000,
            max_budget=50000,
            personality="aggressive",
            llm_fn=fake_llm,
        )
        history = [
            {"round": 1, "speaker": "buyer", "offer": 42000, "action": "COUNTER", "message": "42k"},
            {"round": 1, "speaker": "seller", "offer": 58000, "action": "COUNTER", "message": "58k"},
        ]
        result = buyer.respond(history)

        self.assertEqual(result["action"], "COUNTER")
        self.assertGreater(result["offer"], 42000)
        self.assertLess(result["offer"], 50000)  # Not blindly clamped to max_budget!
        self.assertIn("Fallback", result["reason"])

    def test_seller_does_not_accept_or_counter_below_min_price(self):
        # LLM tries to accept 40000 when min_price is 50000 -> rejected into safe fallback.
        def fake_llm_accept(prompt, system_instruction=None):
            return {
                "decision": "accept",
                "offer": {"price": 40000},
                "message": "Sure, 40000 is fine.",
                "reasoning": "Caving in.",
            }

        seller = SellerAgent(
            scenario="Consulting contract",
            asking_price=65000,
            min_price=50000,
            personality="risk-averse",
            llm_fn=fake_llm_accept,
        )
        history = [
            {"round": 1, "speaker": "buyer", "offer": 40000, "action": "COUNTER", "message": "40k"},
        ]
        result = seller.respond(history)

        self.assertEqual(result["action"], "COUNTER")
        self.assertGreaterEqual(result["offer"], 50000)
        self.assertLessEqual(result["offer"], 65000)
        self.assertIn("Fallback", result["reason"])

    def test_offer_repetition_triggers_progressive_fallback(self):
        # Buyer previously offered 44000; LLM repeats 44000 despite room up to 50000.
        def fake_llm_repeat(prompt, system_instruction=None):
            return {
                "decision": "counter",
                "offer": {"price": 44000},
                "message": "Still 44,000.",
                "reasoning": "Holding 44000.",
            }

        buyer = BuyerAgent(
            scenario="Equipment buy",
            target_price=42000,
            max_budget=50000,
            personality="balanced",
            llm_fn=fake_llm_repeat,
        )
        history = [
            {"round": 1, "speaker": "buyer", "offer": 44000, "action": "COUNTER", "message": "44k"},
            {"round": 1, "speaker": "seller", "offer": 54000, "action": "COUNTER", "message": "54k"},
        ]
        result = buyer.respond(history)

        self.assertEqual(result["action"], "COUNTER")
        self.assertGreater(result["offer"], 44000)
        self.assertLessEqual(result["offer"], 50000)
        self.assertIn("Fallback", result["reason"])

    def test_invalid_and_error_llm_responses_handled_safely(self):
        bad_replies = [
            {"decision": "counter", "offer": {}, "message": "", "reasoning": "", "error": "Timeout"},
            {"decision": "unknown", "offer": {"price": 45000}, "message": "Hello"},
            {"decision": "counter", "offer": {"price": "not-a-number"}, "message": "Offer"},
            "not even a dict",
        ]
        for bad_reply in bad_replies:
            seller = SellerAgent(
                scenario="Hardware deal",
                asking_price=60000,
                min_price=48000,
                llm_fn=lambda *a, **k: bad_reply,
            )
            result = seller.respond([])
            self.assertEqual(result["action"], "COUNTER")
            self.assertEqual(result["offer"], 60000)
            self.assertTrue(result["message"])
            self.assertIn("Fallback", result["reason"])

    def test_default_wiring_uses_existing_get_agent_reply_safe(self):
        with patch.object(
            agents,
            "get_agent_reply_safe",
            return_value={
                "decision": "counter",
                "offer": {"price": 43000},
                "message": "I offer ₹43,000.",
                "reasoning": "Opening near target.",
            },
        ) as mock_llm:
            buyer = BuyerAgent(
                scenario="Laptop purchase",
                target_price=43000,
                max_budget=50000,
            )
            result = buyer.respond([])

        mock_llm.assert_called_once()
        self.assertEqual(result["action"], "COUNTER")
        self.assertEqual(result["offer"], 43000)

    def test_functional_wrappers_buyer_and_seller_agent(self):
        mock_llm = lambda *a, **k: {
            "decision": "counter",
            "offer": {"price": 44000},
            "message": "Opening at ₹44,000.",
            "reasoning": "Target anchor.",
        }
        factory_buyer = buyer_agent(
            scenario="Monitor purchase",
            target_price=44000,
            max_budget=50000,
            llm_fn=mock_llm,
        )
        self.assertIsInstance(factory_buyer, BuyerAgent)

        turn_result = buyer_agent(
            [],
            scenario="Monitor purchase",
            target_price=44000,
            max_budget=50000,
            llm_fn=mock_llm,
        )
        self.assertEqual(turn_result["action"], "COUNTER")
        self.assertEqual(turn_result["offer"], 44000)

        seller_turn = seller_agent(
            [],
            scenario="Monitor sale",
            asking_price=58000,
            min_price=48000,
            llm_fn=lambda *a, **k: {
                "decision": "counter",
                "offer": {"price": 58000},
                "message": "Asking ₹58,000.",
                "reasoning": "Opening ask.",
            },
        )
        self.assertEqual(seller_turn["action"], "COUNTER")
        self.assertEqual(seller_turn["offer"], 58000)

    def test_constructor_validation(self):
        with self.assertRaises(ValueError):
            BuyerAgent(scenario="x", target_price=60000, max_budget=50000)
        with self.assertRaises(ValueError):
            SellerAgent(scenario="x", asking_price=40000, min_price=50000)

    def test_all_four_personalities_on_agents_and_irrational_move_guards(self):
        failing_llm = lambda *a, **k: {"error": "unavailable"}
        history = [
            {"round": 1, "speaker": "buyer", "offer": 42000, "action": "COUNTER", "message": "42k"},
            {"round": 1, "speaker": "seller", "offer": 58000, "action": "COUNTER", "message": "58k"},
        ]

        buyer_offers = {}
        seller_offers = {}
        for personality in ("aggressive", "balanced", "risk-averse", "collaborative"):
            b = BuyerAgent(
                scenario="Deal",
                target_price=42000,
                max_budget=52000,
                personality=personality,
                llm_fn=failing_llm,
            )
            s = SellerAgent(
                scenario="Deal",
                asking_price=58000,
                min_price=48000,
                personality=personality,
                llm_fn=failing_llm,
            )
            b_res = b.respond(history)
            s_res = s.respond(history)
            self.assertEqual(b_res["action"], "COUNTER")
            self.assertEqual(s_res["action"], "COUNTER")
            buyer_offers[personality] = b_res["offer"]
            seller_offers[personality] = s_res["offer"]

        # Aggressive concedes less than collaborative for both buyer and seller.
        self.assertLess(buyer_offers["aggressive"], buyer_offers["collaborative"])
        self.assertGreater(seller_offers["aggressive"], seller_offers["collaborative"])

        # Opening turn REJECT or ACCEPT is invalid -> safe fallback opening COUNTER.
        for bad_decision in ("accept", "reject"):
            b = BuyerAgent(
                scenario="Deal",
                target_price=42000,
                max_budget=52000,
                llm_fn=lambda *a, **k: {
                    "decision": bad_decision,
                    "offer": {"price": 42000},
                    "message": "Invalid opening.",
                    "reasoning": "Bad move",
                },
            )
            res = b.respond([])
            self.assertEqual(res["action"], "COUNTER")
            self.assertEqual(res["offer"], 42000)


class TestOrchestratorIntegration(unittest.TestCase):
    def test_multi_round_orchestrator_agreement(self):
        buyer_replies = iter(
            [
                {
                    "decision": "counter",
                    "offer": {"price": 44000},
                    "message": "I can start at ₹44,000.",
                    "reasoning": "Opening near target.",
                },
                {
                    "decision": "counter",
                    "offer": {"price": 49000},
                    "message": "I can raise my offer to ₹49,000.",
                    "reasoning": "Moving closer to seller within 52000 budget.",
                },
                {
                    "decision": "accept",
                    "offer": {"price": 51000},
                    "message": "₹51,000 works for my budget. Deal!",
                    "reasoning": "Within max budget.",
                },
            ]
        )
        seller_replies = iter(
            [
                {
                    "decision": "counter",
                    "offer": {"price": 56000},
                    "message": "My asking price is ₹56,000.",
                    "reasoning": "Opening at asking price.",
                },
                {
                    "decision": "counter",
                    "offer": {"price": 51000},
                    "message": "I can come down to ₹51,000.",
                    "reasoning": "Meeting buyer halfway above 48000 floor.",
                },
            ]
        )

        buyer = BuyerAgent(
            scenario="Enterprise software license",
            target_price=44000,
            max_budget=52000,
            personality="balanced",
            llm_fn=lambda *a, **k: next(buyer_replies),
        )
        seller = SellerAgent(
            scenario="Enterprise software license",
            asking_price=56000,
            min_price=48000,
            personality="collaborative",
            llm_fn=lambda *a, **k: next(seller_replies),
        )

        orchestrator = NegotiationOrchestrator(
            buyer=buyer,
            seller=seller,
            evaluator=MockEvaluator(),
            max_rounds=5,
        )
        result = orchestrator.run_negotiation()

        self.assertEqual(result["status"], "AGREEMENT_REACHED")
        self.assertEqual(result["final_offer"], 51000)
        self.assertEqual(result["current_round"], 3)
        self.assertEqual(len(result["history"]), 5)

    def test_orchestrator_with_fallback_only_reaches_agreement(self):
        # Even if Gemini fails on every turn, fallback agents converge validly inside Orchestrator.
        failing_llm = lambda *a, **k: {
            "decision": "counter",
            "offer": {},
            "message": "",
            "reasoning": "",
            "error": "Simulated API outage",
        }
        buyer = BuyerAgent(
            scenario="Vendor deal",
            target_price=45000,
            max_budget=55000,
            personality="collaborative",
            llm_fn=failing_llm,
        )
        seller = SellerAgent(
            scenario="Vendor deal",
            asking_price=58000,
            min_price=48000,
            personality="risk-averse",
            llm_fn=failing_llm,
        )
        orchestrator = NegotiationOrchestrator(
            buyer=buyer,
            seller=seller,
            evaluator=MockEvaluator(),
            max_rounds=8,
        )
        result = orchestrator.run_negotiation()

        self.assertEqual(result["status"], "AGREEMENT_REACHED")
        self.assertGreaterEqual(result["final_offer"], 48000)
        self.assertLessEqual(result["final_offer"], 55000)


if __name__ == "__main__":
    unittest.main()
