export function chromiumArgs(...args) {
  if (process.env.PLAYWRIGHT_MESA === 'true') {
    return [...args, '--use-angle=gl', '--ignore-gpu-blocklist']
  }
  return args
}
