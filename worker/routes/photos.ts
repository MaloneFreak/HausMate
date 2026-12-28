import { Hono } from 'hono'
import { ApiError, findRow, newId, now, type App } from '../http'

/** The app shrinks photos to about 150 KB. D1 itself stops at 2 MB per row. */
export const MAX_PHOTO_BYTES = 600_000

/** Trust the file, not its name: only real JPEG, PNG and WebP images are stored. */
function sniff(bytes: Uint8Array) {
  const starts = (at: number, ...values: number[]) => values.every((value, i) => bytes[at + i] === value)
  if (starts(0, 0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png'
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'
  throw new ApiError('invalid')
}

export function photoRoutes() {
  const app = new Hono<App>()

  app.post('/photos', async (c) => {
    const data = await c.req.arrayBuffer()
    if (data.byteLength > MAX_PHOTO_BYTES) throw new ApiError('photo_too_big', 413)
    const mime = sniff(new Uint8Array(data))
    const id = newId()
    await c.env.DB
      .prepare('INSERT INTO photos (id, house_id, member_id, mime, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, c.get('house').id, c.get('me').id, mime, data, now())
      .run()
    return c.json({ id })
  })

  app.get('/photos/:id', async (c) => {
    const photo = await findRow<{ mime: string; bytes: number[] | Uint8Array }>(c, 'photos', c.req.param('id'))
    return c.body(new Uint8Array(photo.bytes).buffer, 200, {
      'Content-Type': photo.mime,
      'Cache-Control': 'private, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
    })
  })

  return app
}
