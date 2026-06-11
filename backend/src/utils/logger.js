/**
 * Tiny scoped logger. No dependency — just timestamped, prefixed console output.
 * Swap for pino/winston in production if you want structured logs.
 */
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const THRESHOLD = LEVELS[process.env.LOG_LEVEL] ?? (process.env.NODE_ENV === 'production' ? LEVELS.info : LEVELS.debug);

function emit(level, scope, args) {
  if (LEVELS[level] < THRESHOLD) return;
  const tag = `[${scope}]`;
  const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  fn(tag, ...args);
}

function makeScope(scope) {
  return {
    debug: (...args) => emit('debug', scope, args),
    info: (...args) => emit('info', scope, args),
    warn: (...args) => emit('warn', scope, args),
    error: (...args) => emit('error', scope, args),
    scope: (child) => makeScope(`${scope}:${child}`),
  };
}

const logger = {
  ...makeScope('app'),
  scope: makeScope,
};

export default logger;
