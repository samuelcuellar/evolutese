import path from "path";
import { Command } from "commander";
import { AgentValidator, loadYamlFile } from "@evolutese/agent-catalog";
import { loadEnv } from "../utils/loader.js";
import {
  OutputFormat,
  print,
  printSuccess,
  printError,
  printHeader,
} from "../utils/output.js";

export function registerValidateCommand(program: Command): void {
  program
    .command("validate <file>")
    .description("Validate an agent YAML definition against the runtime schema")
    .option("--format <format>", "Output format: pretty | json", "pretty")
    .action(async (file: string, opts: { format: string }) => {
      await loadEnv();
      const format = opts.format as OutputFormat;
      const absolutePath = path.resolve(file);

      if (format === "pretty") {
        printHeader(`Validating ${path.basename(absolutePath)}`);
      }

      try {
        const definition = await loadYamlFile(absolutePath);
        const validator = new AgentValidator();
        validator.validate(definition as never, absolutePath);

        if (format === "json") {
          print({ valid: true, file: absolutePath, errors: [] }, "json");
        } else {
          printSuccess(
            `Agent '${(definition as { name?: string }).name ?? absolutePath}' is valid`,
            format
          );
        }
        process.exit(0);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        if (format === "json") {
          print({ valid: false, file: absolutePath, errors: [{ message }] }, "json");
        } else {
          printError(`Validation failed: ${message}`, format);
        }
        process.exit(1);
      }
    });
}
