import { exit } from "node:process";
import { getRegistry } from "./registry.js";

export function parseArgs(argv, definitions) {
  const result = {};
  let index = 0;
  while (index < argv.length) {
    const value = argv[index];
    if (!value.startsWith("--")) {
      throw new Error(`Unexpected argument: ${value}`);
    }
    const name = value.slice(2);
    const definition = definitions.find((item) => item.name === name);
    if (!definition) throw new Error(`Unknown argument: --${name}`);
    if (definition.type === "boolean" || definition.type === "bool") {
      result[name] = true;
      index += 1;
      continue;
    }
    const next = argv[index + 1];
    if (next === undefined || next.startsWith("--")) {
      result[name] = true;
      index += 1;
      continue;
    }
    result[name] = next;
    index += 2;
  }
  for (const definition of definitions) {
    if (result[definition.name] === undefined && definition.default !== undefined) {
      result[definition.name] = definition.default;
    }
  }
  return result;
}

export async function runCommand(entryUrl = "") {
  const registry = getRegistry();
  const commandName = new URL(entryUrl || import.meta.url).pathname
    .split("/")
    .pop()
    ?.replace(/\.js$/, "");
  const command = [...registry.values()].find(
    (item) => item.name === commandName,
  );
  if (!command) {
    throw new Error(`This file is not a command entry: ${commandName}`);
  }
  if (command.browser !== false) {
    throw new Error(`Command ${commandName} requires a browser session and was removed`);
  }
  const args = parseArgs(process.argv.slice(2), command.args);
  try {
    const result = await command.func(args);
    const rows = Array.isArray(result) ? result : [result];
    process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
  } catch (error) {
    console.error(error?.message || String(error));
    if (error?.hint) console.error(`Hint: ${error.hint}`);
    exit(error?.exitCode || 1);
  }
}
