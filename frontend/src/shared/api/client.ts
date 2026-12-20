import { currentLanguage } from '@/shared/i18n'

export type ApiMessage = { message: string }
export type ApiValidationIssue = { loc: (string | number)[]; type: string }

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errors: ApiValidationIssue[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/v1${path}`, { credentials: 'same-origin', ...init, headers: { 'Content-Type': 'application/json', 'Accept-Language': currentLanguage(), ...init?.headers } })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    const fallback = response.status === 422
      ? currentLanguage() === 'ru' ? 'Проверьте данные формы' : 'Check the form data'
      : currentLanguage() === 'ru' ? `Ошибка ${response.status}` : `Error ${response.status}`
    const detail = typeof body?.detail === 'string'
      ? body.detail
      : Array.isArray(body?.detail)
        ? fallback
        : fallback
    const issues = Array.isArray(body?.errors)
      ? body.errors
      : Array.isArray(body?.detail)
        ? body.detail.map((item: { loc?: (string | number)[]; type?: string }) => ({ loc: item.loc || [], type: item.type || 'invalid' }))
        : []
    throw new ApiError(detail, response.status, issues)
  }
  return response.json() as Promise<T>
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function mutate<T>(path: string, csrf: string, data: object, method = 'POST'): Promise<T> {
  return api<T>(path, { method, body: JSON.stringify({ ...data, csrf }) })
}
