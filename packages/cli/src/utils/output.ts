import chalk from "chalk";

export type OutputFormat = "pretty" | "json";

/**
 * Print structured data in either human-readable or machine-readable format.
 * --format json makes every command consumable by scripts and AI agents.
 */
export function print(data: unknown, format: OutputFormat = "pretty"): void {
  if (format === "json") {
    console.log(JSON.stringify(data, null, 2));
  }
}

export function printSuccess(message: string, format: OutputFormat = "pretty"): void {
  if (format === "pretty") {
    console.log(chalk.green("✔") + " " + message);
  }
}

export function printError(message: string, format: OutputFormat = "pretty"): void {
  if (format === "pretty") {
    console.error(chalk.red("✗") + " " + message);
  } else {
    console.error(JSON.stringify({ error: message }));
  }
}

export function printWarn(message: string, format: OutputFormat = "pretty"): void {
  if (format === "pretty") {
    console.warn(chalk.yellow("⚠") + " " + message);
  }
}

export function printInfo(message: string, format: OutputFormat = "pretty"): void {
  if (format === "pretty") {
    console.log(chalk.cyan("ℹ") + " " + message);
  }
}

export function printHeader(title: string, format: OutputFormat = "pretty"): void {
  if (format === "pretty") {
    console.log("\n" + chalk.bold.white(title));
    console.log(chalk.dim("─".repeat(title.length)));
  }
}

export function printTable(
  rows: Array<Record<string, string>>,
  format: OutputFormat = "pretty"
): void {
  if (format === "json") {
    console.log(JSON.stringify(rows, null, 2));
    return;
  }

  if (rows.length === 0) {
    console.log(chalk.dim("  (empty)"));
    return;
  }

  const keys = Object.keys(rows[0]);
  const widths = keys.map((k) =>
    Math.max(k.length, ...rows.map((r) => String(r[k] ?? "").length))
  );

  // Header
  const header = keys.map((k, i) => chalk.bold(k.padEnd(widths[i]))).join("  ");
  console.log("  " + header);
  console.log("  " + chalk.dim(widths.map((w) => "─".repeat(w)).join("  ")));

  // Rows
  for (const row of rows) {
    const line = keys.map((k, i) => String(row[k] ?? "").padEnd(widths[i])).join("  ");
    console.log("  " + line);
  }
}

/** Colour-coded status badge: pass / fail / warn */
export function badge(status: "pass" | "fail" | "warn" | "skip"): string {
  const map: Record<string, string> = {
    pass: chalk.bgGreen.black(" PASS "),
    fail: chalk.bgRed.white(" FAIL "),
    warn: chalk.bgYellow.black(" WARN "),
    skip: chalk.bgGray.white(" SKIP "),
  };
  return map[status] ?? status;
}
