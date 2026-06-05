export interface LogMeta {
  [key: string]: any;
}

export interface Logger {
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  debug(message: string, meta?: LogMeta): void;
}

class ConsoleLogger implements Logger {
  constructor(private readonly context?: string) {}

  private fmt(level: string, message: string, meta?: LogMeta): string {
    const ts = new Date().toISOString();
    const ctx = this.context ? ` [${this.context}]` : '';
    const m = meta ? ` ${JSON.stringify(meta)}` : '';
    return `[${ts}] ${level.toUpperCase()}:${ctx} ${message}${m}`;
  }

  info(message: string, meta?: LogMeta)  { console.log(this.fmt('info', message, meta)); }
  warn(message: string, meta?: LogMeta)  { console.warn(this.fmt('warn', message, meta)); }
  error(message: string, meta?: LogMeta) { console.error(this.fmt('error', message, meta)); }
  debug(message: string, meta?: LogMeta) {
    if (typeof process !== 'undefined' && process.env?.DEBUG) {
      console.debug(this.fmt('debug', message, meta));
    }
  }
}

// ── Injectable factory (SLF4J-style binding) ──────────────────────────────────

export type LoggerFactory = (context: string) => Logger;

let _factory: LoggerFactory = (ctx) => new ConsoleLogger(ctx);

/**
 * Override the logger backend for the entire runtime.
 * Call this at app startup before any agents boot.
 *
 * @example
 * // evolutesys — bind to pino
 * setLoggerFactory(ctx => pinoRoot.child({ context: ctx }));
 */
export function setLoggerFactory(factory: LoggerFactory): void {
  _factory = factory;
}

export function getLogger(context: string): Logger {
  return _factory(context);
}

// ── Delegating singleton (backwards-compat: existing code uses `logger.info()`)

class DelegatingLogger implements Logger {
  private get impl() { return _factory(''); }
  info(message: string, meta?: LogMeta)  { this.impl.info(message, meta); }
  warn(message: string, meta?: LogMeta)  { this.impl.warn(message, meta); }
  error(message: string, meta?: LogMeta) { this.impl.error(message, meta); }
  debug(message: string, meta?: LogMeta) { this.impl.debug(message, meta); }
}

const logger = new DelegatingLogger();
export default logger;

export function log(tenantId: string, message: string, meta?: LogMeta): void {
  getLogger(tenantId).info(message, meta);
}
