import { useState, useCallback, useEffect, useRef } from 'react'
import toast from 'react-hot-toast'
import type { NHI, AzureCredentials, DiscoveryStatus, DiscoveryCacheEntry } from './types'
import { MOCK_NHIS } from './data/mockData'
import { connectTenant, startDiscovery, getDiscoveryStatus, getDiscoveryResults } from './services/api'
import { Navbar } from './components/Navbar'
import { AuthForm } from './components/AuthForm'
import { Dashboard } from './components/Dashboard'
import { NHIInventory } from './components/NHIInventory'
import { RotationCenter } from './components/RotationCenter'

export type Tab = 'connect' | 'dashboard' | 'inventory' | 'rotation'

// ── Discovery cache helpers ──────────────────────────────────────────────────
const DISCOVERY_CACHE_KEY = 'oasis_discovery_cache'
const SAVED_TENANTS_KEY   = 'oasis_saved_tenants'

function saveDiscoveryCache(tenantId: string | null, nhis: NHI[]) {
  if (!tenantId) return
  // Only persist if a saved tenant with this tenant_id exists
  const saved: { tenant_id: string }[] = JSON.parse(localStorage.getItem(SAVED_TENANTS_KEY) ?? '[]')
  if (!saved.some(t => t.tenant_id === tenantId)) return
  const cache: Record<string, DiscoveryCacheEntry> = JSON.parse(localStorage.getItem(DISCOVERY_CACHE_KEY) ?? '{}')
  cache[tenantId] = { nhis, discoveredAt: new Date().toISOString() }
  localStorage.setItem(DISCOVERY_CACHE_KEY, JSON.stringify(cache))
}

function loadDiscoveryCacheMeta(): Record<string, { discoveredAt: string; nhiCount: number }> {
  try {
    const cache: Record<string, DiscoveryCacheEntry> = JSON.parse(localStorage.getItem(DISCOVERY_CACHE_KEY) ?? '{}')
    return Object.fromEntries(
      Object.entries(cache).map(([tenantId, entry]) => [
        tenantId,
        { discoveredAt: entry.discoveredAt, nhiCount: entry.nhis.length },
      ])
    )
  } catch {
    return {}
  }
}

function loadCachedNHIs(tenantId: string): NHI[] {
  try {
    const cache: Record<string, DiscoveryCacheEntry> = JSON.parse(localStorage.getItem(DISCOVERY_CACHE_KEY) ?? '{}')
    return cache[tenantId]?.nhis ?? []
  } catch {
    return []
  }
}

export default function App() {
  const [tab, setTab] = useState<Tab>('connect')
  const [nhis, setNHIs] = useState<NHI[]>([])
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [creds, setCreds] = useState<AzureCredentials | null>(null)
  const [discovering, setDiscovering] = useState(false)
  const [discStatus, setDiscStatus] = useState<DiscoveryStatus | null>(null)
  const [demoMode, setDemoMode] = useState(false)
  const [discoveryCacheMeta, setDiscoveryCacheMeta] = useState(() => loadDiscoveryCacheMeta())
  const currentTenantIdRef = useRef<string | null>(null)

  // ── Poll discovery status ─────────────────────────────────────────────────
  useEffect(() => {
    if (!sessionId || !discovering) return

    const interval = setInterval(async () => {
      try {
        const status = await getDiscoveryStatus(sessionId)
        setDiscStatus(status)

        if (status.status === 'completed') {
          clearInterval(interval)
          const result = await getDiscoveryResults(sessionId)
          setNHIs(result.nhis)
          saveDiscoveryCache(currentTenantIdRef.current, result.nhis)
          setDiscoveryCacheMeta(loadDiscoveryCacheMeta())
          setDiscovering(false)
          toast.success(`Discovery complete — ${result.nhis.length} NHIs found`)
          setTab('dashboard')
        } else if (status.status === 'failed') {
          clearInterval(interval)
          setDiscovering(false)
          toast.error(`Discovery failed: ${status.message}`)
        }
      } catch {
        clearInterval(interval)
        setDiscovering(false)
        toast.error('Lost connection to backend')
      }
    }, 1500)

    return () => clearInterval(interval)
  }, [sessionId, discovering])

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleLoadCached = useCallback((tenantId: string) => {
    const nhis = loadCachedNHIs(tenantId)
    if (nhis.length === 0) {
      toast.error('No cached data found for this tenant')
      return
    }
    setNHIs(nhis)
    setTab('dashboard')
    toast.success(`Loaded ${nhis.length} NHIs from previous discovery`)
  }, [])

  const handleConnectWithCache = useCallback(async (credentials: AzureCredentials) => {
    const cachedNHIs = loadCachedNHIs(credentials.tenant_id)
    if (cachedNHIs.length === 0) {
      toast.error('No cached data found for this tenant')
      return
    }
    try {
      const { session_id } = await connectTenant(credentials)
      setCreds(credentials)
      setSessionId(session_id)
      setNHIs(cachedNHIs)
      setTab('dashboard')
      toast.success(`Connected — loaded ${cachedNHIs.length} NHIs from cache`)
    } catch (err: unknown) {
      toast.error(`Failed to connect: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [])

  const handleConnect = useCallback(async (credentials: AzureCredentials) => {
    currentTenantIdRef.current = credentials.tenant_id
    setCreds(credentials)
    setDiscovering(true)
    setDiscStatus(null)
    try {
      const { session_id } = await startDiscovery(credentials)
      setSessionId(session_id)
      toast('Discovery started…', { icon: '🔍' })
    } catch (err: unknown) {
      setDiscovering(false)
      toast.error(`Failed to start discovery: ${err instanceof Error ? err.message : String(err)}`)
    }
  }, [])

  const handleLoadDemo = useCallback(() => {
    setNHIs(MOCK_NHIS)
    setDemoMode(true)
    setTab('dashboard')
    toast.success('Demo data loaded — 9 sample NHIs')
  }, [])

  return (
    <div className="min-h-screen bg-navy-950 text-slate-900">
      <Navbar
        tab={tab}
        onTabChange={setTab}
        nhiCount={nhis.length}
        hasData={nhis.length > 0}
        demoMode={demoMode}
      />

      <main className="max-w-screen-2xl mx-auto px-4 py-6">
        {tab === 'connect' && (
          <AuthForm
            onConnect={handleConnect}
            onConnectWithCache={handleConnectWithCache}
            onLoadDemo={handleLoadDemo}
            discovering={discovering}
            status={discStatus}
            discoveryCacheMeta={discoveryCacheMeta}
            onLoadCached={handleLoadCached}
          />
        )}
        {tab === 'dashboard' && <Dashboard nhis={nhis} onTabChange={setTab} />}
        {tab === 'inventory' && (
          <NHIInventory nhis={nhis} sessionId={sessionId} creds={creds} />
        )}
        {tab === 'rotation' && (
          <RotationCenter nhis={nhis} sessionId={sessionId} creds={creds} />
        )}
      </main>
    </div>
  )
}
