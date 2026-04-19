#!/usr/bin/env node
import { Command } from "commander";
import { createRequire } from "module";
import { registerDevCommand } from "./commands/dev.js";
import { registerDoctorCommand } from "./commands/doctor.js";
import { registerValidateCommand } from "./commands/validate.js";
import { registerInitCommand } from "./commands/init.js";
import { registerAgentCommand } from "./commands/agent.js";

const require = createRequire(import.meta.url);
const { version } = require("../package.json") as { version: string };

const program = new Command();

program
  .name("evolutese")
  .description("Evolutese CLI — runtime lifecycle tooling for developers")
  .version(version);

registerInitCommand(program);
registerAgentCommand(program);
registerDevCommand(program);
registerDoctorCommand(program);
registerValidateCommand(program);

program.parseAsync(process.argv).catch((err: unknown) => {
  const msg = err instanceof Error ? err.message : String(err);
  process.stderr.write(`\nError: ${msg}\n`);
  process.exit(1);
});
