import { EvoluteseClient } from "@evolutese/sdk";
import type { ExecutionTraceEvent } from "@evolutese/runtime";

/**
 * Example 08: Streaming Events
 * 
 * Demonstrates how to intercept real-time execution events for rich UX.
 * Useful for building chat interfaces with typing indicators, tool-calling animations,
 * and text streaming chunks.
 */
async function main() {
  const client = new EvoluteseClient();
  
  // This will bootstrap the underlying singleton engine once
  await client.init();

  console.log("Sending query with streaming enabled...");
  console.log("---------------------------------------");

  // stream() intercepts all engine negotiations in real time
  const finale = await client.stream(
    {
      tenant_id: "default",
      text: "Compare Python and Typescript in 3 short points."
    },
    (event: ExecutionTraceEvent) => {
      // Handle the various types of events emitted by the orchestrator
      switch (event.type) {
        
        case "llm_chunk":
          // Fired actively as the Language Model generates text tokens
          if (event.data?.text) {
            process.stdout.write(event.data.text);
          }
          break;

        case "tool_call":
          // Fired when the LLM decides to interact with an Agent Intent or Tool
          console.log(`\n⚙️ [Tool execution]: Model is calling ${event.data?.action || "a tool"} `);
          break;
        
        case "schema_validation_error":
          // Fired when the engine catches the LLM slipping a wrong data structure
          console.log(`\n⚠️ [Validation]: LLM hallucinated the schema, the Engine is telling it to correct itself...`);
          break;
        
        case "error":
          console.log(`\n❌ [Error]: Something went wrong: ${event.data?.message}`);
          break;
        
        // Other events: 'llm_call', 'state_transition', 'intent_execution', etc.
      }
    }
  );

  console.log("\n---------------------------------------");
  console.log("✅ Execution Complete.");
  console.log("Final State:", finale.status);
}

if (require.main === module) {
  main().catch(console.error);
}
