export type LogLevel = "debug" | "info" | "success" | "warn" | "error";
export interface Logger {
    debug: (...args: unknown[]) => void;
    info: (...args: unknown[]) => void;
    success: (...args: unknown[]) => void;
    warn: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
    child: (scope: string, levelOverride?: LogLevel) => Logger;
    level: LogLevel;
}
declare const LOG_LEVELS: Record<LogLevel, number>;
export declare let forceStdErrMode: boolean;
export declare function _setForceStdErrMode(value: boolean): void;
/**
 * Public log function for quick one-off logs without creating a scoped logger.
 */
export declare function log(level: LogLevel, ...args: unknown[]): void;
/**
 * Creates a scoped logger instance. Child loggers inherit the current level unless overridden.
 */
export declare function createLogger(scope?: string, level?: LogLevel): Logger;
declare const defaultLogger: Logger;
export default defaultLogger;
export { LOG_LEVELS };
//# sourceMappingURL=logger.d.ts.map