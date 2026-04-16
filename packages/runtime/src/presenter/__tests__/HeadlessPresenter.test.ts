import { HeadlessPresenter } from "../HeadlessPresenter";

describe("HeadlessPresenter", () => {
  let presenter: HeadlessPresenter;

  beforeEach(() => {
    presenter = new HeadlessPresenter();
  });

  it("should return ready status for execution results", async () => {
    const result = await presenter.presentExecutionResult(
      "exec_123",
      { type: "test.agent", params: { foo: "bar" } },
      { result: { data: "success" }, message: "Operation completed" },
      null
    );

    expect(result.status).toBe("ready");
    expect(result.view.intent).toBe("test.agent");
    expect(result.view.values).toEqual({ data: "success" });
    expect(result.view.message).toBe("Operation completed");
    // Ensure headless behavior (empty descriptors)
    expect(result.view.viewDescriptor.fields).toHaveLength(0);
  });

  it("should return incomplete status for missing fields", async () => {
    const result = await presenter.presentIncomplete(
      "exec_456",
      { type: "test.agent", params: { foo: "bar" } },
      ["missing_field"],
      null
    );

    expect(result.status).toBe("incomplete");
    expect(result.view.missing).toContain("missing_field");
    expect(result.view.values).toEqual({ foo: "bar" });
    expect(result.view.viewDescriptor.fields).toHaveLength(0);
  });

  it("should handle error presentation", () => {
    const result = presenter.presentError(
      "test.agent",
      new Error("Something went wrong"),
      "exec_789"
    );

    expect(result.status).toBe("ready");
    expect(result.view.message).toBe("Something went wrong");
    expect(result.view.viewDescriptor.fields).toHaveLength(0);
  });
});
