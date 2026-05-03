import type { AzureCredentials, DiscoveryStatus, NHI, RotationResult } from '../types'

const BASE = '/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  })
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`API ${res.status}: ${text}`)
  }
  return res.json() as Promise<T>
}

// ── Discovery ────────────────────────────────────────────────────────────────

export function connectTenant(creds: AzureCredentials): Promise<{ session_id: string }> {
  return request('/connect', { method: 'POST', body: JSON.stringify(creds) })
}

export function startDiscovery(creds: AzureCredentials): Promise<{ session_id: string }> {
  return request('/discover', { method: 'POST', body: JSON.stringify(creds) })
}

export function getDiscoveryStatus(sessionId: string): Promise<DiscoveryStatus> {
  return request(`/discover/${sessionId}/status`)
}

export function getDiscoveryResults(sessionId: string): Promise<{ nhis: NHI[] }> {
  return request(`/discover/${sessionId}/results`)
}

// ── Rotation ─────────────────────────────────────────────────────────────────

export function rotateSingle(
  sessionId: string,
  nhiId: string,
  dryRun = false,
  nhi?: import('../types').NHI,
): Promise<RotationResult> {
  return request(`/rotate/${sessionId}/${nhiId}`, {
    method: 'POST',
    body: JSON.stringify({ dry_run: dryRun, nhi }),
  })
}

export function bulkRotate(
  sessionId: string,
  nhiIds: string[],
  creds: AzureCredentials,
  dryRun = false,
  nhis?: import('../types').NHI[],
): Promise<{ message: string }> {
  return request(`/bulk-rotate/${sessionId}`, {
    method: 'POST',
    body: JSON.stringify({ nhi_ids: nhiIds, credentials: creds, dry_run: dryRun, nhis }),
  })
}
