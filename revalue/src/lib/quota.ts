// How long to leave a Gemini model alone after a 429 (quota) error. A daily quota resets at midnight
// Pacific, so an hour is a cheap recheck; a per-minute limit says how many seconds to wait.
export function quotaWaitMs(message: string) {
  if (/PerDay/i.test(message)) return 60 * 60_000;
  const s = Number(/retry in (\d+(?:\.\d+)?)s/i.exec(message)?.[1] ?? /retryDelay\W+(\d+)s/.exec(message)?.[1]);
  return Number.isFinite(s) && s > 0 ? Math.ceil(s) * 1000 : 60_000;
}
