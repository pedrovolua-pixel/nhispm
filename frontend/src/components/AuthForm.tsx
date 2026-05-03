import { useState, useEffect, useRef } from 'react'
import type { AzureCredentials, DiscoveryStatus } from '../types'
import { Eye, EyeOff, Plug, FlaskConical, ChevronRight, BookmarkPlus, Bookmark, Trash2, X, Database } from 'lucide-react'
import clsx from 'clsx'

interface Props {
  onConnect: (creds: AzureCredentials) => void
  onConnectWithCache?: (creds: AzureCredentials) => void
  onLoadDemo: () => void
  discovering: boolean
  status: DiscoveryStatus | null
  discoveryCacheMeta?: Record<string, { discoveredAt: string; nhiCount: number }>
  onLoadCached?: (tenantId: string) => void
}

const FIELD_LABELS: { key: keyof AzureCredentials; label: string; placeholder: string; secret?: boolean }[] = [
  { key: 'tenant_id',       label: 'Tenant ID',        placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' },
  { key: 'subscription_id', label: 'Subscription ID',  placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' },
  { key: 'client_id',       label: 'Client ID',        placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' },
  { key: 'client_secret',   label: 'Client Secret',    placeholder: '••••••••••••••••••••••', secret: true },
]

const STORAGE_KEY = 'oasis_saved_tenants'

interface SavedTenant {
  id: string
  name: string
  tenant_id: string
  subscription_id: string
  client_id: string
}

function loadSavedTenants(): SavedTenant[] {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
  } catch {
    return []
  }
}

function persistTenants(tenants: SavedTenant[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tenants))
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 60) return minutes <= 1 ? 'just now' : `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  return `${days}d ago`
}

export function AuthForm({ onConnect, onConnectWithCache, onLoadDemo, discovering, status, discoveryCacheMeta, onLoadCached }: Props) {
  const [form, setForm] = useState<AzureCredentials>({
    tenant_id: '',
    subscription_id: '',
    client_id: '',
    client_secret: '',
  })
  const [showSecret, setShowSecret] = useState(false)
  const [savedTenants, setSavedTenants] = useState<SavedTenant[]>(loadSavedTenants)
  const [saveName, setSaveName] = useState('')
  const [showSaveInput, setShowSaveInput] = useState(false)

  const spLogRef = useRef<HTMLDivElement>(null)
  const spLog = status?.sp_log ?? []
  const showSpLog = !!status && status.progress >= 50 && status.progress < 70
  useEffect(() => {
    if (showSpLog && spLogRef.current) {
      spLogRef.current.scrollTop = spLogRef.current.scrollHeight
    }
  }, [spLog.length, showSpLog])

  const handleSaveTenant = () => {
    const name = saveName.trim()
    if (!name) return
    const entry: SavedTenant = {
      id: crypto.randomUUID(),
      name,
      tenant_id: form.tenant_id,
      subscription_id: form.subscription_id,
      client_id: form.client_id,
    }
    const updated = [...savedTenants, entry]
    setSavedTenants(updated)
    persistTenants(updated)
    setSaveName('')
    setShowSaveInput(false)
  }

  const handleLoadTenant = (t: SavedTenant) => {
    setForm(prev => ({
      ...prev,
      tenant_id: t.tenant_id,
      subscription_id: t.subscription_id,
      client_id: t.client_id,
    }))
  }

  const handleDeleteTenant = (id: string) => {
    const updated = savedTenants.filter(t => t.id !== id)
    setSavedTenants(updated)
    persistTenants(updated)
  }

  const valid = Object.values(form).every(v => v.trim().length > 0)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (valid && !discovering) onConnect(form)
  }

  return (
    <div className="min-h-[calc(100vh-56px)] flex items-start justify-center pt-16 px-4">
      <div className="w-full max-w-2xl space-y-6">

        {/* Hero */}
        <div className="text-center space-y-2">
          <h1 className="text-3xl font-bold text-slate-900">
            Non-Human Identity Rotation Manager
          </h1>
          <p className="text-slate-500 text-sm max-w-lg mx-auto">
            Discover, score, and rotate Azure Key Vault credentials and Service Principal secrets —
            with zero-downtime rotation workflows and risk-aware prioritisation.
          </p>
        </div>

        {/* Saved tenants */}
        {savedTenants.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Bookmark size={12} className="text-violet-600" />
              Saved Tenants
            </p>
            <div className="space-y-1.5">
              {savedTenants.map(t => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 group"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadTenant(t)}
                    className="flex-1 text-left text-sm text-slate-700 hover:text-violet-700 transition-colors truncate"
                  >
                    {t.name}
                    <span className="text-xs text-slate-400 font-mono ml-2 hidden sm:inline">{t.tenant_id.slice(0, 8)}…</span>
                  </button>
                  {discoveryCacheMeta?.[t.tenant_id] && onLoadCached && (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); onLoadCached(t.tenant_id) }}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-medium hover:bg-emerald-500/20 transition-colors flex-shrink-0"
                      title="Load cached discovery results"
                    >
                      <Database size={10} />
                      {discoveryCacheMeta[t.tenant_id].nhiCount} NHIs·{relativeTime(discoveryCacheMeta[t.tenant_id].discoveredAt)}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeleteTenant(t.id)}
                    className="text-slate-400 hover:text-red-600 transition-colors opacity-0 group-hover:opacity-100"
                    title="Delete saved tenant"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Card */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <h2 className="text-sm font-semibold text-slate-600 uppercase tracking-wider">
            Connect to Azure Tenant
          </h2>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {FIELD_LABELS.map(f => (
                <div key={f.key} className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-600">{f.label}</label>
                  <div className="relative">
                    <input
                      type={f.secret && !showSecret ? 'password' : 'text'}
                      placeholder={f.placeholder}
                      value={form[f.key]}
                      onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                      className="w-full bg-white border border-navy-600 rounded-lg px-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-violet-500 font-mono transition-colors"
                      autoComplete="off"
                      spellCheck={false}
                    />
                    {f.secret && (
                      <button
                        type="button"
                        onClick={() => setShowSecret(v => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      >
                        {showSecret ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Step progress */}
            {discovering && status && (() => {
              const STEPS = [
                { label: 'Connecting to Azure',      threshold: 10 },
                { label: 'Reading Key Vaults',        threshold: 20 },
                { label: 'Reading Service Principals',threshold: 50 },
                { label: 'Checking Ownership',        threshold: 70 },
                { label: 'Enriching Roles',           threshold: 80 },
                { label: 'Finalising',                threshold: 90 },
                { label: 'Complete',                  threshold: 100 },
              ]
              const activeIdx = STEPS.reduce((acc, s, i) => status.progress >= s.threshold ? i : acc, -1)
              return (
                <div className="space-y-3 py-1">
                  {/* Dots + connectors row */}
                  <div className="flex items-center">
                    {STEPS.map((s, i) => {
                      const done    = status.progress >= s.threshold
                      const current = i === activeIdx
                      return (
                        <div key={s.label} className="flex items-center flex-1 last:flex-none">
                          {/* Dot */}
                          <div className={[
                            'w-3 h-3 rounded-full border-2 flex-shrink-0 transition-all duration-500',
                            done    ? 'bg-violet-500 border-violet-500'
                            : current ? 'bg-transparent border-violet-400 ring-2 ring-violet-500/30'
                            : 'bg-transparent border-slate-300',
                          ].join(' ')} />
                          {/* Connector line (not after last dot) */}
                          {i < STEPS.length - 1 && (
                            <div className="flex-1 h-px mx-1 transition-all duration-500"
                              style={{ background: status.progress >= STEPS[i + 1].threshold ? '#7c3aed' : '#cbd5e1' }} />
                          )}
                        </div>
                      )
                    })}
                  </div>
                  {/* Labels row */}
                  <div className="flex items-start">
                    {STEPS.map((s, i) => {
                      const done    = status.progress >= s.threshold
                      const current = i === activeIdx
                      return (
                        <div key={s.label} className="flex-1 last:flex-none flex flex-col items-center">
                          <span className={[
                            'text-[10px] text-center leading-tight transition-colors duration-300',
                            done    ? 'text-violet-600'
                            : current ? 'text-slate-700'
                            : 'text-slate-400',
                          ].join(' ')}>
                            {s.label}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  {/* SP discovery stream log */}
                  {showSpLog && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                      <p className="px-3 py-1.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider border-b border-slate-200">
                        Service Principals scanned
                      </p>
                      <div
                        ref={spLogRef}
                        className="h-28 overflow-y-auto px-3 py-2 space-y-0.5"
                      >
                        {spLog.length === 0 ? (
                          <p className="text-[11px] text-slate-400 italic">Waiting for first result…</p>
                        ) : (
                          spLog.map((name, i) => (
                            <p key={i} className="text-[11px] font-mono text-slate-700 truncate">
                              {name}
                            </p>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                  {/* Current message */}
                  <p className="text-xs text-slate-500 text-center">{status.message}</p>
                </div>
              )
            })()}

            {/* Save tenant row */}
            {(form.tenant_id || form.subscription_id || form.client_id) && !discovering && (
              <div className="flex items-center gap-2">
                {showSaveInput ? (
                  <>
                    <input
                      type="text"
                      value={saveName}
                      onChange={e => setSaveName(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSaveTenant() } }}
                      placeholder="Profile name…"
                      autoFocus
                      className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-violet-500 font-mono transition-colors"
                    />
                    <button
                      type="button"
                      onClick={handleSaveTenant}
                      disabled={!saveName.trim()}
                      className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 disabled:bg-slate-100 disabled:text-slate-500 text-white rounded-lg text-xs font-medium transition-colors"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowSaveInput(false); setSaveName('') }}
                      className="text-slate-500 hover:text-slate-300 transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowSaveInput(true)}
                    className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-violet-600 transition-colors"
                  >
                    <BookmarkPlus size={13} />
                    Save this tenant
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={!valid || discovering}
              className={clsx(
                'w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium transition-all',
                valid && !discovering
                  ? 'bg-violet-600 hover:bg-violet-500 text-white'
                  : 'bg-slate-100 text-slate-400 cursor-not-allowed',
              )}
            >
              {discovering ? (
                <>
                  <span className="w-4 h-4 border-2 border-violet-300 border-t-transparent rounded-full animate-spin" />
                  Discovering…
                </>
              ) : (
                <>
                  <Plug size={15} />
                  Start Discovery
                  <ChevronRight size={14} className="ml-auto" />
                </>
              )}
            </button>

            {/* Connect with cached data */}
            {valid && !discovering && onConnectWithCache && discoveryCacheMeta?.[form.tenant_id] && (
              <button
                type="button"
                onClick={() => onConnectWithCache(form)}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-medium border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 hover:bg-emerald-500/20 transition-all"
              >
                <Database size={15} />
                Connect (use cached data)
                <span className="ml-auto text-xs font-normal text-emerald-500/80">
                  {discoveryCacheMeta[form.tenant_id].nhiCount} NHIs · {relativeTime(discoveryCacheMeta[form.tenant_id].discoveredAt)}
                </span>
              </button>
            )}
          </form>
        </div>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-slate-200" />
          <span className="text-xs text-slate-400">or</span>
          <div className="flex-1 h-px bg-slate-200" />
        </div>

        {/* Demo button */}
        <button
          onClick={onLoadDemo}
          className="w-full flex items-center justify-center gap-2 py-2.5 border border-amber-500/40 text-amber-700 hover:bg-amber-500/10 rounded-lg text-sm font-medium transition-colors"
        >
          <FlaskConical size={15} />
          Load Demo Data (9 sample NHIs, no credentials required)
        </button>

        {/* Required permissions */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs text-slate-500 space-y-1">
          <p className="font-medium text-slate-600">Required permissions for the Service Principal:</p>
          <ul className="list-disc list-inside space-y-0.5 ml-1">
            <li>Microsoft Graph: <code className="font-mono text-slate-400">Application.Read.All</code>, <code className="font-mono text-slate-400">Directory.Read.All</code></li>
            <li>Azure RBAC: <code className="font-mono text-slate-400">Reader</code> on the subscription</li>
            <li>Key Vault: <code className="font-mono text-slate-400">Key Vault Reader</code> on each vault</li>
            <li>For rotation: <code className="font-mono text-slate-400">Key Vault Secrets Officer</code> + <code className="font-mono text-slate-400">Application.ReadWrite.All</code></li>
          </ul>
        </div>
      </div>
    </div>
  )
}
