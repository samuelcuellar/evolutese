import path from "path";
import fs from "fs";
import readline from "readline";
import { Command } from "commander";
import chalk from "chalk";
import { EvoluteseClient } from "@evolutese/sdk";
import { loadEnv, resolveAgentsDir, resolveApiKey } from "../utils/loader.js";
import { printError, printHeader, printInfo } from "../utils/output.js";

// ora is ESM-only; load dynamically to stay CJS-compatible
async function createSpinner(text: string) {
  const { default: ora } = await import("ora");
  return ora(text).start();
}

export function registerDevCommand(program: Command): void {
  program
    .command("dev [intent]")
    .description(
      "Run the EvoluteSe runtime locally.\n" +
        "  Without arguments: opens an interactive REPL.\n" +
        '  With <agent.intent>: runs once and exits (e.g. "billing.create_invoice").'
    )
    .option("--agents-dir <dir>", "Path to agents directory (default: ./agents)")
    .option("--values <json>", "JSON values for the intent (one-shot mode)", "{}")
    .option("--tenant <id>", "Tenant ID to use", "default")
    .option("--watch", "Reload agents on YAML file changes (REPL mode only)")
    .action(
      async (
        intent: string | undefined,
        opts: {
          agentsDir?: string;
          values: string;
          tenant: string;
          watch: boolean;
        }
      ) => {
        await loadEnv();

        const agentsDir = resolveAgentsDir(opts.agentsDir);
        const provider = process.env["EVOLUTESE_PROVIDER"];
        const model = process.env["EVOLUTESE_MODEL"];
        const apiKey = resolveApiKey(provider);

        const spinner = await createSpinner("Bootstrapping runtime...");

        let client: EvoluteseClient;
        try {
          client = new EvoluteseClient({ apiKey, provider, model });

          // Point SDK to the resolved agents dir by temporarily changing CWD
          const originalCwd = process.cwd();
          if (opts.agentsDir) {
            process.chdir(path.dirname(agentsDir));
          }
          await client.init();
          if (opts.agentsDir) {
            process.chdir(originalCwd);
          }

          spinner.succeed(chalk.green("Runtime ready") + chalk.dim(` (agents: ${agentsDir})`));
        } catch (err) {
          spinner.fail("Failed to bootstrap runtime");
          printError(err instanceof Error ? err.message : String(err));
          process.exit(1);
        }

        // ── ONE-SHOT MODE ─────────────────────────────────────────────────────
        if (intent) {
          await runOnce(client, intent, opts.values, opts.tenant);
          return;
        }

        // ── REPL MODE ─────────────────────────────────────────────────────────
        if (opts.watch) {
          watchAgentsDir(agentsDir, client, provider, model, apiKey);
        }

        printHeader("EvoluteSe Dev REPL");
        printInfo(
          'Type  ' +
            chalk.cyan("<agent.intent> [json]") +
            "  to run an intent,  " +
            chalk.cyan(".exit") +
            "  to quit."
        );
        console.log(chalk.dim('  Example: billing.create_invoice {"amount": 100}\n'));

        const rl = readline.createInterface({
          input: process.stdin,
          output: process.stdout,
          prompt: chalk.magenta("evolutese") + chalk.dim(" › "),
        });

        rl.prompt();

        rl.on("line", async (line) => {
          const trimmed = line.trim();
          if (!trimmed) {
            rl.prompt();
            return;
          }
          if (trimmed === ".exit" || trimmed === "exit" || trimmed === "quit") {
            console.log(chalk.dim("Bye."));
            process.exit(0);
          }

          // Parse "agent.intent {json}" or "agent.intent"
          const spaceIdx = trimmed.indexOf(" ");
          const intentArg = spaceIdx === -1 ? trimmed : trimmed.slice(0, spaceIdx);
          const valuesRaw = spaceIdx === -1 ? "{}" : trimmed.slice(spaceIdx + 1).trim();

          await runOnce(client, intentArg, valuesRaw, opts.tenant);
          rl.prompt();
        });

        rl.on("close", () => {
          console.log(chalk.dim("\nBye."));
          process.exit(0);
        });
      }
    );
}

// ── Helpers ──────────────────────────────────────────────────────────────────

async function runOnce(
  client: EvoluteseClient,
  intent: string,
  valuesRaw: string,
  tenantId: string
): Promise<void> {
  let values: Record<string, unknown> = {};
  try {
    values = JSON.parse(valuesRaw);
  } catch {
    printError(`Invalid JSON for --values: ${valuesRaw}`);
    return;
  }

  const spinner = await createSpinner(`Running ${chalk.cyan(intent)}...`);
  const events: unknown[] = [];

  try {
    const result = await client.stream(
      { tenant_id: tenantId, intent, values: values as Record<string, never> },
      (event) => {
        events.push(event);
        spinner.text = `${chalk.cyan(intent)} — ${chalk.dim(JSON.stringify(event).slice(0, 80))}`;
      }
    );

    spinner.succeed(chalk.green(`Done: ${intent}`));
    console.log("\n" + chalk.bold("Result:"));
    console.log(JSON.stringify(result, null, 2));

    if (events.length > 0) {
      console.log(chalk.dim(`\n${events.length} trace event(s) emitted.`));
    }
  } catch (err) {
    spinner.fail(chalk.red(`Failed: ${intent}`));
    printError(err instanceof Error ? err.message : String(err));
  }
}

function watchAgentsDir(
  agentsDir: string,
  client: EvoluteseClient,
  provider: string | undefined,
  model: string | undefined,
  apiKey: string | undefined
): void {
  if (!fs.existsSync(agentsDir)) return;

  fs.watch(agentsDir, { recursive: true }, (eventType, filename) => {
    if (!filename?.endsWith(".yml") && !filename?.endsWith(".yaml")) return;
    console.log(chalk.dim(`\n[watch] ${filename} changed — reloading agents...`));

    // Reinitialize client with same options
    const freshClient = new EvoluteseClient({ apiKey, provider, model });
    freshClient
      .init()
      .then(() => {
        // Replace the reference used by the REPL
        Object.assign(client, freshClient);
        console.log(chalk.green("✔") + chalk.dim(" Agents reloaded."));
      })
      .catch((err: unknown) => {
        printError(`Reload failed: ${err instanceof Error ? err.message : String(err)}`);
      });
  });

  printInfo(`Watching ${agentsDir} for changes...`);
}
