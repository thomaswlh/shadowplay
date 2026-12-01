import type { Connect } from 'vite'

export interface DirectorMiddlewareOptions {
  ttlMs?: number
  maxSessions?: number
  bodyLimitBytes?: number
  maxImages?: number
  maxImageBytes?: number
  maxContextBytes?: number
  fetchImpl?: typeof fetch
  now?: () => number
}

export type DirectorMiddleware = Connect.NextHandleFunction & {
  dispose(): void
}

export function createDirectorMiddleware(options?: DirectorMiddlewareOptions): DirectorMiddleware
