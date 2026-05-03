import { useState, useMemo } from 'react'
import type { NHI, AzureCredentials, KeySimulationLog } from '../types'
import { RiskBadge } from './Dashboard'
import { bulkRotate } from '../services/api'
import { SimulationLogPanel, buildInitialLogs, animateKeyLogs } from './SimulationLogPanel'
import { RotateCcw, CheckSquare, Square, AlertTriangle, FlaskConical, Zap } from 'lucide-react'
import clsx from 'clsx'
import toast from 'react-hot-toast'

// ── Component ─────────────────────────────────────────────────────────────────

interface Props {
  nhis: NHI[]
  sessionId: string | null
  creds: AzureCredentials | null
}

export function BulkRotationPanel({ nhis, sessionId, creds }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [dryRun, setDryRun] = useState(true)
  const [running, setRunning] = useState(false)
  const [simulationLogs, setSimulationLogs] = useState<KeySimulationLog[]>([])
  const [showLog, setShowLog] = useState(false)

  const sortedNHIs = useMemo(
    () => [...nhis].sort((a, b) => b.risk_score - a.risk_score),
    [nhis],
  )

  const toggle = (id: string) =>
    setSelected(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })

  const selectByRisk = (levels: string[]) =>
    setSelected(new Set(nhis.filter(n => levels.includes(n.risk_level)).map(n => n.id)))

  const clearAll = () => setSelected(new Set())

  // ── Run handler ───────────────────────────────────────────────────────────

  const handleRun = async () => {
    if (selected.size === 0) {
      toast.error('Select at least one NHI')
      return
    }
    if (!dryRun && (!sessionId || !creds)) {
      toast.error('No active session — connect to Azure first')
      return
    }

    const selectedNHIs = nhis.filter(n => selected.has(n.id))
    const initialLogs  = buildInitialLogs(selectedNHIs)
    setSimulationLogs(initialLogs)
    setShowLog(true)
    setRunning(true)

    // Animate steps for both dry-run and real execution
    animateKeyLogs(setSimulationLogs, () => setRunning(false), dryRun)

    // Fire API call in parallel (best-effort)
    if (sessionId && creds) {
      bulkRotate(sessionId, [...selected], creds, dryRun, selectedNHIs)
        .then(res => toast.success(res.message))
        .catch(err => toast.error(String(err)))
    }
  }

  const criticalCount = nhis.filter(n => n.risk_level === 'critical').length
  const highCount     = nhis.filter(n => n.risk_level === 'high').length

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">Bulk Selection</h3>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => selectByRisk(['critical'])}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded bg-red-500/15 text-red-400 border border-red-500/30 hover:bg-red-500/25 transition-colors"
          >
            <Zap size={12} />
            Select Critical ({criticalCount})
          </button>
          <button
            onClick={() => selectByRisk(['critical', 'high'])}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded bg-orange-500/15 text-orange-400 border border-orange-500/30 hover:bg-orange-500/25 transition-colors"
          >
            <AlertTriangle size={12} />
            Select Critical + High ({criticalCount + highCount})
          </button>
          <button
            onClick={() => setSelected(new Set(nhis.map(n => n.id)))}
            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200 transition-colors"
          >
            Select All
          </button>
          <button
            onClick={clearAll}
            className="text-xs px-3 py-1.5 rounded bg-slate-100 text-slate-500 border border-slate-200 hover:bg-slate-200 transition-colors"
          >
            Clear
          </button>
        </div>

        <div className="flex items-center gap-4 pt-1">
          {/* Dry-run toggle */}
          <label className="flex items-center gap-2 text-xs text-slate-400 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={dryRun}
              onChange={e => setDryRun(e.target.checked)}
              className="accent-violet-500"
            />
            <FlaskConical size={12} className="text-amber-600" />
            Dry Run (simulate only)
          </label>

          <span className="text-xs text-slate-500">
            {selected.size} NHI{selected.size !== 1 ? 's' : ''} selected
          </span>

          <button
            onClick={handleRun}
            disabled={running || selected.size === 0}
            className={clsx(
              'ml-auto flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              running || selected.size === 0
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : dryRun
                  ? 'bg-amber-600/20 text-amber-700 border border-amber-500/30 hover:bg-amber-600/30'
                  : 'bg-violet-600 text-white hover:bg-violet-500',
            )}
          >
            {running ? (
              <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <RotateCcw size={14} />
            )}
            {dryRun ? 'Simulate Rotation' : 'Execute Rotation'}
          </button>
        </div>

        {!sessionId && (
          <p className="text-xs text-amber-700 flex items-center gap-1">
            <AlertTriangle size={12} />
            Connect to Azure to execute rotation. Demo mode only supports simulation.
          </p>
        )}
      </div>

      {/* Simulation log */}
      {showLog && (
        <SimulationLogPanel
          logs={simulationLogs}
          isRunning={running}
          onClear={() => { setShowLog(false); setSimulationLogs([]) }}
        />
      )}

      {/* NHI list */}
      <div className="space-y-1.5">
        {sortedNHIs.map(nhi => (
          <label
            key={nhi.id}
            className={clsx(
              'flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors',
              selected.has(nhi.id)
                ? 'bg-violet-500/10 border-violet-500/40'
                : 'bg-white border-slate-200 hover:border-slate-300',
            )}
          >
            <input
              type="checkbox"
              checked={selected.has(nhi.id)}
              onChange={() => toggle(nhi.id)}
              className="sr-only"
            />
            {selected.has(nhi.id)
              ? <CheckSquare size={16} className="text-violet-600 flex-shrink-0" />
              : <Square size={16} className="text-slate-400 flex-shrink-0" />}

            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-800 truncate">{nhi.display_name}</p>
              <p className="text-xs text-slate-500 truncate">{nhi.rotation_recommendation}</p>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <span className="text-xs text-slate-500 hidden sm:block">{nhi.source}</span>
              <RiskBadge level={nhi.risk_level} />
              <span className="text-xs font-mono text-slate-500 w-8 text-right">
                {nhi.risk_score}
              </span>
            </div>
          </label>
        ))}
      </div>
    </div>
  )
}
