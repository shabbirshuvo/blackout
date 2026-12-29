export class ApiError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code }
}

/** `status` is 0 when there is no connection. */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let answer: Response
  try {
    answer = await fetch(`/api${path}`, {
      method, signal: AbortSignal.timeout(10_000),
      headers: { 'X-Requested-With': 'blackout', ...(body !== undefined && { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch { throw new ApiError(0, 'offline') }
  const json = answer.headers.get('content-type')?.includes('json')
  if (!answer.ok) throw new ApiError(json ? answer.status : 0, json ? String((await answer.json()).detail) : 'offline')
  if (answer.status === 204) return undefined as T
  if (!json) throw new ApiError(0, 'offline')
  return (await answer.json()) as T
}
