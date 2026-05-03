/**
 * Realistic demo dataset — reflects May 3 2026 as "today".
 * Covers all NHI types, risk levels, owned / unowned, expired / expiring / healthy.
 */
import type { NHI } from '../types'

export const MOCK_NHIS: NHI[] = [
  // ── 1. CRITICAL – Expired KV key, no owner, prod storage encryption ─────────
  {
    id: 'nhi-001',
    name: 'prod-storage-cmk',
    display_name: 'prod-storage-cmk',
    nhi_type: 'key_vault_key',
    source: 'prod-keyvault-001',
    source_id: '/subscriptions/aaaa/resourceGroups/prod-rg/providers/Microsoft.KeyVault/vaults/prod-keyvault-001',
    vault_name: 'prod-keyvault-001',
    owner: null,
    owner_email: null,
    has_owner: false,
    created_date: '2023-01-10T00:00:00Z',
    expiration_date: '2024-01-10T00:00:00Z',
    last_rotation_date: '2023-07-10T00:00:00Z',
    risk_score: 100,
    risk_level: 'critical',
    risk_factors: [
      'Expired 478 days ago',
      'No owner assigned',
      'Last rotated 663 days ago (>1 year)',
      'Write / admin access to 2 resource(s)',
    ],
    rotation_recommendation:
      'IMMEDIATE ACTION: Credential expired 478 days ago. Assign an owner immediately. Rotate now to remediate this critical security risk.',
    rotation_priority: 1,
    resource_access: [
      {
        resource_id: '/subscriptions/aaaa/resourceGroups/prod-rg/providers/Microsoft.Storage/storageAccounts/prodstorage001',
        resource_name: 'prodstorage001',
        resource_type: 'Microsoft.Storage/storageAccounts',
        resource_group: 'prod-rg',
        permissions: [],
        role_definition: 'Storage Encryption Key User',
      },
      {
        resource_id: '/subscriptions/aaaa/resourceGroups/prod-rg/providers/Microsoft.KeyVault/vaults/prod-keyvault-001',
        resource_name: 'prod-keyvault-001',
        resource_type: 'Microsoft.KeyVault/vaults',
        resource_group: 'prod-rg',
        permissions: [],
        role_definition: 'Key Vault Crypto Officer',
      },
    ],
    user_access: [
      { user_id: 'u-001', user_name: 'Sarah Chen', user_email: 'sarah.chen@contoso.com', role: 'Key Vault Administrator', object_type: 'user' },
      { user_id: 'u-002', user_name: 'Ops Team', user_email: 'ops@contoso.com', role: 'Reader', object_type: 'group' },
    ],
    recommended_owners: [
      { user_id: 'u-001', user_name: 'Sarah Chen', user_email: 'sarah.chen@contoso.com', confidence: 0.88, reason: 'Key Vault Administrator with recent activity on prod-keyvault-001' },
      { user_id: 'u-002', user_name: 'Mike Rodriguez', user_email: 'mike.rodriguez@contoso.com', confidence: 0.62, reason: 'Resource group owner for prod-rg' },
    ],
    enabled: true,
    tags: { environment: 'production' },
    days_until_expiration: -478,
    days_since_rotation: 663,
    is_expired: true,
  },

  // ── 2. CRITICAL – SP secret expiring in 3 days, broad RBAC access ─────────
  {
    id: 'nhi-002',
    name: 'DataPipelineSecret',
    display_name: 'sp-data-pipeline › DataPipelineSecret',
    nhi_type: 'service_principal_secret',
    source: 'sp-data-pipeline',
    source_id: 'bbbb-1234',
    sp_name: 'sp-data-pipeline',
    sp_app_id: 'cccc-5678',
    owner: 'Alex Johnson',
    owner_email: 'alex.johnson@contoso.com',
    has_owner: true,
    created_date: '2024-05-01T00:00:00Z',
    expiration_date: '2026-05-06T00:00:00Z',
    last_rotation_date: '2024-05-01T00:00:00Z',
    risk_score: 92,
    risk_level: 'critical',
    risk_factors: [
      'Expires in 3 day(s) — CRITICAL',
      'Last rotated 732 days ago (>1 year)',
      'Broad access: 5 resources',
    ],
    rotation_recommendation:
      'URGENT: Expires in 3 days. Rotate immediately to prevent service disruption.',
    rotation_priority: 1,
    resource_access: [
      { resource_id: '/sub/aaaa/rg/data-rg/providers/Microsoft.Storage/storageAccounts/datastorage', resource_name: 'datastorage', resource_type: 'Microsoft.Storage/storageAccounts', resource_group: 'data-rg', permissions: [], role_definition: 'Storage Blob Data Contributor' },
      { resource_id: '/sub/aaaa/rg/data-rg/providers/Microsoft.KeyVault/vaults/data-kv', resource_name: 'data-kv', resource_type: 'Microsoft.KeyVault/vaults', resource_group: 'data-rg', permissions: [], role_definition: 'Key Vault Secrets User' },
      { resource_id: '/sub/aaaa/rg/data-rg/providers/Microsoft.Sql/servers/sql-prod', resource_name: 'sql-prod', resource_type: 'Microsoft.Sql/servers', resource_group: 'data-rg', permissions: [], role_definition: 'SQL DB Contributor' },
      { resource_id: '/sub/aaaa/rg/data-rg/providers/Microsoft.ServiceBus/namespaces/bus-prod', resource_name: 'bus-prod', resource_type: 'Microsoft.ServiceBus/namespaces', resource_group: 'data-rg', permissions: [], role_definition: 'Azure Service Bus Data Owner' },
      { resource_id: '/sub/aaaa/rg/data-rg/providers/Microsoft.EventHub/namespaces/eh-prod', resource_name: 'eh-prod', resource_type: 'Microsoft.EventHub/namespaces', resource_group: 'data-rg', permissions: [], role_definition: 'Azure Event Hubs Data Owner' },
    ],
    user_access: [
      { user_id: 'u-003', user_name: 'Alex Johnson', user_email: 'alex.johnson@contoso.com', role: 'Application Owner', object_type: 'user' },
    ],
    recommended_owners: [],
    graph_permissions: [
      { value: 'Directory.Read.All',    permission_type: 'Application' },
      { value: 'Files.ReadWrite.All',   permission_type: 'Application' },
      { value: 'Sites.Read.All',        permission_type: 'Application' },
      { value: 'Group.Read.All',        permission_type: 'Application' },
    ],
    enabled: true,
    tags: { team: 'data-engineering', environment: 'production' },
    days_until_expiration: 3,
    days_since_rotation: 732,
    is_expired: false,
  },

  // ── 3. HIGH – KV secret, no rotation in 210 days, no owner ─────────────────
  {
    id: 'nhi-003',
    name: 'stripe-api-key',
    display_name: 'stripe-api-key',
    nhi_type: 'key_vault_secret',
    source: 'app-keyvault-002',
    source_id: '/subscriptions/aaaa/resourceGroups/app-rg/providers/Microsoft.KeyVault/vaults/app-keyvault-002',
    vault_name: 'app-keyvault-002',
    owner: null,
    owner_email: null,
    has_owner: false,
    created_date: '2025-05-01T00:00:00Z',
    expiration_date: '2027-05-01T00:00:00Z',
    last_rotation_date: '2025-10-05T00:00:00Z',
    risk_score: 55,
    risk_level: 'high',
    risk_factors: [
      'No owner assigned',
      'Last rotated 210 days ago (>6 months)',
      'No expiration date set',
    ],
    rotation_recommendation:
      'CRITICAL: Assign an owner and rotate within 24 hours. Unowned credentials with high risk scores have no accountability.',
    rotation_priority: 2,
    resource_access: [],
    user_access: [
      { user_id: 'u-004', user_name: 'Web App Service', user_email: '', role: 'Key Vault Secrets User', object_type: 'service_principal' },
    ],
    recommended_owners: [
      { user_id: 'u-005', user_name: 'Priya Patel', user_email: 'priya.patel@contoso.com', confidence: 0.72, reason: 'Has access policy on vault app-keyvault-002' },
      { user_id: 'u-006', user_name: 'David Kim', user_email: 'david.kim@contoso.com', confidence: 0.55, reason: 'Frequent operator on related resources in app-rg' },
    ],
    enabled: true,
    tags: { environment: 'production', service: 'payments' },
    days_until_expiration: 363,
    days_since_rotation: 210,
    is_expired: false,
  },

  // ── 4. HIGH – SP cert expiring in 22 days ──────────────────────────────────
  {
    id: 'nhi-004',
    name: 'AuthServiceCert',
    display_name: 'sp-auth-service › AuthServiceCert',
    nhi_type: 'service_principal_certificate',
    source: 'sp-auth-service',
    source_id: 'dddd-9012',
    sp_name: 'sp-auth-service',
    sp_app_id: 'eeee-3456',
    owner: 'Priya Patel',
    owner_email: 'priya.patel@contoso.com',
    has_owner: true,
    created_date: '2024-05-11T00:00:00Z',
    expiration_date: '2026-05-25T00:00:00Z',
    last_rotation_date: '2024-05-11T00:00:00Z',
    risk_score: 70,
    risk_level: 'critical',
    risk_factors: [
      'Expires in 22 days',
      'Last rotated 722 days ago (>1 year)',
      'Read access to 1 resource(s)',
    ],
    rotation_recommendation:
      'Rotate within 7 days. Expiring in 22 days — plan rotation now.',
    rotation_priority: 3,
    resource_access: [
      { resource_id: '/sub/aaaa/rg/auth-rg/providers/Microsoft.Web/sites/auth-api', resource_name: 'auth-api', resource_type: 'Microsoft.Web/sites', resource_group: 'auth-rg', permissions: [], role_definition: 'Website Contributor' },
    ],
    user_access: [
      { user_id: 'u-005', user_name: 'Priya Patel', user_email: 'priya.patel@contoso.com', role: 'Owner', object_type: 'user' },
    ],
    recommended_owners: [],
    graph_permissions: [
      { value: 'User.Read.All',             permission_type: 'Application' },
      { value: 'Directory.Read.All',        permission_type: 'Application' },
      { value: 'Group.Read.All',            permission_type: 'Application' },
      { value: 'Application.ReadWrite.All', permission_type: 'Application' },
    ],
    enabled: true,
    tags: { team: 'platform', environment: 'production' },
    days_until_expiration: 22,
    days_since_rotation: 722,
    is_expired: false,
  },

  // ── 5. MEDIUM – KV key, not rotated in 110 days ──────────────────────────
  {
    id: 'nhi-005',
    name: 'backup-encryption-key',
    display_name: 'backup-encryption-key',
    nhi_type: 'key_vault_key',
    source: 'backup-keyvault-003',
    source_id: '/subscriptions/aaaa/resourceGroups/infra-rg/providers/Microsoft.KeyVault/vaults/backup-keyvault-003',
    vault_name: 'backup-keyvault-003',
    owner: 'Sarah Chen',
    owner_email: 'sarah.chen@contoso.com',
    has_owner: true,
    created_date: '2025-01-15T00:00:00Z',
    expiration_date: '2027-01-15T00:00:00Z',
    last_rotation_date: '2026-01-13T00:00:00Z',
    risk_score: 30,
    risk_level: 'medium',
    risk_factors: [
      'Last rotated 110 days ago (>3 months)',
      'Read access to 1 resource(s)',
    ],
    rotation_recommendation: 'Plan rotation within 90 days. Meets minimum requirements but overdue.',
    rotation_priority: 4,
    resource_access: [
      { resource_id: '/sub/aaaa/rg/infra-rg/providers/Microsoft.RecoveryServices/vaults/backup-vault', resource_name: 'backup-vault', resource_type: 'Microsoft.RecoveryServices/vaults', resource_group: 'infra-rg', permissions: [], role_definition: 'Backup Contributor' },
    ],
    user_access: [
      { user_id: 'u-001', user_name: 'Sarah Chen', user_email: 'sarah.chen@contoso.com', role: 'Key Vault Crypto Officer', object_type: 'user' },
    ],
    recommended_owners: [],
    enabled: true,
    tags: { environment: 'production', team: 'infrastructure' },
    days_until_expiration: 622,
    days_since_rotation: 110,
    is_expired: false,
  },

  // ── 6. MEDIUM – KV secret with owner, expiring in 68 days ─────────────────
  {
    id: 'nhi-006',
    name: 'sendgrid-api-key',
    display_name: 'sendgrid-api-key',
    nhi_type: 'key_vault_secret',
    source: 'app-keyvault-002',
    source_id: '/subscriptions/aaaa/resourceGroups/app-rg/providers/Microsoft.KeyVault/vaults/app-keyvault-002',
    vault_name: 'app-keyvault-002',
    owner: 'David Kim',
    owner_email: 'david.kim@contoso.com',
    has_owner: true,
    created_date: '2024-08-10T00:00:00Z',
    expiration_date: '2026-07-10T00:00:00Z',
    last_rotation_date: '2025-08-10T00:00:00Z',
    risk_score: 28,
    risk_level: 'medium',
    risk_factors: [
      'Expires in 68 days',
      'Last rotated 266 days ago (>6 months)',
    ],
    rotation_recommendation: 'Plan rotation within 90 days. Meets minimum requirements but overdue.',
    rotation_priority: 4,
    resource_access: [],
    user_access: [
      { user_id: 'u-006', user_name: 'David Kim', user_email: 'david.kim@contoso.com', role: 'Key Vault Secrets Officer', object_type: 'user' },
    ],
    recommended_owners: [],
    enabled: true,
    tags: { environment: 'production', service: 'email' },
    days_until_expiration: 68,
    days_since_rotation: 266,
    is_expired: false,
  },

  // ── 7. LOW – SP secret, recently rotated, has owner ───────────────────────
  {
    id: 'nhi-007',
    name: 'MonitoringAgentSecret',
    display_name: 'sp-monitoring-agent › MonitoringAgentSecret',
    nhi_type: 'service_principal_secret',
    source: 'sp-monitoring-agent',
    source_id: 'ffff-7890',
    sp_name: 'sp-monitoring-agent',
    sp_app_id: 'gggg-1234',
    owner: 'Ops Team',
    owner_email: 'ops@contoso.com',
    has_owner: true,
    created_date: '2026-03-01T00:00:00Z',
    expiration_date: '2028-03-01T00:00:00Z',
    last_rotation_date: '2026-03-01T00:00:00Z',
    risk_score: 12,
    risk_level: 'low',
    risk_factors: [
      'Last rotated 63 days ago',
    ],
    rotation_recommendation: 'Low priority. Review during next scheduled rotation cycle (recommended every 90 days).',
    rotation_priority: 5,
    resource_access: [
      { resource_id: '/sub/aaaa/rg/infra-rg/providers/Microsoft.Insights/components/appinsights', resource_name: 'appinsights', resource_type: 'Microsoft.Insights/components', resource_group: 'infra-rg', permissions: [], role_definition: 'Monitoring Contributor' },
    ],
    user_access: [
      { user_id: 'u-007', user_name: 'Ops Team', user_email: 'ops@contoso.com', role: 'Owner', object_type: 'group' },
    ],
    recommended_owners: [],
    graph_permissions: [
      { value: 'AuditLog.Read.All',          permission_type: 'Application' },
      { value: 'Reports.Read.All',           permission_type: 'Application' },
      { value: 'Directory.Read.All',         permission_type: 'Application' },
      { value: 'RoleManagement.Read.All',    permission_type: 'Application' },
    ],
    enabled: true,
    tags: { team: 'ops', environment: 'production' },
    days_until_expiration: 668,
    days_since_rotation: 63,
    is_expired: false,
  },

  // ── 8. HIGH – KV certificate, no owner, expiring in 14 days ───────────────
  {
    id: 'nhi-008',
    name: 'api-tls-cert',
    display_name: 'api-tls-cert',
    nhi_type: 'key_vault_certificate',
    source: 'prod-keyvault-001',
    source_id: '/subscriptions/aaaa/resourceGroups/prod-rg/providers/Microsoft.KeyVault/vaults/prod-keyvault-001',
    vault_name: 'prod-keyvault-001',
    owner: null,
    owner_email: null,
    has_owner: false,
    created_date: '2025-05-17T00:00:00Z',
    expiration_date: '2026-05-17T00:00:00Z',
    last_rotation_date: '2025-05-17T00:00:00Z',
    risk_score: 78,
    risk_level: 'critical',
    risk_factors: [
      'Expires in 14 days',
      'No owner assigned',
      'Last rotated 351 days ago (>6 months)',
    ],
    rotation_recommendation:
      'CRITICAL: Assign an owner and rotate within 24 hours. TLS certificate is expiring in 14 days.',
    rotation_priority: 1,
    resource_access: [
      { resource_id: '/sub/aaaa/rg/prod-rg/providers/Microsoft.Web/sites/prod-api', resource_name: 'prod-api', resource_type: 'Microsoft.Web/sites', resource_group: 'prod-rg', permissions: [], role_definition: 'Website Contributor' },
    ],
    user_access: [],
    recommended_owners: [
      { user_id: 'u-001', user_name: 'Sarah Chen', user_email: 'sarah.chen@contoso.com', confidence: 0.80, reason: 'Key Vault Administrator on prod-keyvault-001' },
      { user_id: 'u-002', user_name: 'Mike Rodriguez', user_email: 'mike.rodriguez@contoso.com', confidence: 0.60, reason: 'Resource group owner for prod-rg' },
    ],
    enabled: true,
    tags: { environment: 'production' },
    days_until_expiration: 14,
    days_since_rotation: 351,
    is_expired: false,
  },

  // ── 9. LOW – KV key, healthy, rotation policy set ─────────────────────────
  {
    id: 'nhi-009',
    name: 'dev-signing-key',
    display_name: 'dev-signing-key',
    nhi_type: 'key_vault_key',
    source: 'dev-keyvault-004',
    source_id: '/subscriptions/aaaa/resourceGroups/dev-rg/providers/Microsoft.KeyVault/vaults/dev-keyvault-004',
    vault_name: 'dev-keyvault-004',
    owner: 'Alex Johnson',
    owner_email: 'alex.johnson@contoso.com',
    has_owner: true,
    created_date: '2026-01-01T00:00:00Z',
    expiration_date: '2028-01-01T00:00:00Z',
    last_rotation_date: '2026-04-01T00:00:00Z',
    risk_score: 8,
    risk_level: 'low',
    risk_factors: ['Last rotated 32 days ago'],
    rotation_recommendation: 'Low priority. Review during next scheduled rotation cycle (recommended every 90 days).',
    rotation_priority: 5,
    resource_access: [],
    user_access: [
      { user_id: 'u-003', user_name: 'Alex Johnson', user_email: 'alex.johnson@contoso.com', role: 'Key Vault Crypto User', object_type: 'user' },
    ],
    recommended_owners: [],
    enabled: true,
    tags: { environment: 'development', team: 'platform' },
    rotation_policy: 'P90D',
    days_until_expiration: 608,
    days_since_rotation: 32,
    is_expired: false,
  },
]

export function computeStats(nhis: NHI[]) {
  const total = nhis.length
  const critical = nhis.filter(n => n.risk_level === 'critical').length
  const high     = nhis.filter(n => n.risk_level === 'high').length
  const medium   = nhis.filter(n => n.risk_level === 'medium').length
  const low      = nhis.filter(n => n.risk_level === 'low').length
  const no_owner = nhis.filter(n => !n.has_owner).length
  const expired  = nhis.filter(n => n.is_expired).length
  const expiring_7_days  = nhis.filter(n => !n.is_expired && n.days_until_expiration != null && n.days_until_expiration <= 7).length
  const expiring_30_days = nhis.filter(n => !n.is_expired && n.days_until_expiration != null && n.days_until_expiration <= 30).length

  const withRotation = nhis.filter(n => n.days_since_rotation != null)
  const avg_days_since_rotation = withRotation.length
    ? Math.round(withRotation.reduce((s, n) => s + (n.days_since_rotation ?? 0), 0) / withRotation.length)
    : 0

  // Compliance = % that have owner AND were rotated in <90 days
  const compliant = nhis.filter(n => n.has_owner && (n.days_since_rotation == null ? false : n.days_since_rotation <= 90)).length
  const compliance_score = total ? Math.round((compliant / total) * 100) : 0

  const by_type: Record<string, number> = {}
  for (const n of nhis) {
    by_type[n.nhi_type] = (by_type[n.nhi_type] ?? 0) + 1
  }

  return { total, critical, high, medium, low, no_owner, expired, expiring_7_days, expiring_30_days, avg_days_since_rotation, compliance_score, by_type }
}
