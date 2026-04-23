import { defineEvoluteseConfig } from "@evolutese/sdk/config";
import { buildMongoConnectorFromConfig } from "@evolutese/connectors";

// No MONGO_URI set → runs with in-memory store (no setup required)
// Set MONGO_URI in .env to connect to a real MongoDB instance
const store = await buildMongoConnectorFromConfig({
  connectionString: process.env.MONGO_URI,
  dbName: process.env.MONGO_DB || "myapp",
});

export default defineEvoluteseConfig({
  connectors: {
    mongo: store,
    db: store,
  },
});
