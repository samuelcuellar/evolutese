---
"@evolutese/runtime": patch
---

Fix gemini-2.5-* returning empty responses when thinking mode is active: set thinkingBudget=0 in generationConfig when tools are present to disable thinking for function-calling requests. Also fix STEP_COMPLETE for LLM intent steps to pass {type:"llm_intent"} in data so the server-side filter correctly suppresses intermediate steps (was sending raw llmResult, breaking the type check).
