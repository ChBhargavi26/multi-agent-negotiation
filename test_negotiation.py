from evaluator import NegotiationEvaluator
from concession import ConcessionStrategy, Strategy

# Test 1: Negotiation evaluator
engine = NegotiationEvaluator(
    role="seller",
    min_offer=700,
    max_offer=1000,
    target_offer=850
)

result = engine.evaluate(650)

print("---- Evaluator Test ----")
print("Decision:", result.decision)
print("Counter offer:", result.counter_offer)
print("Status:", result.status)

# Test 2: Concession strategy
strategy = ConcessionStrategy(
    role="seller",
    minimum=500,
    maximum=1000,
    target=900,
    strategy=Strategy.GRADUAL
)

counter = strategy.suggest(400, 1)

print("\n---- Concession Test ----")
print("Suggested counteroffer:", counter)

print("\nBoth modules were tested!")