import { currentLanguage } from '@/shared/i18n'

export type ApiMessage = { message: string }

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, { credentials: 'same-origin', ...init, headers: { 'Content-Type': 'application/json', 'Accept-Language': currentLanguage(), ...init?.headers } })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const fallback = currentLanguage() === 'ru' ? `Ошибка ${response.status}` : `Error ${response.status}`
    throw new Error(typeof body?.detail === 'string' ? body.detail : fallback)
  }
  return response.json() as Promise<T>
}

export function mutate<T>(path: string, csrf: string, data: object, method = 'POST'): Promise<T> {
  return api<T>(path, { method, body: JSON.stringify({ ...data, csrf }) })
}
