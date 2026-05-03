import { useState } from 'react'
import type { NHI, AzureCredentials } from '../types'
import { RotationWorkflow } from './RotationWorkflow'
import { BulkRotationPanel } from './BulkRotationPanel'
import { GitBranch, ListChecks } from 'lucide-react'
import clsx from 'clsx'

interface Props {
  nhis: NHI[]
  sessionId: string | null
  creds: AzureCredentials | null
}

export function RotationCenter({ nhis, sessionId, creds }: Props) {
  const [subTab, setSubTab] = useState<'workflow' | 'bulk'>('workflow')

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Sub-nav */}
      <div className="flex gap-1 border-b border-slate-200 pb-0">
        {[
          { id: 'workflow' as const, label: 'Rotation Workflow', icon: <GitBranch size={14} /> },
          { id: 'bulk'     as const, label: 'Bulk Rotation',     icon: <ListChecks size={14} /> },
        ].map(t => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id)}
            className={clsx(
              'flex items-center gap-1.5 px-4 py-2 text-sm transition-colors border-b-2 -mb-px',
              subTab === t.id
                ? 'border-violet-500 text-violet-700'
                : 'border-transparent text-slate-500 hover:text-slate-700',
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'workflow' && <RotationWorkflow />}
      {subTab === 'bulk'     && <BulkRotationPanel nhis={nhis} sessionId={sessionId} creds={creds} />}
    </div>
  )
}
