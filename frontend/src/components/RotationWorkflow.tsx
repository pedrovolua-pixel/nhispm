import { MermaidDiagram } from './MermaidDiagram'
import { GitBranch } from 'lucide-react'

const ROTATION_WORKFLOW = `graph TD
  classDef action   fill:#ede9fe,stroke:#7c3aed,color:#1e1b4b
  classDef decision fill:#e0e7ff,stroke:#6366f1,color:#1e1b4b
  classDef success  fill:#dcfce7,stroke:#22c55e,color:#14532d
  classDef danger   fill:#fee2e2,stroke:#ef4444,color:#7f1d1d
  classDef warning  fill:#fef3c7,stroke:#f59e0b,color:#78350f
  classDef monitor  fill:#cffafe,stroke:#06b6d4,color:#164e63

  A["🔍 Discover & Inventory\\nAzure Key Vault + Service Principals"]:::action
  B{{"⚡ Risk Scoring\\n0 – 100 composite score"}}:::decision
  C["🔴 Critical / High\\nScore ≥ 45"]:::danger
  D["🟡 Medium\\nScore 20 – 44"]:::warning
  E["🟢 Low\\nScore < 20"]:::monitor
  F["📋 Immediate Rotation Plan\\nNotify owner + stakeholders"]:::danger
  G["🗓 Scheduled Rotation\\nAdd to rotation calendar"]:::warning
  H["👁 Monitor\\nQuarterly review cycle"]:::monitor
  I["✅ Pre-Rotation Checklist\\nIdentify all consumers"]:::action
  J["🔑 Create New Credential\\nBefore revoking old — zero downtime"]:::action
  K["🔄 Update All Consumers\\nSecrets Manager / App Config / CI-CD"]:::action
  L{{"🧪 Connectivity Verification\\nSmoke-test all services"}}:::decision
  M["⏱ Grace-Period Monitor\\n24 h — old credential still active"]:::warning
  N["🚨 Rollback\\nRevert consumers to old credential"]:::danger
  O["🗑 Revoke Old Credential\\nDisable then delete after grace period"]:::success
  P["📢 Audit & Notify\\nUpdate ITSM, SIEM, rotation log"]:::success

  A --> B
  B -->|"Score ≥ 45"| C
  B -->|"Score 20-44"| D
  B -->|"Score < 20"| E
  C --> F
  D --> G
  E --> H
  F --> I
  G --> I
  I --> J
  J --> K
  K --> L
  L -->|"✓ Pass"| M
  L -->|"✗ Fail"| N
  N -->|"retry"| K
  M --> O
  O --> P`

export function RotationWorkflow() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <GitBranch size={16} className="text-violet-600" />
        <h2 className="text-base font-semibold text-slate-900">Zero-Downtime Rotation Workflow</h2>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="mermaid-container overflow-x-auto">
          <MermaidDiagram chart={ROTATION_WORKFLOW} className="min-w-[560px]" />
        </div>
      </div>

      {/* Process notes */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
        {[
          { title: 'Zero-Downtime Strategy', body: 'Always create the new credential before revoking the old one. A 24-hour grace period lets any cached tokens expire gracefully.' },
          { title: 'Consumer Tracking', body: 'All services consuming a credential must be identified before rotation. Use tags, CMDB, or a secrets-manager inventory to track consumers.' },
          { title: 'Rollback Safety', body: 'If smoke tests fail after updating consumers, immediately revert to the old credential. The old credential remains active during the grace period.' },
          { title: 'Audit Trail', body: 'Every rotation event is logged to SIEM/ITSM with: NHI ID, rotated-by, old credential ID, new credential ID, timestamp, and test results.' },
          { title: 'Rotation Cadence', body: 'Critical: ≤ 24 h · High: ≤ 30 days · Medium: ≤ 90 days · Low: ≤ 180 days. All credentials should have an explicit expiry date.' },
          { title: 'Trade-offs & Edge Cases', body: 'Long-lived tokens in mobile/IoT clients may not pick up rotated secrets immediately — use token introspection or callback webhooks.' },
        ].map(n => (
          <div key={n.title} className="bg-white border border-slate-200 rounded-lg p-3">
            <p className="font-medium text-slate-700 mb-1">{n.title}</p>
            <p className="text-slate-500 leading-relaxed">{n.body}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
