export const SEARCH_INTERVAL_SECONDS = 30

export function searchClock(start, now) {
  const seconds = Math.max(0, Math.floor((now - start) / 1000))
  return {
    remaining: SEARCH_INTERVAL_SECONDS - seconds % SEARCH_INTERVAL_SECONDS,
    cycles: Math.floor(seconds / SEARCH_INTERVAL_SECONDS),
  }
}
