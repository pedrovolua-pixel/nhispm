import { useState } from 'react'
import type { NHI, KeySimulationLog, SimulationStep, SimulationStepStatus } from '../types'
import { MermaidDiagram } from './MermaidDiagram'
import { ChevronDown, ChevronRight, CheckCircle2, Loader2, Circle, SkipForward } from 'lucide-react'
import clsx from 'clsx'

// ── Shared simulation constants ───────────────────────────────────────────────

export const STEP_DELAY_MS = 600

export const STEP_TEMPLATES: Omit<SimulationStep, 'status'>[] = [
  { id: 'checklist', label: 'Pre-Rotation Checklist' },
  { id: 'create',    label: 'Create New Credential' },
  { id: 'consumers', label: 'Update All Consumers' },
  { id: 'verify',    label: 'Connectivity Verification' },
  { id: 'grace',     label: 'Grace-Period Monitor' },
  { id: 'revoke',    label: 'Revoke Old Credential', skipInDryRun: true },
  { id: 'audit',     label: 'Audit & Notify' },
]

export function buildInitialLogs(nhis: Pick<NHI, 'id' | 'display_name'>[]): KeySimulationLog[] {
  return nhis.map(nhi => ({
    nhiId: nhi.id,
    nhiName: nhi.display_name,
    overallStatus: 'waiting' as const,
    steps: STEP_TEMPLATES.map(t => ({ ...t, status: 'pending' as const })),
  }))
}

/**
 * Animates all logs through the simulation steps.
 * Each step lights up as "running" then transitions to "done"/"skipped" at STEP_DELAY_MS intervals.
 * All keys in the logs array advance in sync.
 */
export function animateKeyLogs(
  setLogs: React.Dispatch<React.SetStateAction<KeySimulationLog[]>>,
  onComplete: () => void,
  isDryRun: boolean,
): void {
  const totalSteps = STEP_TEMPLATES.length

  // Mark all keys as "running" overall
  setLogs(prev => prev.map(log => ({ ...log, overallStatus: 'running' })))

  for (let stepIdx = 0; stepIdx < totalSteps; stepIdx++) {
    const delay = stepIdx * STEP_DELAY_MS

    // Mark this step as "running"
    setTimeout(() => {
      setLogs(prev =>
        prev.map(log => ({
          ...log,
          steps: log.steps.map((s, i) => ({
            ...s,
            status:
              i < stepIdx  ? (s.skipInDryRun && isDryRun ? 'skipped' : 'done') :
              i === stepIdx ? 'running' :
                              'pending',
          })),
        })),
      )
    }, delay)

    // Settle step (done/skipped) just before the next one fires
    setTimeout(() => {
      const isFinal = stepIdx === totalSteps - 1
      setLogs(prev =>
        prev.map(log => ({
          ...log,
          overallStatus: isFinal ? 'done' : 'running',
          steps: log.steps.map((s, i) => ({
            ...s,
            status:
              i <= stepIdx
                ? (s.skipInDryRun && isDryRun ? 'skipped' : 'done')
                : 'pending',
          })),
        })),
      )
      if (isFinal) onComplete()
    }, delay + STEP_DELAY_MS - 80)
  }
}

// ── Mermaid chart builder ────────────────────────────────────────────────────

function statusClass(status: SimulationStepStatus): string {
  switch (status) {
    case 'running':  return 'running'
    case 'done':     return 'done'
    case 'skipped':  return 'skipped'
    default:         return 'pending'
  }
}

/**
 * Generates a compact horizontal Mermaid flowchart from the current step states.
 * Nodes are coloured per status via classDef.
 */
export function buildSimChart(steps: SimulationStep[]): string {
  const classDefs = `
  classDef pending fill:#f1f5f9,stroke:#cbd5e1,color:#94a3b8
  classDef running fill:#ede9fe,stroke:#7c3aed,color:#1e1b4b,stroke-width:2px
  classDef done    fill:#dcfce7,stroke:#22c55e,color:#14532d
  classDef skipped fill:#fef3c7,stroke:#f59e0b,color:#78350f`.trim()

  // Nodes
  const nodeLines = steps
    .map((s, i) => {
      const nodeId = `S${i}`
      // Running node gets a pulsing marker via an asterisk prefix
      const label = s.status === 'running' ? `⚡ ${s.label}` : s.label
      return `  ${nodeId}["${label}"]:::${statusClass(s.status)}`
    })
    .join('\n')

  // Edges
  const edgeLines = steps
    .slice(0, -1)
    .map((_, i) => `  S${i} --> S${i + 1}`)
    .join('\n')

  return `graph LR\n${classDefs}\n${nodeLines}\n${edgeLines}`
}

// ── Step status icon ─────────────────────────────────────────────────────────

function StepIcon({ status }: { status: SimulationStepStatus }) {
  switch (status) {
    case 'running':
      return <Loader2 size={13} className="text-violet-600 animate-spin flex-shrink-0" />
    case 'done':
      return <CheckCircle2 size={13} className="text-emerald-500 flex-shrink-0" />
    case 'skipped':
      return <SkipForward size={13} className="text-amber-500 flex-shrink-0" />
    default:
      return <Circle size={13} className="text-slate-300 flex-shrink-0" />
  }
}

// ── Single NHI row ────────────────────────────────────────────────────────────

interface RowProps {
  log: KeySimulationLog
  defaultOpen: boolean
}

function SimulationRow({ log, defaultOpen }: RowProps) {
  const [open, setOpen] = useState(defaultOpen)

  const doneCount    = log.steps.filter(s => s.status === 'done' || s.status === 'skipped').length
  const currentStep  = log.steps.find(s => s.status === 'running')
  const progress     = Math.round((doneCount / log.steps.length) * 100)

  const overallColor =
    log.overallStatus === 'done'    ? 'text-emerald-600' :
    log.overallStatus === 'running' ? 'text-violet-600'  :
                                      'text-slate-400'

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
      {/* Header row */}
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-50 transition-colors text-left"
      >
        {open
          ? <ChevronDown size={14} className="text-slate-400 flex-shrink-0" />
          : <ChevronRight size={14} className="text-slate-400 flex-shrink-0" />}

        <span className="flex-1 text-sm font-medium text-slate-800 truncate">{log.nhiName}</span>

        {/* Current step label */}
        {currentStep && (
          <span className="hidden sm:flex items-center gap-1 text-xs text-violet-600 mr-2">
            <Loader2 size={11} className="animate-spin" />
            {currentStep.label}
          </span>
        )}
        {log.overallStatus === 'done' && (
          <span className="hidden sm:block text-xs text-emerald-600 mr-2">Completed</span>
        )}

        {/* Progress bar */}
        <div className="w-24 bg-slate-100 rounded-full h-1.5 flex-shrink-0">
          <div
            className={clsx(
              'h-1.5 rounded-full transition-all duration-500',
              log.overallStatus === 'done' ? 'bg-emerald-500' : 'bg-violet-500',
            )}
            style={{ width: `${progress}%` }}
          />
        </div>

        <span className={clsx('text-xs font-mono ml-2 flex-shrink-0 w-8 text-right', overallColor)}>
          {doneCount}/{log.steps.length}
        </span>
      </button>

      {/* Expanded body */}
      {open && (
        <div className="border-t border-slate-100 px-4 pt-3 pb-4 space-y-3">
          {/* Step list (compact) */}
          <div className="flex flex-wrap gap-2">
            {log.steps.map(step => (
              <span
                key={step.id}
                className={clsx(
                  'flex items-center gap-1 text-xs px-2 py-1 rounded-full border',
                  step.status === 'running'  && 'bg-violet-50 border-violet-300 text-violet-700',
                  step.status === 'done'     && 'bg-emerald-50 border-emerald-300 text-emerald-700',
                  step.status === 'skipped'  && 'bg-amber-50 border-amber-300 text-amber-700',
                  step.status === 'pending'  && 'bg-slate-50 border-slate-200 text-slate-400',
                )}
              >
                <StepIcon status={step.status} />
                {step.label}
                {step.status === 'skipped' && <span className="opacity-60">(dry-run)</span>}
              </span>
            ))}
          </div>

          {/* Live Mermaid diagram — only rendered when expanded */}
          <div className="overflow-x-auto rounded-lg border border-slate-100 p-2 bg-slate-50">
            <MermaidDiagram
              chart={buildSimChart(log.steps)}
              className="min-w-[520px]"
            />
          </div>
        </div>
      )}
    </div>
  )
}

// ── Panel ─────────────────────────────────────────────────────────────────────

interface Props {
  logs: KeySimulationLog[]
  isRunning: boolean
  onClear: () => void
}

export function SimulationLogPanel({ logs, isRunning, onClear }: Props) {
  if (logs.length === 0) return null

  const completedCount = logs.filter(l => l.overallStatus === 'done').length

  return (
    <div className="space-y-3 animate-fade-in">
      {/* Panel header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-700">Simulation Log</span>
          {isRunning ? (
            <span className="flex items-center gap-1 text-xs text-violet-600 bg-violet-50 border border-violet-200 px-2 py-0.5 rounded-full">
              <Loader2 size={10} className="animate-spin" />
              Running
            </span>
          ) : (
            <span className="text-xs text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              {completedCount}/{logs.length} completed
            </span>
          )}
        </div>
        {!isRunning && (
          <button
            onClick={onClear}
            className="text-xs text-slate-400 hover:text-slate-600 transition-colors"
          >
            Clear Log
          </button>
        )}
      </div>

      {/* NHI rows */}
      <div className="space-y-2">
        {logs.map((log, i) => (
          <SimulationRow key={log.nhiId} log={log} defaultOpen={i === 0} />
        ))}
      </div>
    </div>
  )
}
