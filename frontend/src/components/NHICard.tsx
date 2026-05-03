import { useState } from 'react'
import type { NHI, AzureCredentials, KeySimulationLog } from '../types'
import { RiskBadge, RiskRing } from './Dashboard'
import { AccessGraphModal } from './AccessGraphModal'
import { SimulationLogPanel, buildInitialLogs, animateKeyLogs } from './SimulationLogPanel'
import {
  KeyRound, FileKey2, ShieldCheck, User, UserX, Calendar,
  RotateCcw, Clock, ChevronDown, ChevronUp, Network,
  Building2, ExternalLink, AlertCircle, CheckCircle, FlaskConical,
  Lock,
} from 'lucide-react'
import clsx from 'clsx'
import { format, parseISO } from 'date-fns'
import toast from 'react-hot-toast'
import { rotateSingle } from '../services/api'

interface Props {
  nhi: NHI
  sessionId: string | null
  creds: AzureCredentials | null
}

const TYPE_ICONS: Record<string, React.ReactNode> = {
  key_vault_key:                 <KeyRound size={14} />,
  key_vault_secret:              <FileKey2 size={14} />,
  key_vault_certificate:        <ShieldCheck size={14} />,
  service_principal_secret:      <FileKey2 size={14} />,
  service_principal_certificate: <ShieldCheck size={14} />,
}

const TYPE_LABELS: Record<string, string> = {
  key_vault_key:                 'KV Key',
  key_vault_secret:              'KV Secret',
  key_vault_certificate:         'KV Cert',
  service_principal_secret:      'SP Secret',
  service_principal_certificate: 'SP Cert',
}

function fmtDate(iso: string | null | undefined) {
  if (!iso) return '—'
  try { return format(parseISO(iso), 'MMM d, yyyy') }
  catch { return iso.slice(0, 10) }
}

function ExpiryBadge({ nhi }: { nhi: NHI }) {
  if (nhi.is_expired) {
    return <span className="text-xs bg-red-500/20 text-red-600 border border-red-500/30 rounded px-1.5 py-0.5">EXPIRED {Math.abs(nhi.days_until_expiration ?? 0)}d ago</span>
  }
  if (nhi.days_until_expiration != null && nhi.days_until_expiration <= 7) {
    return <span className="text-xs bg-red-500/20 text-red-600 border border-red-500/30 rounded px-1.5 py-0.5">⚠ {nhi.days_until_expiration}d left</span>
  }
  if (nhi.days_until_expiration != null && nhi.days_until_expiration <= 30) {
    return <span className="text-xs bg-orange-500/20 text-orange-600 border border-orange-500/30 rounded px-1.5 py-0.5">{nhi.days_until_expiration}d left</span>
  }
  if (nhi.expiration_date == null) {
    return <span className="text-xs bg-yellow-500/20 text-yellow-600 border border-yellow-500/30 rounded px-1.5 py-0.5">No expiry set</span>
  }
  return null
}

export function NHICard({ nhi, sessionId, creds }: Props) {
  const [expanded, setExpanded] = useState(false)
  const [graphOpen, setGraphOpen] = useState(false)
  const [rotating, setRotating] = useState(false)
  const [rotationLogs, setRotationLogs] = useState<KeySimulationLog[]>([])
  const [showRotationLog, setShowRotationLog] = useState(false)
  const [permExpanded, setPermExpanded] = useState(false)

  const isSP = nhi.nhi_type === 'service_principal_secret' || nhi.nhi_type === 'service_principal_certificate'
  const hasPermissions = isSP && (nhi.graph_permissions?.length ?? 0) > 0
  const [permExpanded, setPermExpanded] = useState(false)

  const isSP = nhi.nhi_type === 'service_principal_secret' || nhi.nhi_type === 'service_principal_certificate'
  const hasPermissions = isSP && (nhi.graph_permissions?.length ?? 0) > 0

  const borderColor = {
    critical: 'border-l-red-500',
    high:     'border-l-orange-500',
    medium:   'border-l-yellow-500',
    low:      'border-l-emerald-500',
  }[nhi.risk_level]

  const startLogAnimation = (isDryRun: boolean) => {
    const logs = buildInitialLogs([nhi])
    setRotationLogs(logs)
    setShowRotationLog(true)
    setRotating(true)
    animateKeyLogs(setRotationLogs, () => setRotating(false), isDryRun)
  }

  const handleRotate = async (dryRun = false) => {
    if (!dryRun && !sessionId) {
      toast.error('No active session — connect to Azure first')
      return
    }
    startLogAnimation(dryRun)
    if (!dryRun && sessionId) {
      try {
        const result = await rotateSingle(sessionId, nhi.id, false)
        if (result.success) toast.success(result.message)
        else toast.error(result.message)
      } catch (err) {
        toast.error(String(err))
      }
    }
  }

  return (
    <>
      <div
        className={clsx(
          'bg-white border border-slate-200 border-l-4 rounded-xl overflow-hidden transition-all',
          borderColor,
          nhi.risk_level === 'critical' && 'glow-critical',
          nhi.risk_level === 'high'     && 'glow-high',
        )}
      >
        {/* ── Header ─────────────────────────────────────────────────────── */}
        <div className="p-4 space-y-3">
          <div className="flex items-start gap-3">
            <RiskRing score={nhi.risk_score} level={nhi.risk_level} />

            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-semibold text-slate-900 truncate">{nhi.name}</h3>
                <RiskBadge level={nhi.risk_level} />
                <ExpiryBadge nhi={nhi} />
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span className="text-violet-600">{TYPE_ICONS[nhi.nhi_type]}</span>
                <span>{TYPE_LABELS[nhi.nhi_type]}</span>
                <span className="text-slate-400">·</span>
                <Building2 size={11} />
                <span className="truncate">{nhi.source}</span>
              </div>
            </div>
          </div>

          {/* Risk recommendation */}
          <p className="text-xs text-slate-500 leading-relaxed border-l-2 border-slate-200 pl-2">
            {nhi.rotation_recommendation}
          </p>

          {/* ── Owner section ───────────────────────────────────────────── */}
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-slate-50">
            {nhi.has_owner ? (
              <>
                <CheckCircle size={14} className="text-emerald-600 mt-0.5 flex-shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-medium text-emerald-600">Owner Assigned</p>
                  <p className="text-xs text-slate-700">{nhi.owner}</p>
                  {nhi.owner_email && (
                    <p className="text-xs text-slate-500 font-mono">{nhi.owner_email}</p>
                  )}
                </div>
              </>
            ) : (
              <>
                <UserX size={14} className="text-red-600 mt-0.5 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-red-600">No Owner Assigned</p>
                  {nhi.recommended_owners.length > 0 && (
                    <div className="mt-1.5 space-y-1">
                      <p className="text-xs text-slate-500 uppercase tracking-wide">Recommended owners:</p>
                      {nhi.recommended_owners.map((ro, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <User size={11} className="text-violet-600" />
                          <span className="text-xs text-slate-700">{ro.user_name}</span>
                          <span className="text-xs text-slate-500 font-mono truncate">{ro.user_email}</span>
                          <span className={clsx(
                            'text-xs px-1 rounded',
                            ro.confidence >= 0.75 ? 'text-emerald-600' : 'text-yellow-600',
                          )}>
                            {Math.round(ro.confidence * 100)}%
                          </span>
                        </div>
                      ))}
                      <p className="text-xs text-slate-400 italic">
                        {nhi.recommended_owners[0]?.reason}
                      </p>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* ── Dates row ────────────────────────────────────────────────── */}
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'Created', value: fmtDate(nhi.created_date), icon: <Calendar size={11} /> },
              { label: 'Expires', value: fmtDate(nhi.expiration_date), icon: <Clock size={11} />, warn: nhi.is_expired || (nhi.days_until_expiration != null && nhi.days_until_expiration <= 30) },
              { label: 'Last Rotated', value: fmtDate(nhi.last_rotation_date), icon: <RotateCcw size={11} />, warn: (nhi.days_since_rotation ?? 0) > 90 },
            ].map(d => (
              <div key={d.label} className="bg-slate-50 rounded-lg p-2 space-y-0.5">
                <div className={clsx('flex items-center gap-1 text-xs', d.warn ? 'text-orange-600' : 'text-slate-500')}>
                  {d.icon}
                  <span>{d.label}</span>
                </div>
                <p className={clsx('text-xs font-mono font-medium', d.warn ? 'text-orange-700' : 'text-slate-700')}>
                  {d.value}
                </p>
              </div>
            ))}
          </div>

          {/* ── Risk factors ─────────────────────────────────────────────── */}
          <div className="flex flex-wrap gap-1">
            {nhi.risk_factors.map((f, i) => (
              <span key={i} className="text-xs bg-slate-100 border border-slate-200 text-slate-500 rounded px-1.5 py-0.5">
                {f}
              </span>
            ))}
          </div>
          {/* ── Graph Permissions (SP only, collapsible) ─────────────────── */}
          {hasPermissions && (
            <div className="border border-amber-200 rounded-lg bg-amber-50/50">
              <button
                onClick={() => setPermExpanded(v => !v)}
                className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100/60 transition-colors rounded-lg"
              >
                <span className="flex items-center gap-1.5">
                  <Lock size={11} className="text-amber-600" />
                  Graph API Permissions
                  <span className="ml-1 bg-amber-200 text-amber-800 rounded-full px-1.5 py-0.5 text-xs font-semibold">
                    {nhi.graph_permissions!.length}
                  </span>
                </span>
                {permExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
              {permExpanded && (
                <div className="px-3 pb-3 pt-1 space-y-1">
                  {nhi.graph_permissions!.map((p, i) => {
                    const isWrite = p.value.toLowerCase().includes('write')
                    return (
                      <div key={i} className="flex items-center gap-2 text-xs bg-white border border-amber-100 rounded px-2 py-1.5">
                        <span className="text-amber-500 font-mono">{p.permission_type === 'Application' ? '⚙' : '👤'}</span>
                        <span className="font-mono text-slate-700 flex-1 truncate">{p.value}</span>
                        <span className={clsx(
                          'px-1.5 py-0.5 rounded text-xs font-medium flex-shrink-0',
                          p.permission_type === 'Application'
                            ? 'bg-violet-100 text-violet-700'
                            : 'bg-blue-100 text-blue-700',
                        )}>
                          {p.permission_type}
                        </span>
                        <span className={clsx(
                          'px-1.5 py-0.5 rounded text-xs font-medium flex-shrink-0',
                          isWrite ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700',
                        )}>
                          {isWrite ? 'R/W' : 'Read'}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
          {/* ── Action buttons ───────────────────────────────────────────── */}
          <div className="flex gap-2 pt-1">
            <button
              onClick={() => setGraphOpen(true)}
              className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-violet-600/15 text-violet-700 border border-violet-500/30 hover:bg-violet-600/25 transition-colors"
            >
              <Network size={12} />
              Access Graph
            </button>
            <button
              onClick={() => handleRotate(true)}
              disabled={rotating}
              className={clsx(
                'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors',
                rotating
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'bg-amber-600/15 text-amber-700 border border-amber-500/30 hover:bg-amber-600/25',
              )}
            >
              <FlaskConical size={12} />
              Simulate
            </button>
            <button
              onClick={() => handleRotate(false)}
              disabled={rotating || !sessionId}
              className={clsx(
                'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-colors',
                rotating || !sessionId
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : nhi.risk_level === 'critical'
                    ? 'bg-red-600/20 text-red-600 border border-red-500/30 hover:bg-red-600/30'
                    : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200',
              )}
            >
              {rotating ? (
                <span className="w-3 h-3 border border-slate-400 border-t-transparent rounded-full animate-spin" />
              ) : (
                <RotateCcw size={12} />
              )}
              {sessionId ? 'Rotate' : 'Connect first'}
            </button>
            <button
              onClick={() => setExpanded(v => !v)}
              className="ml-auto flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 transition-colors"
            >
              {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {expanded ? 'Less' : 'More'}
            </button>
          </div>
        </div>

        {/* ── Expanded detail ──────────────────────────────────────────────── */}
        {expanded && (
          <div className="border-t border-slate-200 px-4 pb-4 pt-3 space-y-3">
            {/* Resource access */}
            {nhi.resource_access.length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-500 mb-2 uppercase tracking-wide">Resource Access</p>
                <div className="space-y-1">
                  {nhi.resource_access.map((ra, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 rounded p-2">
                      <ExternalLink size={10} className="text-violet-600 flex-shrink-0" />
                      <span className="font-medium text-slate-700">{ra.resource_name}</span>
                      <span className="text-slate-400">·</span>
                      <span>{ra.resource_type}</span>
                      <span className="ml-auto text-violet-600 text-xs">{ra.role_definition}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Users with access */}
            {nhi.user_access.length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-500 mb-2 uppercase tracking-wide">Users / Groups with Access</p>
                <div className="space-y-1">
                  {nhi.user_access.map((ua, i) => (
                    <div key={i} className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 rounded p-2">
                      <User size={10} className="text-blue-600 flex-shrink-0" />
                      <span className="text-slate-700">{ua.user_name}</span>
                      <span className="text-slate-400 font-mono">{ua.user_email}</span>
                      <span className="ml-auto text-slate-500">{ua.role}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tags */}
            {Object.keys(nhi.tags).length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-500 mb-2 uppercase tracking-wide">Tags</p>
                <div className="flex flex-wrap gap-1">
                  {Object.entries(nhi.tags).map(([k, v]) => (
                    <span key={k} className="text-xs bg-slate-100 border border-slate-200 text-slate-500 rounded px-2 py-0.5 font-mono">
                      {k}: {v}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Metadata */}
            <div className="text-xs text-slate-400 font-mono space-y-0.5 pt-1">
              <p>ID: {nhi.id}</p>
              {nhi.sp_app_id && <p>App ID: {nhi.sp_app_id}</p>}
              {nhi.rotation_policy && <p>Rotation Policy: {nhi.rotation_policy}</p>}
              <p>Status: {nhi.enabled ? '✓ Enabled' : '✗ Disabled'}</p>
            </div>
          </div>
        )}
        {/* ── Rotation log ─────────────────────────────────────────────── */}
        {showRotationLog && (
          <div className="border-t border-slate-100 px-4 pb-4 pt-3">
            <SimulationLogPanel
              logs={rotationLogs}
              isRunning={rotating}
              onClear={() => { setShowRotationLog(false); setRotationLogs([]) }}
            />
          </div>
        )}
      </div>

      <AccessGraphModal nhi={nhi} open={graphOpen} onClose={() => setGraphOpen(false)} />
    </>
  )
}
