import path from "path";
import fs from "fs";
import { Command } from "commander";
import { AgentValidator, loadYamlFile } from "@evolutese/agent-catalog";
import { bootstrapRuntime } from "@evolutese/runtime";
import { loadEnv, resolveApiKey, providerKeyVar } from "../utils/loader.js";
import {
  OutputFormat,
  print,
  printHeader,
  printInfo,
  badge,
} from "../utils/output.js";
import chalk from "chalk";

interface CheckResult {
  name: string;
  status: "pass" | "fail" | "warn" | "skip";
  message?: string;
  errors?: Array<{ file?: string; message: string }>;
  missing?: string[];
}

export function registerDoctorCommand(program: Command): void {
  program
    .command("doctor")
    .description("Audit the runtime environment: agents, env vars, and runtime boot")
    .option("--agents-dir <dir>", "Path to agents directory (default: ./agents)")
    .option("--format <format>", "Output format: pretty | json", "pretty")
    .action(async (opts: { agentsDir?: string; format: string }) => {
      await loadEnv();
      const format = opts.format as OutputFormat;

      if (format === "pretty") {
        printHeader("EvoluteSe Doctor");
      }

      const checks: CheckResult[] = [];

      // ── Check 1: agents directory ──────────────────────────────────────────
      const agentsDir = opts.agentsDir
        ? path.resolve(opts.agentsDir)
        : path.join(process.cwd(), "agents");

      const agentsDirExists = fs.existsSync(agentsDir);

      if (!agentsDirExists) {
        checks.push({
          name: "agents_dir",
          status: "warn",
          message: `agents/ directory not found at ${agentsDir}. Run 'evolutese init' to create it.`,
        });
      } else {
        const agentEntries = fs.readdirSync(agentsDir, { withFileTypes: true });
        const yamlCount = countYamlFiles(agentsDir);
        if (yamlCount === 0) {
          checks.push({
            name: "agents_dir",
            status: "warn",
            message: `agents/ exists but contains no YAML files (${agentsDir})`,
          });
        } else {
          checks.push({
            name: "agents_dir",
            status: "pass",
            message: `Found ${agentEntries.length} entr${agentEntries.length === 1 ? "y" : "ies"} (${yamlCount} YAML file${yamlCount === 1 ? "" : "s"})`,
          });
        }
      }

      // ── Check 2: YAML schemas ──────────────────────────────────────────────
      if (agentsDirExists) {
        const yamlErrors = await validateAllYaml(agentsDir);
        if (yamlErrors.length > 0) {
          checks.push({
            name: "yaml_schemas",
            status: "fail",
            message: `${yamlErrors.length} YAML validation error(s)`,
            errors: yamlErrors,
          });
        } else {
          const count = countYamlFiles(agentsDir);
          checks.push({
            name: "yaml_schemas",
            status: count > 0 ? "pass" : "skip",
            message: count > 0 ? `All ${count} agent YAML(s) are valid` : "No YAML files to validate",
          });
        }
      } else {
        checks.push({ name: "yaml_schemas", status: "skip", message: "Skipped (no agents dir)" });
      }

      // ── Check 3: env vars ─────────────────────────────────────────────────
      const provider = process.env["EVOLUTESE_PROVIDER"];
      const model = process.env["EVOLUTESE_MODEL"];
      const missing: string[] = [];

      if (!provider) missing.push("EVOLUTESE_PROVIDER");
      if (!model) missing.push("EVOLUTESE_MODEL");

      if (provider) {
        const keyVar = providerKeyVar(provider);
        if (!process.env[keyVar]) missing.push(keyVar);
      } else {
        // Check at least one provider key exists
        const anyKey = ["OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_API_KEY"].some(
          (k) => !!process.env[k]
        );
        if (!anyKey) missing.push("OPENAI_API_KEY / ANTHROPIC_API_KEY / GOOGLE_API_KEY");
      }

      if (missing.length > 0) {
        checks.push({
          name: "env_vars",
          status: "warn",
          message: `Missing environment variable(s). Run 'evolutese init' to configure.`,
          missing,
        });
      } else {
        checks.push({
          name: "env_vars",
          status: "pass",
          message: `Provider: ${provider}, Model: ${model}`,
        });
      }

      // ── Check 4: runtime boot ─────────────────────────────────────────────
      try {
        const apiKey = resolveApiKey(provider);
        // Use the resolved agents dir so AgentRegistry finds correct YAMLs
        const originalCwd = process.cwd();
        if (opts.agentsDir) {
          process.chdir(path.dirname(agentsDir));
        }
        await bootstrapRuntime();
        if (opts.agentsDir) process.chdir(originalCwd);

        // Silence unused var warning: apiKey is read by bootstrapRuntime via env
        void apiKey;

        checks.push({ name: "runtime_boot", status: "pass", message: "Runtime bootstrapped successfully" });
      } catch (err) {
        checks.push({
          name: "runtime_boot",
          status: "fail",
          message: err instanceof Error ? err.message : String(err),
        });
      }

      // ── Output ────────────────────────────────────────────────────────────
      const allOk = checks.every((c) => c.status === "pass" || c.status === "skip");

      if (format === "json") {
        print({ ok: allOk, checks }, "json");
      } else {
        console.log();
        for (const check of checks) {
          const b = badge(check.status);
          const label = chalk.dim(check.name.padEnd(16));
          console.log(`  ${b}  ${label} ${check.message ?? ""}`);

          if (check.errors && check.errors.length > 0) {
            for (const e of check.errors) {
              console.log(
                `         ${chalk.dim("└─")} ${e.file ? chalk.yellow(e.file) + ": " : ""}${e.message}`
              );
            }
          }
          if (check.missing && check.missing.length > 0) {
            for (const m of check.missing) {
              console.log(`         ${chalk.dim("└─")} ${chalk.yellow(m)}`);
            }
          }
        }

        console.log();
        if (allOk) {
          printInfo("All checks passed. Your environment is ready.");
        } else {
          printInfo("Some checks need attention. See above for details.");
        }
      }

      process.exit(allOk ? 0 : 1);
    });
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function countYamlFiles(dir: string): number {
  let count = 0;
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        count += countYamlFiles(full);
      } else if (entry.name.endsWith(".yml") || entry.name.endsWith(".yaml")) {
        count++;
      }
    }
  } catch {
    // ignore unreadable dirs
  }
  return count;
}

function collectYamlFiles(dir: string): string[] {
  const results: string[] = [];
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...collectYamlFiles(full));
      } else if (
        (entry.name.endsWith(".yml") || entry.name.endsWith(".yaml")) &&
        // Only top-level agent.yml files (named agent.yml or <agentId>.yml)
        !entry.name.startsWith("_")
      ) {
        results.push(full);
      }
    }
  } catch {
    // ignore
  }
  return results;
}

async function validateAllYaml(agentsDir: string): Promise<Array<{ file: string; message: string }>> {
  const files = collectYamlFiles(agentsDir);
  const errors: Array<{ file: string; message: string }> = [];

  if (files.length === 0) return errors;

  const validator = new AgentValidator();

  for (const file of files) {
    try {
      const def = await loadYamlFile(file);
      validator.validate(def as never, file);
    } catch (err) {
      errors.push({
        file: path.relative(agentsDir, file),
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return errors;
}
