const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };

const level = LEVELS[process.env.LOG_LEVEL?.toLowerCase()] ?? LEVELS.info;

function timestamp() {
  return new Date().toISOString();
}

function format(lvl, msg, meta) {
  const base = `[${timestamp()}] [${lvl.toUpperCase()}] ${msg}`;
  if (meta !== undefined) {
    return `${base} ${typeof meta === "string" ? meta : JSON.stringify(meta)}`;
  }
  return base;
}

const logger = {
  debug(msg, meta) {
    if (level <= LEVELS.debug) console.debug(format("debug", msg, meta));
  },
  info(msg, meta) {
    if (level <= LEVELS.info) console.log(format("info", msg, meta));
  },
  warn(msg, meta) {
    if (level <= LEVELS.warn) console.warn(format("warn", msg, meta));
  },
  error(msg, meta) {
    if (level <= LEVELS.error) console.error(format("error", msg, meta));
  },
};

module.exports = logger;
