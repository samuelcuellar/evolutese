---
"@evolutese/runtime": patch
"@evolutese/sdk": patch
---

Fix LLM provider configuration to respect `LLM_PROVIDER`, `LLM_API_KEY`, and `LLM_MODEL` env vars.

- `LLMService`: `defaultProviderName` now reads `LLM_PROVIDER` (falls back to `openai`)
- `LLMConnector`: constructor reads `LLM_API_KEY` / `LLM_PROVIDER` instead of hardcoded `OPENAI_API_KEY`
- `CoreRuntime`: fallback API key and model now prefer `LLM_*` vars over `OPENAI_*`
- `EvoluteseClient._executeIntent`: propagates `llmConfig` to `runtime.executeIntent` (was silently dropped, causing "OpenAIProvider not configured" errors when using non-OpenAI providers via intent execution)
- `EvoluteseClient`: new `agentsDir` option to configure agents directory path
- `EvoluteseClient`: new `agents` option to pass inline YAML strings or parsed `AgentDefinition` objects, enabling use in environments without a filesystem (e.g. Cloudflare Workers)
