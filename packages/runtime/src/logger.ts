/**
 * Simple console-based logger for the runtime package
 * Replaces winston dependency with lightweight implementation
 */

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
  private formatMessage(level: string, message: string, meta?: LogMeta): string {
    const timestamp = new Date().toISOString();
    const metaStr = meta ? ` ${JSON.stringify(meta)}` : '';
    return `[${timestamp}] ${level.toUpperCase()}: ${message}${metaStr}`;
  }

  info(message: string, meta?: LogMeta): void {
    console.log(this.formatMessage('info', message, meta));
  }

  warn(message: string, meta?: LogMeta): void {
    console.warn(this.formatMessage('warn', message, meta));
  }

  error(message: string, meta?: LogMeta): void {
    console.error(this.formatMessage('error', message, meta));
  }

  debug(message: string, meta?: LogMeta): void {
    // FORCE DEBUG for user request
    // eslint-disable-next-line no-constant-condition
    if (true || typeof process !== 'undefined' && (process.env?.NODE_ENV === 'development' || process.env?.DEBUG)) {
      console.debug(this.formatMessage('debug', message, meta));
    }
  }
}

// Create default logger instance
const logger = new ConsoleLogger();

// Export both the logger instance and the log function for compatibility
export default logger;

// Compatibility function for existing code that uses log(tenantId, message, meta)
export function log(tenantId: string, message: string, meta?: LogMeta): void {
  logger.info(`[${tenantId}] ${message}`, meta);
}
