export class CliError extends Error {
  constructor(message, hint) {
    super(message);
    this.name = new.target.name;
    this.hint = hint;
  }
}

export class ArgumentError extends CliError {}
export class CommandExecutionError extends CliError {}
