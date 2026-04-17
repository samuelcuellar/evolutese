/**
 * Smoke test for the architect-node example.
 *
 * What this tests (works today):
 *  - The architect node runs and calls ctx.evolve() without errors
 *  - The final topology contains all the workflow nodes
 *  - The architect node removed itself from the topology
 *
 * Known limitation: the GraphExecutor does not re-schedule newly added nodes
 * within the same execution pass. The evolved workflow nodes (validate →
 * scoreCheck → … → decide) are present in the topology after execution but
 * were not executed. Tracked as a known gap in the self-evolving graph feature.
 */

import { run } from "../graph/architect-node.example";

beforeAll(() => {
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(console, "debug").mockImplementation(() => {});
});
afterAll(() => {
  (console.log as jest.Mock).mockRestore();
  (console.debug as jest.Mock).mockRestore();
});

describe("architect-node example", () => {
  it("completes without throwing", async () => {
    await expect(run()).resolves.not.toThrow();
  });

  it("removes the architect node from the final topology", async () => {
    const result = await run();
    const finalNodes = Object.keys(result.snapshot().topology.nodes);

    expect(finalNodes).not.toContain("architect");
  });

  it("adds all workflow nodes to the evolved topology", async () => {
    const result = await run();
    const finalNodes = Object.keys(result.snapshot().topology.nodes);

    expect(finalNodes).toContain("validate");
    expect(finalNodes).toContain("scoreCheck");
    expect(finalNodes).toContain("decide");
    expect(finalNodes).toContain("approve");
    expect(finalNodes).toContain("reject");
  });

  it("reports completion status", async () => {
    const result = await run();

    expect(result.status).toBe("completed");
  });
});
