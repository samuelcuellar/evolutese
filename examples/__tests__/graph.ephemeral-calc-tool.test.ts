/**
 * Smoke test for the ephemeral-calc-tool example.
 *
 * What this tests (works today):
 *  - The analyzer runs and injects the priceCalc node via JITInjector
 *  - The reporter runs after the priceCalc injection
 *  - Execution completes without errors
 *
 * Known limitation: the JIT-injected priceCalc node is added to the topology
 * after the current batch is already scheduled, so it is not executed in the
 * same pass. finalPrice remains 0 and priceCalc is not purged. Tracked as a
 * known gap in the JIT injection + same-pass scheduling feature.
 */

import { run } from "../graph/ephemeral-calc-tool.example";

beforeAll(() => {
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "debug").mockImplementation(() => {});
});
afterAll(() => {
  (console.log as jest.Mock).mockRestore();
  (console.debug as jest.Mock).mockRestore();
});

describe("ephemeral-calc-tool example", () => {
  it("completes without throwing", async () => {
    await expect(run()).resolves.not.toThrow();
  });

  it("runs analyzer and reporter nodes", async () => {
    const result = await run();

    expect(result.completedNodes).toContain("analyzer");
    expect(result.completedNodes).toContain("reporter");
  });

  it("completes with status completed", async () => {
    const result = await run();

    expect(result.status).toBe("completed");
  });

  it("injects priceCalc into the topology during execution", async () => {
    const result = await run();
    // priceCalc is injected into the topology by JITInjector during the analyzer step.
    // It is present in the final snapshot even though it was not executed yet.
    const finalNodes = Object.keys(result.snapshot().topology.nodes);

    expect(finalNodes).toContain("priceCalc");
  });
});
