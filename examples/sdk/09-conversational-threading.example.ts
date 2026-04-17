import { EvoluteseClient } from "@evolutese/sdk";

/**
 * Example 09: Conversational Threading
 * 
 * Demonstrates how to use a `threadId` to provide conversational memory 
 * to the orchestrator across multiple text iterations.
 */
async function main() {
  const client = new EvoluteseClient();
  await client.init();

  // Any arbitrary string to isolate this conversation history
  const userThreadId = "chat_session_xyz_789";

  console.log(`[Turn 1] Executing with Thread ID: ${userThreadId}`);
  const firstTurn = await client.execute({
    tenant_id: "default",
    threadId: userThreadId, 
    text: "Hello! My name is Alice, and my favorite color is crimson red."
  });
  console.log("Bot says:", firstTurn.view?.message || firstTurn.view);
  
  console.log("\n[Turn 2] Executing secondary query on same Thread...");
  // Because we pass the identical `threadId`, the thread manager retrieves the 
  // history and the LLM Orchestrator will seamlessly understand the context.
  const secondTurn = await client.execute({
    tenant_id: "default",
    threadId: userThreadId,
    text: "Could you write a short poem about my favorite color?"
  });

  console.log("Bot says:", secondTurn.view?.message || secondTurn.view);

  console.log("\n[Turn 3] Executing query on a brand NEW Thread...");
  // A missing or completely new threadId starts a blank slate.
  const freshTurn = await client.execute({
    tenant_id: "default",
    threadId: "another_completely_different_thread_123",
    text: "What is my name?"
  });

  // Usually the model admits it does not know your name.
  console.log("Bot says:", freshTurn.view?.message || freshTurn.view);
}

if (require.main === module) {
  main().catch(console.error);
}
