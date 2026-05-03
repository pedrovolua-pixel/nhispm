import type { NHI } from '../types'
import type { Tab } from '../App'
import { computeStats } from '../data/mockData'
import { PieChart, Pie, Cell, Tooltip, BarChart, Bar, XAxis, YAxis, ResponsiveContainer, RadialBarChart, RadialBar } from 'recharts'
import { AlertTriangle, ShieldAlert, UserX, Clock, TrendingUp, CheckCircle2, KeyRound } from 'lucide-react'
import clsx from 'clsx'

interface Props {
  nhis: NHI[]
  onTabChange: (t: Tab) => void
}

const RISK_COLORS = {
  critical: '#ef4444',
  high:     '#f97316',
  medium:   '#eab308',
  low:      '#22c55e',
}

const TYPE_LABELS: Record<string, string> = {
  key_vault_key:                  'KV Key',
  key_vault_secret:               'KV Secret',
  key_vault_certificate:          'KV Cert',
  service_principal_secret:       'SP Secret',
  service_principal_certificate:  'SP Cert',
}

function StatCard({
  label, value, sub, color, icon, onClick,
}: {
  label: string; value: number | string; sub?: string
  color: string; icon: React.ReactNode; onClick?: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'bg-navy-800 border rounded-xl p-4 text-left transition-all hover:scale-[1.02] active:scale-100 w-full',
        onClick ? 'cursor-pointer' : 'cursor-default',
        color === 'critical' && 'border-red-500/40',
        color === 'high'     && 'border-orange-500/40',
        color === 'medium'   && 'border-yellow-500/40',
        color === 'low'      && 'border-emerald-500/40',
        color === 'neutral'  && 'border-navy-600',
        color === 'violet'   && 'border-violet-500/40',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-xs text-slate-500 font-medium uppercase tracking-wide">{label}</p>
          <p className={clsx(
            'text-3xl font-bold',
            color === 'critical' && 'text-red-600',
            color === 'high'     && 'text-orange-600',
            color === 'medium'   && 'text-yellow-600',
            color === 'low'      && 'text-emerald-600',
            color === 'neutral'  && 'text-slate-800',
            color === 'violet'   && 'text-violet-600',
          )}>{value}</p>
          {sub && <p className="text-xs text-slate-500">{sub}</p>}
        </div>
        <div className={clsx(
          'p-2 rounded-lg',
          color === 'critical' && 'bg-red-500/10 text-red-600',
          color === 'high'     && 'bg-orange-500/10 text-orange-600',
          color === 'medium'   && 'bg-yellow-500/10 text-yellow-600',
          color === 'low'      && 'bg-emerald-500/10 text-emerald-600',
          color === 'neutral'  && 'bg-slate-200 text-slate-700',
          color === 'violet'   && 'bg-violet-500/10 text-violet-600',
        )}>
          {icon}
        </div>
      </div>
    </button>
  )
}

export function Dashboard({ nhis, onTabChange }: Props) {
  const s = computeStats(nhis)

  const riskPieData = [
    { name: 'Critical', value: s.critical, color: RISK_COLORS.critical },
    { name: 'High',     value: s.high,     color: RISK_COLORS.high },
    { name: 'Medium',   value: s.medium,   color: RISK_COLORS.medium },
    { name: 'Low',      value: s.low,      color: RISK_COLORS.low },
  ].filter(d => d.value > 0)

  const typeBarData = Object.entries(s.by_type).map(([type, count]) => ({
    name: TYPE_LABELS[type] ?? type,
    count,
  }))

  const complianceData = [{ name: 'Compliance', value: s.compliance_score, fill: s.compliance_score >= 80 ? '#22c55e' : s.compliance_score >= 50 ? '#eab308' : '#ef4444' }]

  const topRisk = [...nhis].sort((a, b) => b.risk_score - a.risk_score).slice(0, 5)

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
        <span className="text-xs text-slate-500">{s.total} NHIs in inventory</span>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatCard label="Critical" value={s.critical} color="critical" icon={<ShieldAlert size={18} />} onClick={() => onTabChange('inventory')} />
        <StatCard label="High Risk" value={s.high} color="high" icon={<AlertTriangle size={18} />} onClick={() => onTabChange('inventory')} />
        <StatCard label="No Owner" value={s.no_owner} sub="need assignment" color="medium" icon={<UserX size={18} />} onClick={() => onTabChange('inventory')} />
        <StatCard label="Expiring ≤30d" value={s.expiring_30_days} sub={`${s.expired} already expired`} color={s.expired > 0 ? 'critical' : 'high'} icon={<Clock size={18} />} onClick={() => onTabChange('inventory')} />
        <StatCard label="Compliance" value={`${s.compliance_score}%`} sub="owned + rotated ≤90d" color={s.compliance_score >= 80 ? 'low' : s.compliance_score >= 50 ? 'medium' : 'critical'} icon={<CheckCircle2 size={18} />} />
        <StatCard label="Total NHIs" value={s.total} sub={`avg ${s.avg_days_since_rotation}d since rotation`} color="violet" icon={<KeyRound size={18} />} />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Risk Distribution */}
        <div className="bg-navy-800 border border-navy-600 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4">Risk Distribution</h3>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={riskPieData}
                cx="50%"
                cy="50%"
                innerRadius={50}
                outerRadius={75}
                paddingAngle={3}
                dataKey="value"
              >
                {riskPieData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12 }}
                itemStyle={{ color: '#1e293b' }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 justify-center">
            {riskPieData.map(d => (
              <span key={d.name} className="flex items-center gap-1 text-xs text-slate-500">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: d.color }} />
                {d.name} ({d.value})
              </span>
            ))}
          </div>
        </div>

        {/* NHI Types */}
        <div className="bg-navy-800 border border-navy-600 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-700 mb-4">NHI Types</h3>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={typeBarData} layout="vertical" margin={{ left: 0, right: 16 }}>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" width={72} tick={{ fill: '#475569', fontSize: 11 }} />
              <Bar dataKey="count" fill="#7c3aed" radius={[0, 4, 4, 0]}>
                {typeBarData.map((_, i) => (
                  <Cell key={i} fill={`hsl(${262 + i * 15}, 70%, ${55 - i * 4}%)`} />
                ))}
              </Bar>
              <Tooltip
                contentStyle={{ background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8, fontSize: 12 }}
                itemStyle={{ color: '#1e293b' }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Compliance Gauge */}
        <div className="bg-navy-800 border border-navy-600 rounded-xl p-5 flex flex-col items-center">
          <h3 className="text-sm font-semibold text-slate-700 mb-4 self-start">Compliance Score</h3>
          <ResponsiveContainer width="100%" height={160}>
            <RadialBarChart
              cx="50%" cy="80%" innerRadius="60%" outerRadius="90%"
              startAngle={180} endAngle={0}
              data={complianceData}
            >
              <RadialBar dataKey="value" background={{ fill: '#e2e8f0' }} cornerRadius={8} />
            </RadialBarChart>
          </ResponsiveContainer>
          <div className="text-center -mt-8">
            <span className={clsx(
              'text-4xl font-bold',
              s.compliance_score >= 80 ? 'text-emerald-600' : s.compliance_score >= 50 ? 'text-yellow-600' : 'text-red-600',
            )}>
              {s.compliance_score}%
            </span>
            <p className="text-xs text-slate-500 mt-1">
              {s.compliance_score >= 80 ? 'Healthy' : s.compliance_score >= 50 ? 'Needs Attention' : 'At Risk'}
            </p>
          </div>
          <p className="text-xs text-slate-500 text-center mt-2">
            NHIs with owner + rotated within 90 days
          </p>
        </div>
      </div>

      {/* Top 5 Riskiest */}
      <div className="bg-navy-800 border border-navy-600 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
            <TrendingUp size={15} className="text-red-600" />
            Top 5 Highest Risk NHIs — Act on These First
          </h3>
          <button
            onClick={() => onTabChange('inventory')}
            className="text-xs text-violet-600 hover:text-violet-700 transition-colors"
          >
            View all →
          </button>
        </div>

        <div className="space-y-2">
          {topRisk.map((nhi, i) => (
            <div
              key={nhi.id}
              className="flex items-center gap-4 p-3 rounded-lg bg-navy-900/60 border border-navy-700 hover:border-navy-500 transition-colors cursor-default"
            >
              <span className="text-slate-500 font-mono text-xs w-4">#{i + 1}</span>

              {/* Risk score ring */}
              <RiskRing score={nhi.risk_score} level={nhi.risk_level} />

              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate">{nhi.display_name}</p>
                <p className="text-xs text-slate-500 truncate">{nhi.rotation_recommendation}</p>
              </div>

              <div className="flex-shrink-0 text-right hidden sm:block">
                <p className="text-xs text-slate-500">{nhi.source}</p>
                <p className="text-xs text-slate-400">{typeLabel(nhi.nhi_type)}</p>
              </div>

              <RiskBadge level={nhi.risk_level} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Small helpers ─────────────────────────────────────────────────────────────

function typeLabel(t: string) {
  return TYPE_LABELS[t] ?? t
}

export function RiskBadge({ level }: { level: string }) {
  const cfg = {
    critical: 'bg-red-500/15 text-red-600 border-red-500/30',
    high:     'bg-orange-500/15 text-orange-600 border-orange-500/30',
    medium:   'bg-yellow-500/15 text-yellow-600 border-yellow-500/30',
    low:      'bg-emerald-500/15 text-emerald-600 border-emerald-500/30',
  }[level] ?? 'bg-slate-200 text-slate-700 border-slate-300'

  return (
    <span className={clsx('text-xs font-medium px-2 py-0.5 rounded border uppercase tracking-wide flex-shrink-0', cfg)}>
      {level}
    </span>
  )
}

export function RiskRing({ score, level }: { score: number; level: string }) {
  const r = 18
  const circ = 2 * Math.PI * r
  const dash = (score / 100) * circ
  const color = { critical: '#ef4444', high: '#f97316', medium: '#eab308', low: '#22c55e' }[level] ?? '#94a3b8'

  return (
    <svg width={44} height={44} viewBox="0 0 44 44" className="flex-shrink-0">
      <circle cx={22} cy={22} r={r} fill="none" stroke="#cbd5e1" strokeWidth={4} />
      <circle
        cx={22} cy={22} r={r} fill="none"
        stroke={color} strokeWidth={4}
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform="rotate(-90 22 22)"
        style={{ transition: 'stroke-dasharray 0.6s ease' }}
      />
      <text x={22} y={27} textAnchor="middle" fill={color} fontSize="11" fontWeight="bold">{score}</text>
    </svg>
  )
}
