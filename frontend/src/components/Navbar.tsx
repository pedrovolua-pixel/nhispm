import type { Tab } from '../App'
import { ShieldCheck, LayoutDashboard, KeyRound, RefreshCcw, Wifi } from 'lucide-react'
import clsx from 'clsx'

interface Props {
  tab: Tab
  onTabChange: (t: Tab) => void
  nhiCount: number
  hasData: boolean
  demoMode: boolean
}

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: 'connect',   label: 'Connect',   icon: <Wifi size={16} /> },
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={16} /> },
  { id: 'inventory', label: 'NHI Inventory', icon: <KeyRound size={16} /> },
  { id: 'rotation',  label: 'Rotation Center', icon: <RefreshCcw size={16} /> },
]

export function Navbar({ tab, onTabChange, nhiCount, hasData, demoMode }: Props) {
  return (
    <header className="border-b border-navy-700 bg-navy-900/80 backdrop-blur sticky top-0 z-50">
      <div className="max-w-screen-2xl mx-auto px-4 flex items-center gap-6 h-14">
        {/* Brand */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <ShieldCheck size={22} className="text-violet-600" />
          <span className="font-semibold text-slate-900 tracking-tight">NHISPM</span>
          <span className="text-xs text-slate-400 font-mono hidden sm:inline">NHI Rotation Manager</span>
        </div>

        {/* Nav tabs */}
        <nav className="flex gap-1 flex-1">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => onTabChange(t.id)}
              disabled={t.id !== 'connect' && !hasData}
              className={clsx(
                'flex items-center gap-1.5 px-3 py-1.5 rounded text-sm transition-colors',
                tab === t.id
                  ? 'bg-violet-600/15 text-violet-700 border border-violet-500/40'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-black/5',
                t.id !== 'connect' && !hasData && 'opacity-40 cursor-not-allowed',
              )}
            >
              {t.icon}
              <span className="hidden sm:inline">{t.label}</span>
              {t.id === 'inventory' && nhiCount > 0 && (
                <span className="bg-violet-600 text-white text-xs rounded-full px-1.5 py-0.5 leading-none">
                  {nhiCount}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Demo badge */}
        {demoMode && (
          <span className="flex-shrink-0 text-xs bg-amber-500/20 text-amber-700 border border-amber-500/30 px-2 py-1 rounded font-mono">
            DEMO MODE
          </span>
        )}
      </div>
    </header>
  )
}
