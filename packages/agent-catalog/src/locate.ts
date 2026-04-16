import path from "path";
import { existsSync } from "fs";

/**
 * Locate the directory where declarative agents (registry.json and YAML) live.
 * Works in both monorepo (packages/agent-catalog) and published package (node_modules).
 */
export function locateAgentCatalog(): string {
  const candidates = [
    // Monorepo dev: packages/agent-catalog/lib/agents
    path.resolve(__dirname, "..", "lib", "agents"),
    path.resolve(__dirname, "..", "..", "lib", "agents"),
    // Published package: node_modules/@evolutese/agent-catalog/dist/agents
    path.resolve(__dirname, "dist", "agents"),
    path.resolve(__dirname, "..", "dist", "agents"),
    path.resolve(process.cwd(), "node_modules", "@evolutese", "agent-catalog", "dist", "agents"),
  ];

  for (const dir of candidates) {
    if (existsSync(path.join(dir, "registry.json"))) {
      return dir;
    }
  }

  throw new Error("Unable to locate agent catalog registry.json. Ensure @evolutese/agent-catalog is built or installed.");
}

export default locateAgentCatalog;
