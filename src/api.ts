import type { ErrorCode } from '../shared/types'

/** How the app reaches the API. The browser demo swaps this for one without a server. */
export interface Transport {
  origin: string
  send(method: string, path: string, body?: unknown): Promise<Response>
  photoUrl(id: string): string | Promise<string>
}

const network: Transport = {
  origin: location.origin,
  send: (method, path, body) =>
    fetch('/api' + path, {
      method,
      body: body === undefined ? undefined : body instanceof Blob ? body : JSON.stringify(body),
      headers: body instanceof Blob ? { 'Content-Type': body.type } : { 'Content-Type': 'application/json' },
    }),
  photoUrl: (id) => '/api/photos/' + id,
}

export let transport = network
export const setTransport = (next: Transport) => { transport = next }

export class Refused extends Error {
  constructor(readonly code: ErrorCode | 'offline') {
    super(code)
  }
}

/** Calls the API. Throws `Refused` with a code the app can put into words. */
export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await transport.send(method, path, body)
  } catch {
    throw new Refused('offline')
  }
  const answer = await response.json().catch(() => null) as (T & { error?: ErrorCode }) | null
  if (!response.ok || !answer) throw new Refused(answer?.error ?? 'server')
  return answer
}
