import type { NHI } from '../types'
import { MermaidDiagram } from './MermaidDiagram'
import { X, Network } from 'lucide-react'

interface Props {
  nhi: NHI
  open: boolean
  onClose: () => void
}

/** Sanitize a string for use in a Mermaid node label */
function safe(s: string) {
  return s.replace(/["\[\]{}|<>]/g, '').replace(/\n/g, ' ').slice(0, 60)
}

function buildAccessGraph(nhi: NHI): string {
  const lines: string[] = ['graph LR']

  // Styles
  lines.push('  classDef userCls fill:#dbeafe,stroke:#3b82f6,color:#1d4ed8,rx:6')
  lines.push('  classDef nhiCls  fill:#ede9fe,stroke:#8b5cf6,color:#6d28d9,rx:6')
  lines.push('  classDef resCls  fill:#d1fae5,stroke:#10b981,color:#065f46,rx:6')
  lines.push('  classDef noOwner fill:#fee2e2,stroke:#ef4444,color:#7f1d1d,rx:6')
  lines.push('')

  const nhiId = 'NHI0'
  const nhiLabel = `🔑 ${safe(nhi.name)}\\n${safe(nhi.nhi_type.replace(/_/g, ' '))}\\n📦 ${safe(nhi.source)}`
  const nhiClass = nhi.has_owner ? 'nhiCls' : 'noOwner'
  lines.push(`  ${nhiId}["${nhiLabel}"]:::${nhiClass}`)

  // Users / owners → NHI
  if (nhi.user_access.length > 0) {
    nhi.user_access.slice(0, 4).forEach((u, i) => {
      const uid = `U${i}`
      const label = `👤 ${safe(u.user_name)}\\n${safe(u.role)}`
      lines.push(`  ${uid}["${label}"]:::userCls`)
      lines.push(`  ${uid} -->|"${safe(u.role)}"| ${nhiId}`)
    })
  } else if (nhi.owner) {
    lines.push(`  U0["👤 ${safe(nhi.owner)}\\nOwner"]:::userCls`)
    lines.push(`  U0 -->|"Owner"| ${nhiId}`)
  } else {
    lines.push(`  NOOWNER["⚠ No Owner\\nUnassigned"]:::noOwner`)
    lines.push(`  NOOWNER -.->|"unowned"| ${nhiId}`)
  }

  // NHI → Resources
  if (nhi.resource_access.length > 0) {
    nhi.resource_access.slice(0, 6).forEach((ra, i) => {
      const rid = `R${i}`
      const icon = iconForType(ra.resource_type)
      const label = `${icon} ${safe(ra.resource_name)}\\n${safe(ra.resource_type.split('/').pop() ?? ra.resource_type)}`
      lines.push(`  ${rid}["${label}"]:::resCls`)
      lines.push(`  ${nhiId} -->|"${safe(ra.role_definition)}"| ${rid}`)
    })
  } else {
    lines.push(`  NORES["📭 No Resources Mapped"]`)
    lines.push(`  ${nhiId} -.-> NORES`)
  }

  return lines.join('\n')
}

function iconForType(t: string) {
  const lower = t.toLowerCase()
  if (lower.includes('storage'))         return '📦'
  if (lower.includes('keyvault'))        return '🔐'
  if (lower.includes('sql'))             return '🗄'
  if (lower.includes('web'))             return '🌐'
  if (lower.includes('servicebus'))      return '📨'
  if (lower.includes('eventhub'))        return '📡'
  if (lower.includes('insights'))        return '📊'
  if (lower.includes('recovery'))        return '💾'
  return '☁'
}

export function AccessGraphModal({ nhi, open, onClose }: Props) {
  if (!open) return null

  const chart = buildAccessGraph(nhi)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Network size={16} className="text-violet-600" />
            <h2 className="text-sm font-semibold text-slate-900">
              Access Graph — {nhi.display_name}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-auto p-5">
          <div className="mermaid-container bg-slate-50 rounded-xl p-4 min-h-[280px] flex items-center justify-center">
            <MermaidDiagram chart={chart} className="w-full" />
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-blue-100 border border-blue-400" />
              User / Group
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-violet-100 border border-violet-400" />
              NHI (owned)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-red-100 border border-red-400" />
              NHI (no owner)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-emerald-100 border border-emerald-400" />
              Azure Resource
            </span>
          </div>

          {/* Raw Mermaid (collapsible) */}
          <details className="mt-4">
            <summary className="text-xs text-slate-500 cursor-pointer hover:text-slate-700 transition-colors">
              View diagram source
            </summary>
            <pre className="mt-2 text-xs font-mono text-slate-500 bg-slate-100 rounded-lg p-3 overflow-x-auto whitespace-pre-wrap">
              {chart}
            </pre>
          </details>
        </div>
      </div>
    </div>
  )
}
