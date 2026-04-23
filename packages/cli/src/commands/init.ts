import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { Command } from "commander";
import chalk from "chalk";
import { select, input, confirm as inquirerConfirm } from "@inquirer/prompts";
import { SUPPORTED_PROVIDERS, RECOMMENDED_MODELS } from "@evolutese/runtime";
import { loadEnv, providerKeyVar } from "../utils/loader.js";
import { printSuccess, printError, printInfo, printHeader } from "../utils/output.js";

// ---------------------------------------------------------------------------
// Blueprint registry — read from agent-catalog/lib/agents at runtime
// ---------------------------------------------------------------------------

interface Blueprint {
  id: string;
  description: string;
}

function resolveAgentCatalogLibDir(): string | null {
  const __filename = fs.realpathSync(fileURLToPath(import.meta.url));
  const candidates = [
    // Global install: <npm-global>/node_modules/@evolutese/cli/dist → <npm-global>/node_modules/@evolutese/agent-catalog
    path.resolve(__filename, "..", "..", "..", "..", "@evolutese", "agent-catalog", "lib", "agents"),
    // Monorepo: <root>/packages/cli/dist → <root>/node_modules/@evolutese/agent-catalog (hoisted)
    path.resolve(__filename, "..", "..", "..", "..", "node_modules", "@evolutese", "agent-catalog", "lib", "agents"),
    // Monorepo: packages/cli/node_modules/@evolutese/agent-catalog (not hoisted)
    path.resolve(__filename, "..", "..", "..", "node_modules", "@evolutese", "agent-catalog", "lib", "agents"),
    // CWD fallback (local install)
    path.join(process.cwd(), "node_modules", "@evolutese", "agent-catalog", "lib", "agents"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "registry.json"))) return dir;
  }
  return null;
}

function loadBlueprints(): Blueprint[] {
  const libDir = resolveAgentCatalogLibDir();
  if (!libDir) return [];

  try {
    const registryPath = path.join(libDir, "registry.json");
    const registry: string[] = JSON.parse(fs.readFileSync(registryPath, "utf-8"));

    return registry.map((relPath) => {
      const agentFile = path.join(libDir, relPath);
      // Extract id from the directory name
      const id = relPath.split("/")[0];

      // Try to read description from agent.yml (first line after "description:")
      let description = "";
      try {
        const content = fs.readFileSync(agentFile, "utf-8");
        const match = content.match(/^description:\s*(.+)$/m);
        if (match) description = match[1].replace(/['"]/g, "").trim();
      } catch {
        // ignore
      }

      return { id, description };
    });
  } catch {
    return [];
  }
}

function copyBlueprint(blueprintId: string, targetDir: string): boolean {
  const libDir = resolveAgentCatalogLibDir();
  if (!libDir) return false;

  const sourcePath = path.join(libDir, blueprintId, "agent.yml");
  if (!fs.existsSync(sourcePath)) return false;

  fs.mkdirSync(targetDir, { recursive: true });
  fs.copyFileSync(sourcePath, path.join(targetDir, "agent.yml"));
  return true;
}

// ---------------------------------------------------------------------------
// Minimal fallback template (used only when catalog is not available)
// ---------------------------------------------------------------------------

const FALLBACK_TEMPLATE = (id: string, name: string) => `id: ${id}
name: ${name}
description: "A new EvoluteSe agent"
version: "1.0.0"
metadata:
  ownerType: system
  visibility: public
  status: draft
intents:
  - name: run
    type: llm
    description: "Default intent"
    example_commands:
      - "What can you help me with?"
      - "Give me a quick summary"
    prompt: "You are a helpful assistant. Process the user request."
    input_schema:
      type: object
      properties:
        query:
          type: string
          description: "User query"
      required:
        - query
actions:
  - id: run
    connector: llm
`;

// ---------------------------------------------------------------------------
// Command
// ---------------------------------------------------------------------------

type InitMode = "app" | "full" | "headless" | "library";

const MODES: { id: InitMode; label: string; description: string }[] = [
  {
    id: "app",
    label: "App",
    description: "Full-stack React + Express starter (BE + FE, recommended)",
  },
  {
    id: "full",
    label: "Full",
    description: "Agents + Intents + UI Schema (add to existing project)",
  },
  {
    id: "headless",
    label: "Headless",
    description: "Runtime + SDK only — bring your own UI",
  },
  {
    id: "library",
    label: "Library",
    description: "Embed Evolutese in an existing app (minimal setup)",
  },
];

export function registerInitCommand(program: Command): void {
  program
    .command("init")
    .description("Scaffold a new Evolutese project")
    .option("--mode <mode>", "Init mode: app | full | headless | library (default: app)")
    .option("--blueprint <id>", "Blueprint agent to copy (skip interactive selection)")
    .option("--agents-dir <dir>", "Directory to create agents in (default: ./agents)")
    .option("--yes", "Skip confirmations")
    .action(
      async (opts: { mode?: string; blueprint?: string; agentsDir?: string; yes: boolean }) => {
        await loadEnv();

        printHeader("EvoluteSe Init");
        console.log();

        // ── Step 0: Mode selection ────────────────────────────────────────
        let selectedMode: InitMode = "app";
        if (opts.mode && ["app", "full", "headless", "library"].includes(opts.mode)) {
          selectedMode = opts.mode as InitMode;
        } else if (!opts.yes) {
          selectedMode = await select({
            message: "Choose how you want to use Evolutese:",
            choices: MODES.map((m) => ({
              value: m.id,
              name: `${m.label.padEnd(12)} ${chalk.dim(m.description)}`,
            })),
          });
        }

        printInfo(`Mode: ${chalk.cyan(selectedMode)}`);
        console.log();

        // ── App mode: scaffold full-stack BE + FE project ─────────────────
        if (selectedMode === "app") {
          const appName = await input({ message: "App name:", default: path.basename(process.cwd()) });
          const appDir = process.cwd();
          await scaffoldAppMode(appDir, appName);

          console.log();
          printInfo("Configure your LLM provider:");
          console.log();

          const providerId = await select({
            message: "Provider:",
            choices: SUPPORTED_PROVIDERS.map((p) => ({ value: p.id, name: p.name })),
          });

          const modelId = await select({
            message: "Model:",
            choices: RECOMMENDED_MODELS
              .filter((m) => m.providerId === providerId)
              .map((m) => ({
                value: m.id,
                name: `${m.name.padEnd(30)} ${chalk.dim(m.recommendedTask)}`,
              })),
          });

          const keyVar = providerKeyVar(providerId);
          const apiKey = await input({ message: `${keyVar}:`, default: "" });

          const envPath = path.join(appDir, "backend", ".env");
          const envLines = [
            `LLM_PROVIDER=${providerId}`,
            `LLM_MODEL=${modelId}`,
            apiKey ? `LLM_API_KEY=${apiKey}` : `# LLM_API_KEY=your-key-here`,
            ``,
            `# MongoDB — leave commented to use in-memory store (no setup required)`,
            `# MONGO_URI=mongodb://localhost:27017`,
            `# MONGO_DB=myapp`,
          ];
          fs.writeFileSync(envPath, envLines.join("\n") + "\n");
          printSuccess(`Written to backend/.env`);

          ensureGitignore(path.join(appDir, "backend", ".gitignore"), ".env");
          ensureGitignore(path.join(appDir, ".gitignore"), "node_modules");

          console.log();
          printInfo("Next steps:");
          console.log(`  ${chalk.cyan("cd backend && npm install && npm run dev")}`);
          console.log(`  ${chalk.cyan("cd frontend && npm install && npm run dev")}`);
          console.log();
          console.log(chalk.dim("  Backend runs on http://localhost:4000"));
          console.log(chalk.dim("  Frontend runs on http://localhost:3000"));
          console.log();
          return;
        }

        const agentsBaseDir = opts.agentsDir
          ? path.resolve(opts.agentsDir)
          : path.join(process.cwd(), "agents");

        // ── Step 1: Blueprint selection (Full mode only) ──────────────────
        const blueprints = loadBlueprints();
        const hasBluePrints = blueprints.length > 0;

        let selectedBlueprint: string | null = opts.blueprint ?? null;

        if (selectedMode === "full" && !selectedBlueprint && hasBluePrints && !opts.yes) {
          const choice = await select({
            message: "Select a blueprint:",
            choices: [
              ...blueprints.map((bp) => ({
                value: bp.id,
                name: `${bp.id.padEnd(20)} ${chalk.dim(bp.description || "")}`,
              })),
              { value: "", name: chalk.dim("blank — start from scratch") },
            ],
            default: blueprints.find((bp) => bp.id === "tasks")?.id ?? blueprints[0]?.id ?? "",
          });
          selectedBlueprint = choice || null;
        }

        // ── Step 2: Agent ID + scaffold (Full mode only) ─────────────────
        let agentId: string | null = null;
        if (selectedMode === "full") {
          const defaultId = selectedBlueprint ?? "my-agent";
          agentId = opts.blueprint
            ? opts.blueprint
            : await input({ message: "Agent ID:", default: defaultId });

          const agentDir = path.join(agentsBaseDir, agentId);
          const agentFile = path.join(agentDir, "agent.yml");

          if (fs.existsSync(agentFile) && !opts.yes) {
            const overwrite = await inquirerConfirm({
              message: `${path.relative(process.cwd(), agentFile)} already exists. Overwrite?`,
              default: false,
            });
            if (!overwrite) {
              printInfo("Skipped agent scaffold.");
            } else {
              writeAgentFile(agentDir, agentFile, agentId, selectedBlueprint);
            }
          } else {
            writeAgentFile(agentDir, agentFile, agentId, selectedBlueprint);
          }
        }

        // ── Step 3: Provider / model / key setup ─────────────────────────
        console.log();
        printInfo("Configure your LLM provider:");
        console.log();

        const providerId = await select({
          message: "Provider:",
          choices: SUPPORTED_PROVIDERS.map((p) => ({ value: p.id, name: p.name })),
        });

        const modelId = await select({
          message: "Model:",
          choices: RECOMMENDED_MODELS
            .filter((m) => m.providerId === providerId)
            .map((m) => ({
              value: m.id,
              name: `${m.name.padEnd(30)} ${chalk.dim(m.recommendedTask)}`,
            })),
        });

        const keyVar = providerKeyVar(providerId);
        const existingKey = process.env[keyVar];
        let apiKey: string;

        if (existingKey && !opts.yes) {
          const reuse = await inquirerConfirm({ message: `${keyVar} already set in env. Keep it?`, default: true });
          apiKey = reuse ? existingKey : await input({ message: `${keyVar}:`, default: "" });
        } else {
          apiKey = await input({ message: `${keyVar}:`, default: "" });
        }

        // ── Step 4: Write .env ──────────────────────────────────────
        if (apiKey || modelId || providerId) {
          const envLocalPath = path.join(process.cwd(), ".env");
          const lines: string[] = [
            `LLM_PROVIDER=${providerId}`,
            `LLM_MODEL=${modelId}`,
            apiKey ? `LLM_API_KEY=${apiKey}` : `# LLM_API_KEY=your-key-here`,
          ];

          let existing = fs.existsSync(envLocalPath)
            ? fs.readFileSync(envLocalPath, "utf-8")
            : "";

          for (const line of lines) {
            const [key] = line.split("=");
            const regex = new RegExp(`^#?\\s*${key}=.*$`, "m");
            if (regex.test(existing)) {
              existing = existing.replace(regex, line);
            } else {
              existing += (existing.endsWith("\n") || existing === "" ? "" : "\n") + line + "\n";
            }
          }

          fs.writeFileSync(envLocalPath, existing);
          printSuccess(`Written to ${path.relative(process.cwd(), envLocalPath)}`);
        }

        // ── Step 5: .gitignore protection ─────────────────────────────────
        ensureGitignore(path.join(process.cwd(), ".gitignore"), ".env");

        // ── Done ──────────────────────────────────────────────────────────
        console.log();
        printInfo("Next steps:");
        console.log(`  ${chalk.cyan("evolutese doctor")}   — verify your setup`);

        if (selectedMode === "full") {
          console.log(`  ${chalk.cyan("evolutese dev")}      — start the local REPL`);
          if (selectedBlueprint && agentId) {
            console.log(`  ${chalk.cyan(`evolutese validate agents/${selectedBlueprint ?? agentId}/agent.yml`)}  — confirm the blueprint is valid`);
          }
        } else if (selectedMode === "headless") {
          console.log();
          console.log(chalk.dim("  Headless mode — use the runtime and SDK directly:"));
          console.log(`  ${chalk.cyan("import { bootstrapRuntime } from '@evolutese/runtime'")}`)
          console.log(`  ${chalk.cyan("import { useAgent } from '@evolutese/react'")}          — FE hook`);
          console.log(`  ${chalk.cyan("evolutese dev")}      — start the local REPL`);
        } else if (selectedMode === "library") {
          console.log();
          console.log(chalk.dim("  Library mode — embed the runtime in your existing app:"));
          console.log(`  ${chalk.cyan("import { bootstrapRuntime, getCoreRuntimeInstance } from '@evolutese/runtime'")}`);
          console.log(`  ${chalk.cyan("await bootstrapRuntime();")}`);
          console.log(`  ${chalk.cyan("const runtime = getCoreRuntimeInstance();")}`);
          console.log(`  ${chalk.cyan("const result = await runtime.handleEvent({ type: 'agent.intent', payload: { ... } }, { tenantId: '...' });")}`);
          console.log();
          console.log(chalk.dim("  For a standalone agent (no full runtime architecture):"));
          console.log(`  ${chalk.cyan("import { createAgent } from '@evolutese/runtime'")}`);
          console.log(`  ${chalk.cyan("const agent = createAgent({ id: 'my-agent', handler: async (e) => { ... } });")}`);
        }
        console.log();
      }
    );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function writeAgentFile(
  agentDir: string,
  agentFile: string,
  agentId: string,
  blueprintId: string | null
): void {
  if (blueprintId) {
    const copied = copyBlueprint(blueprintId, agentDir);
    if (copied) {
      printSuccess(
        `Copied blueprint ${chalk.cyan(blueprintId)} → ${path.relative(process.cwd(), agentFile)}`
      );
      return;
    }
    printError(`Blueprint '${blueprintId}' not found in catalog. Falling back to blank template.`);
  }

  // Fallback: blank template
  fs.mkdirSync(agentDir, { recursive: true });
  const agentName =
    agentId.charAt(0).toUpperCase() + agentId.slice(1).replace(/-/g, " ") + " Agent";
  fs.writeFileSync(agentFile, FALLBACK_TEMPLATE(agentId, agentName));
  printSuccess(`Created ${path.relative(process.cwd(), agentFile)}`);
}

function ensureGitignore(gitignorePath: string, entry: string): void {
  let content = fs.existsSync(gitignorePath)
    ? fs.readFileSync(gitignorePath, "utf-8")
    : "";
  if (!content.includes(entry)) {
    content += (content.endsWith("\n") || content === "" ? "" : "\n") + entry + "\n";
    fs.writeFileSync(gitignorePath, content);
    printSuccess(`Added ${entry} to .gitignore`);
  }
}

// ---------------------------------------------------------------------------
// App mode scaffold
// ---------------------------------------------------------------------------

function writeFile(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf-8");
  printSuccess(`Created ${path.relative(process.cwd(), filePath)}`);
}

/**
 * Read the installed versions of @evolutese/* packages from the CLI's own
 * package.json so the scaffold always references the same versions that ship
 * with the installed CLI — no hardcoded fallbacks to keep in sync.
 */
function readCliDeps(): Record<string, string> {
  try {
    const cliPkgPath = path.resolve(
      fileURLToPath(import.meta.url),
      "..", "..", "..", "package.json"   // dist/commands/ → dist/ → cli/
    );
    const cliPkg = JSON.parse(fs.readFileSync(cliPkgPath, "utf-8"));
    return { ...cliPkg.dependencies, ...cliPkg.peerDependencies };
  } catch {
    return {};
  }
}

/**
 * Resolve evolutese package references for the scaffolded app.
 *
 * Walks up from `fromDir` looking for a monorepo `packages/` directory.
 * If found, generates `file:` references so the app works without a
 * published registry. Otherwise falls back to the versions declared in the
 * CLI's own package.json dependencies.
 */
function resolveEvoluteseRefs(fromDir: string): Record<string, string> {
  const shortNames = ["cli", "sdk", "react", "runtime", "agent-catalog", "connectors"];
  const cliDeps = readCliDeps();

  // Walk up looking for <root>/packages/react/package.json as a monorepo marker
  let packagesRoot: string | null = null;
  let dir = fromDir;
  for (let i = 0; i < 10; i++) {
    const candidate = path.join(dir, "packages", "react", "package.json");
    if (fs.existsSync(candidate)) {
      packagesRoot = path.join(dir, "packages");
      break;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  const refs: Record<string, string> = {};
  for (const name of shortNames) {
    const pkg = `@evolutese/${name}`;
    if (packagesRoot) {
      const localDir = path.join(packagesRoot, name);
      if (fs.existsSync(path.join(localDir, "package.json"))) {
        refs[pkg] = `file:${path.relative(fromDir, localDir)}`;
        continue;
      }
    }
    refs[pkg] = cliDeps[pkg] ?? "^0.2.2";
  }
  return refs;
}

async function scaffoldAppMode(appDir: string, appName: string): Promise<void> {
  const beDir = path.join(appDir, "backend");
  const feDir = path.join(appDir, "frontend");
  const agentId = appName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "my-agent";

  const beRefs = resolveEvoluteseRefs(beDir);
  const feRefs = resolveEvoluteseRefs(feDir);

  // ── Backend ──────────────────────────────────────────────────────────────
  writeFile(path.join(beDir, "package.json"), APP_BACKEND_PKG(appName, beRefs));
  writeFile(path.join(beDir, "tsconfig.json"), APP_BACKEND_TSCONFIG);
  writeFile(path.join(beDir, "server.ts"), APP_BACKEND_SERVER);
  writeFile(path.join(beDir, "evolutese.config.ts"), APP_BACKEND_CONFIG);
  const agentsDir = path.join(beDir, "agents");
  const blueprints = loadBlueprints();
  const copiedEntries: string[] = [];

  if (blueprints.length > 0) {
    for (const bp of blueprints) {
      const copied = copyBlueprint(bp.id, path.join(agentsDir, bp.id));
      if (copied) copiedEntries.push(`${bp.id}/agent.yml`);
    }
  }

  if (copiedEntries.length === 0) {
    // Catalog not available — write a minimal fallback agent
    const agentName = appName.charAt(0).toUpperCase() + appName.slice(1) + " Agent";
    writeFile(path.join(agentsDir, "tasks", "agent.yml"), FALLBACK_TEMPLATE(agentId, agentName));
    copiedEntries.push("tasks/agent.yml");
  }

  writeFile(
    path.join(agentsDir, "registry.json"),
    JSON.stringify(copiedEntries, null, 2) + "\n"
  );

  // ── Frontend ─────────────────────────────────────────────────────────────
  writeFile(path.join(feDir, "package.json"), APP_FRONTEND_PKG(appName, feRefs["@evolutese/react"]));
  writeFile(path.join(feDir, "tsconfig.json"), APP_FRONTEND_TSCONFIG);
  writeFile(path.join(feDir, "tsconfig.app.json"), APP_FRONTEND_TSCONFIG_APP);
  writeFile(path.join(feDir, "vite.config.ts"), APP_FRONTEND_VITE);
  writeFile(path.join(feDir, "index.html"), APP_FRONTEND_HTML(appName));
  writeFile(path.join(feDir, "tailwind.config.js"), APP_FRONTEND_TAILWIND);
  writeFile(path.join(feDir, "postcss.config.js"), APP_FRONTEND_POSTCSS);
  writeFile(path.join(feDir, "src", "main.tsx"), APP_FRONTEND_MAIN);
  writeFile(path.join(feDir, "src", "App.tsx"), APP_FRONTEND_APP(appName));
  writeFile(path.join(feDir, "src", "index.css"), APP_FRONTEND_CSS);
  writeFile(path.join(feDir, "src", "components", "Navbar.tsx"), APP_FRONTEND_NAVBAR(appName));
}

// ── Templates ────────────────────────────────────────────────────────────────

const APP_BACKEND_PKG = (name: string, refs: Record<string, string>) => JSON.stringify({
  name: `${name}-backend`,
  version: "1.0.0",
  type: "module",
  scripts: {
    dev: "tsx watch server.ts",
    start: "tsx server.ts",
    evolutese: "evolutese",
  },
  dependencies: {
    "@evolutese/sdk": refs["@evolutese/sdk"],
    "@evolutese/runtime": refs["@evolutese/runtime"],
    "@evolutese/agent-catalog": refs["@evolutese/agent-catalog"],
    "@evolutese/connectors": refs["@evolutese/connectors"],
    cors: "^2.8.6",
    dotenv: "^17.0.0",
    express: "^4.18.2",
  },
  devDependencies: {
    "@types/cors": "^2.8.19",
    "@types/express": "^4.17.17",
    tsx: "^4.7.0",
    typescript: "^5.4.0",
  },
}, null, 2);

const APP_BACKEND_TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: "ES2020",
    module: "ESNext",
    moduleResolution: "bundler",
    esModuleInterop: true,
    strict: true,
    skipLibCheck: true,
    outDir: "dist",
  },
  include: ["*.ts", "agents/**/*"],
}, null, 2);

const APP_BACKEND_SERVER = `import "dotenv/config";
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
`;

const APP_BACKEND_CONFIG = `import { defineEvoluteseConfig } from "@evolutese/sdk/config";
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
`;

const APP_FRONTEND_PKG = (name: string, reactRef: string) => JSON.stringify({
  name: `${name}-frontend`,
  private: true,
  version: "0.0.0",
  type: "module",
  scripts: {
    dev: "vite",
    build: "tsc -b && vite build",
    preview: "vite preview",
  },
  dependencies: {
    "@evolutese/react": reactRef,
    react: "^18.3.1",
    "react-dom": "^18.3.1",
  },
  devDependencies: {
    "@types/react": "^18.3.3",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^5.2.0",
    autoprefixer: "^10.4.0",
    postcss: "^8.4.0",
    tailwindcss: "^3.4.0",
    typescript: "^5.4.0",
    vite: "^6.4.2",
  },
}, null, 2);

const APP_FRONTEND_TSCONFIG = JSON.stringify({
  files: [],
  references: [{ path: "./tsconfig.app.json" }],
}, null, 2);

const APP_FRONTEND_TSCONFIG_APP = JSON.stringify({
  compilerOptions: {
    target: "ES2020",
    useDefineForClassFields: true,
    lib: ["ES2020", "DOM", "DOM.Iterable"],
    module: "ESNext",
    skipLibCheck: true,
    moduleResolution: "bundler",
    allowImportingTsExtensions: true,
    isolatedModules: true,
    moduleDetection: "force",
    noEmit: true,
    jsx: "react-jsx",
    strict: true,
  },
  include: ["src"],
}, null, 2);

const APP_FRONTEND_VITE = `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { port: 3000 },
  optimizeDeps: {
    include: ['@evolutese/react'],
  },
})
`;

const APP_FRONTEND_HTML = (name: string) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${name}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;

const APP_FRONTEND_TAILWIND = `/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
    "./node_modules/@evolutese/react/dist/**/*.{js,cjs,mjs}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
      },
    },
  },
  plugins: [],
}
`;

const APP_FRONTEND_POSTCSS = `export default {
  plugins: { tailwindcss: {}, autoprefixer: {} },
}
`;

const APP_FRONTEND_MAIN = `import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
`;

const APP_FRONTEND_APP = (appName: string) => `import { useState, useEffect } from 'react'
import {
  EvoluteseProvider,
  DynamicViewSlot,
  CommandPanel,
  AgentBar,
  useEvoluteseAction,
} from '@evolutese/react'
import { Navbar } from './components/Navbar'

const AGENTS_ENDPOINT = 'http://localhost:4000/api/agents'

async function fetchAgents() {
  const res = await fetch(AGENTS_ENDPOINT)
  const data = await res.json()
  return data.agents || []
}

function AppContent() {
  const [view, setView] = useState<any>(null)
  const [messages, setMessages] = useState<any[]>([])
  const [isAgentBarOpen, setIsAgentBarOpen] = useState(true)
  const [quickCommands, setQuickCommands] = useState<string[]>([])
  const [threadId] = useState(() => \`thread_\${Date.now()}\`)

  useEffect(() => {
    fetchAgents().then((agents: any[]) => {
      const commands = agents
        .flatMap((agent: any) =>
          (agent.intents || []).flatMap((intent: any) => intent.example_commands ?? [])
        )
        .filter(Boolean)
        .slice(0, 6)
      setQuickCommands(commands)
    }).catch(() => {})
  }, [])

  const { execute: executeAction, stream: activeTrace, isPending: isLoading } = useEvoluteseAction({
    onComplete: (data: any) => {
      if (data?.question) {
        setMessages(prev => [...prev, { role: 'assistant', text: data.question }])
      }
      if (data?.view) {
        setView(data.view)
        if (data.view.message) {
          setMessages(prev => [...prev, { role: 'assistant', text: data.view.message }])
        }
      }
    },
  })

  const handleCommand = (text: string) => {
    setMessages(prev => [...prev, { role: 'user', text }])
    executeAction({ text, tenant_id: 'default', threadId })
  }

  return (
    <div className="flex h-screen w-full bg-slate-50 overflow-hidden font-sans">

      {isAgentBarOpen && (
        <div className="flex-shrink-0 z-10 shadow-[4px_0_15px_-5px_rgba(0,0,0,0.05)]">
          <AgentBar
            fetchAgents={fetchAgents}
            width={300}
            brandName="${appName}"
            activeKey={view?.intent}
            onNavigate={(key) => {
              const label = key.split('.').pop()?.replace(/_/g, ' ') || key
              handleCommand(label)
            }}
            onClose={() => setIsAgentBarOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 flex flex-col relative overflow-hidden">
        <Navbar onMenuClick={!isAgentBarOpen ? () => setIsAgentBarOpen(true) : undefined} />

        <div className="flex-1 flex overflow-hidden">
          <div className="flex-1 p-6 relative overflow-auto">
            <DynamicViewSlot
              view={view}
              onViewChange={setView}
              onQuickCommand={handleCommand}
              quickCommands={quickCommands}
              onActionComplete={(label) =>
                setMessages(prev => [...prev, { role: 'assistant', text: \`\${label} completed.\` }])
              }
            />
          </div>

          <div className="w-96 border-l border-slate-200 bg-white flex-shrink-0 z-10 shadow-[-10px_0_15px_-5px_rgba(0,0,0,0.05)]">
            <CommandPanel
              messages={messages}
              onCommand={handleCommand}
              isLoading={isLoading}
              {...{ activeTrace } as any}
              width={384}
            />
          </div>
        </div>
      </div>

    </div>
  )
}

export default function App() {
  return (
    <EvoluteseProvider apiEndpoint="http://localhost:4000/api/assistant" tenantId="default">
      <AppContent />
    </EvoluteseProvider>
  )
}
`;

const APP_FRONTEND_CSS = `@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  :root {
    --background: 0 0% 100%;
    --foreground: 20 14.3% 4.1%;
    --primary: 221.2 83.2% 53.3%;
    --primary-foreground: 210 40% 98%;
    --border: 20 5.9% 90%;
    --input: 20 5.9% 90%;
    --ring: 221.2 83.2% 53.3%;
  }
}

@layer base {
  * { @apply border-border; }
  body { @apply bg-background text-foreground; }
}
`;

const APP_FRONTEND_NAVBAR = (_appName: string) => `import { useState } from 'react'

export function Navbar({ onMenuClick }: { onMenuClick?: () => void }) {
  const [open, setOpen] = useState(false)

  return (
    <header className="relative z-30 h-14 border-b border-slate-200 bg-white/80 backdrop-blur-md flex items-center justify-between px-6 shadow-sm">
      <div className="flex items-center gap-3">
        {onMenuClick && (
          <button
            onClick={onMenuClick}
            className="p-2 -ml-2 rounded-lg hover:bg-slate-100 text-slate-500 transition-colors"
          >
            ☰
          </button>
        )}
      </div>

      <div className="relative">
        <button
          className="flex items-center gap-2 hover:bg-slate-100 p-1 pr-3 rounded-full transition-colors"
          onClick={() => setOpen(!open)}
        >
          <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center font-medium text-sm">
            U
          </div>
          <span className="text-sm font-medium text-slate-700">User</span>
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50">
            <div className="px-4 py-3 border-b border-slate-100">
              <p className="text-sm font-medium text-slate-800">User</p>
            </div>
            <div className="p-1">
              <button
                className="w-full text-left px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg"
                onClick={() => setOpen(false)}
              >
                Sign out
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}
`;

