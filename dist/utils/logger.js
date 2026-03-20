import chalk from "chalk";
import { inspect } from "node:util";
const LOG_LEVELS = {
    debug: 10,
    info: 20,
    success: 25,
    warn: 30,
    error: 40,
};
const LEVEL_COLORS = {
    debug: chalk.gray,
    info: chalk.blue,
    success: chalk.green,
    warn: chalk.yellow,
    error: chalk.red,
};
const LEVEL_WRITERS = {
    debug: (...args) => getWriter("debug")(...args),
    info: (...args) => getWriter("info")(...args),
    success: (...args) => getWriter("success")(...args),
    warn: (...args) => getWriter("warn")(...args),
    error: (...args) => getWriter("error")(...args),
};
const GLOBAL_LEVEL = resolveLogLevel(process.env.GREMBEL_LOG_LEVEL ?? process.env.LOG_LEVEL ?? "info");
export let forceStdErrMode = false;
export function _setForceStdErrMode(value) {
    forceStdErrMode = value;
}
function getWriter(level) {
    if (forceStdErrMode) {
        return console.error;
    }
    switch (level) {
        case "debug":
        case "info":
        case "success":
            return console.log;
        case "warn":
            return console.warn;
        case "error":
            return console.error;
    }
}
/**
 * Public log function for quick one-off logs without creating a scoped logger.
 */
export function log(level, ...args) {
    writeLog(level, GLOBAL_LEVEL, undefined, args);
}
/**
 * Creates a scoped logger instance. Child loggers inherit the current level unless overridden.
 */
export function createLogger(scope, level = GLOBAL_LEVEL) {
    const write = (targetLevel) => (...args) => writeLog(targetLevel, level, scope, args);
    return {
        level,
        debug: write("debug"),
        info: write("info"),
        success: write("success"),
        warn: write("warn"),
        error: write("error"),
        child(childScope, levelOverride) {
            const nextScope = scope ? `${scope}:${childScope}` : childScope;
            return createLogger(nextScope, levelOverride ?? level);
        },
    };
}
const defaultLogger = createLogger();
export default defaultLogger;
export { LOG_LEVELS };
function writeLog(level, threshold, scope, args) {
    if (LOG_LEVELS[level] < LOG_LEVELS[threshold]) {
        return;
    }
    const prefix = LEVEL_COLORS[level](`[${level.toUpperCase()}]`);
    const scopeLabel = scope ? chalk.magenta(`[${scope}]`) : undefined;
    const timestamp = chalk.dim(new Date().toISOString());
    const writer = LEVEL_WRITERS[level];
    const formatter = LEVEL_COLORS[level];
    const formattedArgs = args.map((value) => formatter(formatValue(value)));
    const header = [timestamp, prefix, scopeLabel].filter(Boolean);
    writer(...header, ...formattedArgs);
}
function resolveLogLevel(raw) {
    const normalized = raw.toLowerCase();
    if (normalized in LOG_LEVELS) {
        return normalized;
    }
    return "info";
}
function formatValue(value) {
    if (typeof value === "string") {
        return value;
    }
    if (value instanceof Error) {
        return value.stack ?? `${value.name}: ${value.message}`;
    }
    return inspect(value, {
        depth: 5,
        breakLength: 80,
        compact: false,
        colors: chalk.level > 0,
    });
}
//# sourceMappingURL=logger.js.map