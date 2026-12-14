import { redactSecrets } from './redaction.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LOG_LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export interface LogContext {
  correlationId?: string;
  tenantId?: string;
  actorId?: string;
  [key: string]: unknown;
}

export type LogSink = (line: string) => void;

export interface LoggerOptions {
  service: string;
  level?: LogLevel;
  context?: LogContext;
  sink?: LogSink;
}

export interface Logger {
  child(bindings: LogContext): Logger;
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
}

const defaultSink: LogSink = (line: string) => {
  process.stdout.write(`${line}\n`);
};

class StructuredLogger implements Logger {
  private readonly service: string;
  private readonly level: LogLevel;
  private readonly context: LogContext;
  private readonly sink: LogSink;

  constructor(options: LoggerOptions) {
    this.service = options.service;
    this.level = options.level ?? 'info';
    this.context = options.context ? { ...options.context } : {};
    this.sink = options.sink ?? defaultSink;
  }

  child(bindings: LogContext): Logger {
    return new StructuredLogger({
      service: this.service,
      level: this.level,
      context: { ...this.context, ...bindings },
      sink: this.sink,
    });
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.write('debug', message, meta);
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.write('info', message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.write('warn', message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.write('error', message, meta);
  }

  private write(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
    if (LOG_LEVEL_WEIGHT[level] < LOG_LEVEL_WEIGHT[this.level]) {
      return;
    }

    const redactedContext = redactSecrets(this.context);
    const redactedMeta = meta ? redactSecrets(meta) : {};

    const entry: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      service: this.service,
      ...redactedContext,
      ...redactedMeta,
      message,
    };

    this.sink(JSON.stringify(entry));
  }
}

export function createLogger(options: LoggerOptions): Logger {
  return new StructuredLogger(options);
}
