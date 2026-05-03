// ─────────────────────────────────────────────────────────────────────────────
// Domain types — mirror the Python Pydantic models
// ─────────────────────────────────────────────────────────────────────────────

export type NHIType =
  | 'key_vault_key'
  | 'key_vault_secret'
  | 'key_vault_certificate'
  | 'service_principal_secret'
  | 'service_principal_certificate'

export type RiskLevel = 'critical' | 'high' | 'medium' | 'low'

export interface ResourceAccess {
  resource_id: string
  resource_name: string
  resource_type: string
  resource_group: string
  permissions: string[]
  role_definition: string
}

export interface GraphPermission {
  value: string                          // e.g. "Directory.Read.All"
  permission_type: 'Application' | 'Delegated'
}

export interface UserAccess {
  user_id: string
  user_name: string
  user_email: string
  role: string
  object_type: string
}

export interface RecommendedOwner {
  user_id: string
  user_name: string
  user_email: string
  confidence: number   // 0–1
  reason: string
}

export interface NHI {
  id: string
  name: string
  display_name: string
  nhi_type: NHIType
  source: string
  source_id: string
  vault_name?: string
  sp_name?: string
  sp_app_id?: string

  owner: string | null
  owner_email: string | null
  has_owner: boolean

  created_date: string | null
  expiration_date: string | null
  last_rotation_date: string | null

  risk_score: number
  risk_level: RiskLevel
  risk_factors: string[]
  rotation_recommendation: string
  rotation_priority: number

  resource_access: ResourceAccess[]
  user_access: UserAccess[]
  recommended_owners: RecommendedOwner[]
  graph_permissions?: GraphPermission[]

  enabled: boolean
  tags: Record<string, string>
  rotation_policy?: string
  days_until_expiration: number | null
  days_since_rotation: number | null
  is_expired: boolean
}

export interface AzureCredentials {
  tenant_id: string
  client_id: string
  client_secret: string
  subscription_id: string
}

export interface DiscoveryStatus {
  session_id: string
  status: 'running' | 'completed' | 'failed'
  progress: number
  message: string
  nhi_count: number
  sp_log: string[]
  started_at: string
  completed_at?: string
}

export interface RotationResult {
  nhi_id: string
  success: boolean
  message: string
  new_credential_id?: string
  rotated_at?: string
}

export interface DiscoveryCacheEntry {
  nhis: NHI[]
  discoveredAt: string
}

export type DiscoveryCache = Record<string, DiscoveryCacheEntry>

export interface DashboardStats {
  total: number
  critical: number
  high: number
  medium: number
  low: number
  no_owner: number
  expiring_7_days: number
  expiring_30_days: number
  expired: number
  compliance_score: number
  avg_days_since_rotation: number
  by_type: Record<string, number>
}

// ─────────────────────────────────────────────────────────────────────────────
// Simulation / bulk-rotation step log
// ─────────────────────────────────────────────────────────────────────────────

export type SimulationStepStatus = 'pending' | 'running' | 'done' | 'skipped'

export interface SimulationStep {
  id: string
  label: string
  /** true when the step is intentionally skipped (e.g. revoke in dry-run) */
  skipInDryRun?: boolean
  status: SimulationStepStatus
}

export interface KeySimulationLog {
  nhiId: string
  nhiName: string
  steps: SimulationStep[]
  overallStatus: 'waiting' | 'running' | 'done'
}
