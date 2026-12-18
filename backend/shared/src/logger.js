const ts = () => new Date().toISOString();

export function createLogger(service) {
  const fmt = (level, args) => [`${ts()} [${service}] ${level}`, ...args];
  return {
    info: (...a) => console.log(...fmt('INFO ', a)),
    warn: (...a) => console.warn(...fmt('WARN ', a)),
    error: (...a) => console.error(...fmt('ERROR', a)),
  };
}
