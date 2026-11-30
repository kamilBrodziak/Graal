// @ts-check
// When ↻ Sync runs by itself (Settings › Sync): pure, so it's unit tested (sync.js imports the app).

/** How often Sync runs by itself (Settings › Sync). */
export const SYNC_EVERY = { manual: 0, week: 7, month: 30 };

/** Sync is due by itself: an automatic setting and the last sync longer ago than it. @param {any} s settings */
export function syncDue(s, now = Date.now()) {
  const days = SYNC_EVERY[s.syncEvery] || 0;
  if (!days) return false;
  const last = Date.parse(s.lastSync || "") || 0;
  return now - last >= days * 864e5;
}
