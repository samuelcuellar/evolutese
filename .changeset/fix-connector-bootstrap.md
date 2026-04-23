---
"@evolutese/runtime": patch
"@evolutese/agent-catalog": patch
"@evolutese/sdk": patch
"@evolutese/react": patch
"@evolutese/cli": patch
"@evolutese/connectors": patch
---

Fix bootstrapRuntime to merge base connectors (llm, db, api) with user-provided connectors instead of replacing them. Wire evolutese.config.ts into server.ts. Remove workflow and reconciliation blueprints that depend on unimplemented connectors. Upgrade nodemailer to ^8.0.5 and uuid to ^14.0.0.
