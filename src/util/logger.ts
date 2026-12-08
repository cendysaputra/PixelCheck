export type LogLevel = "silent" | "error" | "warn" | "info" | "debug";

const ORDER: Record<LogLevel, number> = { silent: 0, error: 1, warn: 2, info: 3, debug: 4 };

export interface Logger {
  level: LogLevel;
  error(message: string): void;
  warn(message: string): void;
  info(message: string): void;
  debug(message: string): void;
}

export interface LoggerOptions {
  level?: LogLevel;
  write?: (line: string) => void;
}

export function createLogger(options: LoggerOptions = {}): Logger {
  const write = options.write ?? ((line: string) => process.stderr.write(line + "\n"));
  const logger: Logger = {
    level: options.level ?? "info",
    error: (m) => emit("error", m),
    warn: (m) => emit("warn", m),
    info: (m) => emit("info", m),
    debug: (m) => emit("debug", m),
  };
  function emit(level: Exclude<LogLevel, "silent">, message: string) {
    if (ORDER[level] > ORDER[logger.level]) return;
    const prefix = level === "info" ? "" : `[${level}] `;
    write(prefix + message);
  }
  return logger;
}

export const silentLogger: Logger = createLogger({ level: "silent", write: () => {} });
