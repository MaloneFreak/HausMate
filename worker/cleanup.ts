export const PHOTO_DAYS = 30
const EVENT_DAYS = 90

/** Photos show the inside of someone's home, so they do not stay longer than they are useful. */
export async function cleanUp(db: D1Database, at = Date.now()) {
  const daysAgo = (days: number) => new Date(at - days * 86_400_000).toISOString()
  await db.batch([
    db.prepare('UPDATE completions SET photo_id = NULL WHERE photo_id IN (SELECT id FROM photos WHERE created_at < ?)').bind(daysAgo(PHOTO_DAYS)),
    db.prepare('DELETE FROM photos WHERE created_at < ?').bind(daysAgo(PHOTO_DAYS)),
    db.prepare('DELETE FROM device_codes WHERE expires_at < ?').bind(daysAgo(0)),
    db.prepare('DELETE FROM events WHERE created_at < ?').bind(daysAgo(EVENT_DAYS)),
  ])
}
