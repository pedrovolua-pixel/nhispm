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

/**
 * Maps MS Graph API permission values to the entity/object types they govern.
 * Action is derived from whether the permission name contains "Write".
 */
const PERMISSION_ENTITIES: Record<string, string[]> = {
  'Directory.Read.All':              ['Users', 'Groups', 'Devices', 'Contacts', 'Applications'],
  'Directory.ReadWrite.All':         ['Users', 'Groups', 'Devices', 'Contacts', 'Applications'],
  'User.Read.All':                   ['Users'],
  'User.ReadWrite.All':              ['Users'],
  'Group.Read.All':                  ['Groups'],
  'Group.ReadWrite.All':             ['Groups'],
  'Mail.Read':                       ['Mailboxes'],
  'Mail.ReadWrite':                  ['Mailboxes'],
  'Files.Read.All':                  ['OneDrive Files'],
  'Files.ReadWrite.All':             ['OneDrive Files'],
  'Sites.Read.All':                  ['SharePoint Sites'],
  'Sites.ReadWrite.All':             ['SharePoint Sites'],
  'Application.ReadWrite.All':       ['Applications', 'Service Principals'],
  'RoleManagement.Read.All':         ['Directory Roles', 'Role Assignments'],
  'RoleManagement.ReadWrite.Directory': ['Directory Roles', 'Role Assignments'],
  'AuditLog.Read.All':               ['Audit Logs'],
  'Reports.Read.All':                ['Usage Reports'],
  'TeamSettings.Read.All':           ['Teams'],
  'Calendars.Read':                  ['Calendars'],
  'Calendars.ReadWrite':             ['Calendars'],
}

function iconForEntity(entity: string) {
  if (entity.includes('User'))               return '👥'
  if (entity.includes('Group'))              return '🏘'
  if (entity.includes('Device'))             return '💻'
  if (entity.includes('Mail'))               return '📧'
  if (entity.includes('File') || entity.includes('OneDrive')) return '📄'
  if (entity.includes('SharePoint'))         return '🌐'
  if (entity.includes('Application') || entity.includes('Service Principal')) return '🔧'
  if (entity.includes('Role'))               return '🛡'
  if (entity.includes('Audit'))              return '📋'
  if (entity.includes('Report'))             return '📊'
  if (entity.includes('Team'))               return '💬'
  if (entity.includes('Calendar'))           return '📅'
  if (entity.includes('Contact'))            return '📒'
  return '📌'
}

function buildAccessGraph(nhi: NHI): string {
  const lines: string[] = ['graph LR']

  // Styles
  lines.push('  classDef userCls fill:#dbeafe,stroke:#3b82f6,color:#1d4ed8,rx:6')
  lines.push('  classDef nhiCls  fill:#ede9fe,stroke:#8b5cf6,color:#6d28d9,rx:6')
  lines.push('  classDef resCls  fill:#d1fae5,stroke:#10b981,color:#065f46,rx:6')
  lines.push('  classDef noOwner fill:#fee2e2,stroke:#ef4444,color:#7f1d1d,rx:6')
  lines.push('  classDef permCls fill:#fef3c7,stroke:#f59e0b,color:#92400e,rx:6')
  lines.push('  classDef entCls  fill:#e0f2fe,stroke:#0ea5e9,color:#0c4a6e,rx:6')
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

  // NHI → Azure Resources (RBAC)
  if (nhi.resource_access.length > 0) {
    nhi.resource_access.slice(0, 6).forEach((ra, i) => {
      const rid = `R${i}`
      const icon = iconForType(ra.resource_type)
      const label = `${icon} ${safe(ra.resource_name)}\\n${safe(ra.resource_type.split('/').pop() ?? ra.resource_type)}`
      lines.push(`  ${rid}["${label}"]:::resCls`)
      lines.push(`  ${nhiId} -->|"${safe(ra.role_definition)}"| ${rid}`)
    })
  } else if (!(nhi.graph_permissions && nhi.graph_permissions.length > 0)) {
    lines.push(`  NORES["📭 No Resources Mapped"]`)
    lines.push(`  ${nhiId} -.-> NORES`)
  }

  // NHI → Graph Permissions → Entity types (Service Principals only)
  const isSP = nhi.nhi_type === 'service_principal_secret' || nhi.nhi_type === 'service_principal_certificate'
  if (isSP && nhi.graph_permissions && nhi.graph_permissions.length > 0) {
    // Deduplicate entity nodes across permissions
    const entityToId = new Map<string, string>()

    nhi.graph_permissions.slice(0, 8).forEach((perm, i) => {
      const permId = `P${i}`
      const typeIcon = perm.permission_type === 'Application' ? '⚙' : '👤'
      lines.push(`  ${permId}["${typeIcon} ${safe(perm.value)}\\n${perm.permission_type}"]:::permCls`)
      lines.push(`  ${nhiId} -->|"Graph API"| ${permId}`)

      const entities = PERMISSION_ENTITIES[perm.value] ?? []
      const isWrite = perm.value.toLowerCase().includes('write') || perm.value.toLowerCase().includes('readwrite')
      const action = isWrite ? 'Read / Write' : 'Read'

      entities.forEach(entity => {
        if (!entityToId.has(entity)) {
          const eid = `E${entityToId.size}`
          entityToId.set(entity, eid)
          const eIcon = iconForEntity(entity)
          lines.push(`  ${eid}["${eIcon} ${safe(entity)}"]:::entCls`)
        }
        lines.push(`  ${permId} -->|"${action}"| ${entityToId.get(entity)!}`)
      })
    })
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
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-amber-100 border border-amber-400" />
              Graph Permission
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded bg-sky-100 border border-sky-400" />
              Entity Type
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
