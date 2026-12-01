import assert from "node:assert/strict";
import { test } from "node:test";
import { costUsd } from "../src/lib/pricing";

const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-12, `${a} vs ${b}`);

test("Sonnet and Opus are flat per million tokens", () => {
  near(costUsd("claude-sonnet-5-5", 1_000_000, 1_000_000), 2 + 10);
  near(costUsd("claude-opus-5-5", 1_000_000, 1_000_000), 4 + 20);
});

test("Haiku 5.5 is $0.10 in and $0.50 out up to 100,000 prompt tokens", () => {
  near(costUsd("claude-haiku-5-5", 50_000, 2_000), (50_000 * 0.1 + 2_000 * 0.5) / 1e6);
  near(costUsd("claude-haiku-5-5", 100_000, 1_000), (100_000 * 0.1 + 1_000 * 0.5) / 1e6);
});

test("Haiku 5.5 is $0.50 in and $2.50 out when the prompt is over 100,000 tokens, on all of the request", () => {
  near(costUsd("claude-haiku-5-5", 100_001, 1_000), (100_001 * 0.5 + 1_000 * 2.5) / 1e6);
});

test("a model with no price gives no cost, so a cost cap cannot be enforced for it", () => {
  assert.equal(costUsd("claude-unknown-9", 1000, 1000), null);
});
