import { defineEvoluteseConfig } from "@evolutese/sdk/config";

export default defineEvoluteseConfig({
  connectors: {
    db: { type: "local_memory" },
  },
});
