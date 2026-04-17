import { EvoluteseClient } from "@evolutese/sdk";
import express from "express";

/**
 * Example 10: Dynamic BYOK (Bring Your Own Key) in a SaaS
 * 
 * Demonstrates how to handle a multi-tenant environment where every SaaS 
 * user brings their own API Key or chooses their own specialized LLM Model.
 * 
 * Since the Engine runtime is a Singleton, creating an EvoluteseClient is 
 * extremely cheap and lightweight. Hence, you can spin one up per HTTP request.
 */
async function dynamicByokExample() {
  const app = express();
  app.use(express.json());

  // Bootstraping the Core Runtime singleton. Done ONCE for the server!
  const baseClient = new EvoluteseClient();
  await baseClient.init(); 

  // Mock API Route simulating incoming user requests
  app.post("/api/chat", async (req, res) => {
    try {
      // You pull their specific credentials securely from your DB/Session
      const user = req.body.user; 
      const tenantKey = user.integrations.openaiApiKey; 
      const tenantPreferredModel = user.preferences.llmModel; // e.g. 'gpt-4' or 'claude-3-opus'
      const tenantProviderId = user.preferences.llmProvider; // e.g. 'openai' or 'anthropic'

      // 🌟 Instantiate a lightweight scoped client on the fly for this specific request
      const scopedClient = new EvoluteseClient({
        tenantId: user.organizationId,
        apiKey: tenantKey,
        provider: tenantProviderId,
        model: tenantPreferredModel
      });

      // The execution will route specifically to their custom LLM settings,
      // injecting their BYOK config and preventing API Key spillage between tenants.
      const response = await scopedClient.execute({
        tenant_id: user.organizationId,
        text: req.body.message
      });

      res.json(response);

    } catch (e) {
      res.status(500).send("Execution failed.");
    }
  });

  console.log("SaaS with Dynamic BYOK architecture constructed.");
}

// Ignore server boot for CI purposes, just export the example function
export { dynamicByokExample };
