import { useState, useMemo } from 'react'
import type { NHI, AzureCredentials, RiskLevel } from '../types'
import { NHICard } from './NHICard'
import { Search, Filter, SortAsc, UserX } from 'lucide-react'
import clsx from 'clsx'

interface Props {
  nhis: NHI[]
  sessionId: string | null
  creds: AzureCredentials | null
}

const RISK_FILTERS: { value: RiskLevel | 'all'; label: string; color: string }[] = [
  { value: 'all',      label: 'All',      color: 'text-slate-600 border-slate-400' },
  { value: 'critical', label: 'Critical', color: 'text-red-600 border-red-500/40' },
  { value: 'high',     label: 'High',     color: 'text-orange-600 border-orange-500/40' },
  { value: 'medium',   label: 'Medium',   color: 'text-yellow-600 border-yellow-500/40' },
  { value: 'low',      label: 'Low',      color: 'text-emerald-600 border-emerald-500/40' },
]

const TYPE_FILTERS: { value: string; label: string }[] = [
  { value: 'all',                         label: 'All Types' },
  { value: 'key_vault_key',               label: 'KV Keys' },
  { value: 'key_vault_secret',            label: 'KV Secrets' },
  { value: 'key_vault_certificate',       label: 'KV Certs' },
  { value: 'service_principal_secret',    label: 'SP Secrets' },
  { value: 'service_principal_certificate', label: 'SP Certs' },
]

const SORT_OPTIONS = [
  { value: 'risk_desc',  label: 'Risk ↑' },
  { value: 'risk_asc',   label: 'Risk ↓' },
  { value: 'expiry_asc', label: 'Expiry (soonest)' },
  { value: 'name_asc',   label: 'Name A–Z' },
]

export function NHIInventory({ nhis, sessionId, creds }: Props) {
  const [search, setSearch]   = useState('')
  const [risk, setRisk]       = useState<string>('all')
  const [type, setType]       = useState<string>('all')
  const [ownerless, setOwnerless] = useState(false)
  const [sort, setSort]       = useState('risk_desc')

  const filtered = useMemo(() => {
    let list = [...nhis]

    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(n =>
        n.name.toLowerCase().includes(q) ||
        n.display_name.toLowerCase().includes(q) ||
        n.source.toLowerCase().includes(q) ||
        n.owner?.toLowerCase().includes(q),
      )
    }

    if (risk !== 'all') list = list.filter(n => n.risk_level === risk)
    if (type !== 'all') list = list.filter(n => n.nhi_type === type)
    if (ownerless)      list = list.filter(n => !n.has_owner)

    switch (sort) {
      case 'risk_desc':  list.sort((a, b) => b.risk_score - a.risk_score); break
      case 'risk_asc':   list.sort((a, b) => a.risk_score - b.risk_score); break
      case 'expiry_asc': list.sort((a, b) => {
        const ad = a.days_until_expiration ?? Infinity
        const bd = b.days_until_expiration ?? Infinity
        return ad - bd
      }); break
      case 'name_asc':   list.sort((a, b) => a.name.localeCompare(b.name)); break
    }

    return list
  }, [nhis, search, risk, type, ownerless, sort])

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        {/* Search */}
        <div className="relative flex-1 min-w-[200px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            placeholder="Search by name, vault, owner…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-2 text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-violet-500 transition-colors"
          />
        </div>

        {/* Risk filter */}
        <div className="flex gap-1">
          {RISK_FILTERS.map(f => (
            <button
              key={f.value}
              onClick={() => setRisk(f.value)}
              className={clsx(
                'text-xs px-2.5 py-1.5 rounded border transition-colors',
                risk === f.value
                  ? `${f.color} bg-black/5`
                  : 'text-slate-500 border-slate-200 hover:border-slate-300',
              )}
            >
              {f.label}
              {f.value !== 'all' && (
                <span className="ml-1 opacity-70">
                  ({nhis.filter(n => n.risk_level === f.value).length})
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Type filter */}
        <select
          value={type}
          onChange={e => setType(e.target.value)}
          className="bg-white border border-slate-200 text-slate-700 text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:border-violet-500"
        >
          {TYPE_FILTERS.map(f => (
            <option key={f.value} value={f.value}>{f.label}</option>
          ))}
        </select>

        {/* No-owner toggle */}
        <button
          onClick={() => setOwnerless(v => !v)}
          className={clsx(
            'flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded border transition-colors',
            ownerless
              ? 'bg-red-500/15 text-red-600 border-red-500/40'
              : 'text-slate-500 border-slate-200 hover:border-slate-300',
          )}
        >
          <UserX size={12} />
          No Owner
        </button>

        {/* Sort */}
        <div className="flex items-center gap-1 text-xs text-slate-500">
          <SortAsc size={13} />
          <select
            value={sort}
            onChange={e => setSort(e.target.value)}
            className="bg-transparent border-0 text-slate-600 focus:outline-none text-xs"
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.value} value={o.value} className="bg-white">{o.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Results summary */}
      <div className="flex items-center gap-2 text-xs text-slate-500">
        <Filter size={12} />
        <span>
          Showing {filtered.length} of {nhis.length} NHIs
          {ownerless && ' · No-owner filter active'}
        </span>
      </div>

      {/* Cards grid */}
      {filtered.length === 0 ? (
        <div className="text-center py-20 text-slate-400">
          <Search size={32} className="mx-auto mb-3 opacity-30" />
          <p>No NHIs match the current filters.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
          {filtered.map(nhi => (
            <NHICard key={nhi.id} nhi={nhi} sessionId={sessionId} creds={creds} />
          ))}
        </div>
      )}
    </div>
  )
}
