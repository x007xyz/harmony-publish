export const Strategy = Object.freeze({
  PUBLIC: "public",
  LOCAL: "local",
  COOKIE: "cookie",
  INTERCEPT: "intercept",
  UI: "ui",
});

const registry = new Map();

export function cli(options) {
  if (!options?.site) throw new Error("Command is missing site");
  if (!options?.name) throw new Error("Command is missing name");
  if (options.access !== "read" && options.access !== "write") {
    throw new Error(`Command ${options.site}/${options.name} must declare access: 'read' | 'write'`);
  }
  registry.set(`${options.site}/${options.name}`, { ...options, args: options.args ?? [] });
}

export function getRegistry() {
  return registry;
}
