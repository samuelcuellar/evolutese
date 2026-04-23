import "dotenv/config";
import express from "express";
import cors from "cors";
import { EvoluteseClient, createExpressHandler, createCatalogExpressHandler } from "@evolutese/sdk";
import config from "./evolutese.config.js";

const client = new EvoluteseClient({
  apiKey: process.env.LLM_API_KEY,
  provider: process.env.LLM_PROVIDER || "openai",
  model: process.env.LLM_MODEL || "gpt-4o",
  connectors: config.connectors,
});

async function bootstrap() {
  await client.init();

  const app = express();
  app.use(cors());
  app.use(express.json());

  app.post("/api/assistant", createExpressHandler(client));
  app.get("/api/agents", createCatalogExpressHandler());

  app.listen(4000, () => {
    console.log("Backend running at http://localhost:4000");
  });
}

bootstrap().catch(console.error);
