from __future__ import annotations
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime
from enum import Enum


class NHIType(str, Enum):
    KEY_VAULT_KEY = "key_vault_key"
    KEY_VAULT_SECRET = "key_vault_secret"
    KEY_VAULT_CERTIFICATE = "key_vault_certificate"
    SERVICE_PRINCIPAL_SECRET = "service_principal_secret"
    SERVICE_PRINCIPAL_CERTIFICATE = "service_principal_certificate"


class RiskLevel(str, Enum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class ResourceAccess(BaseModel):
    resource_id: str
    resource_name: str
    resource_type: str
    resource_group: str
    permissions: List[str] = []
    role_definition: str


class UserAccess(BaseModel):
    user_id: str
    user_name: str
    user_email: str
    role: str
    object_type: str = "user"  # user | group | service_principal


class RecommendedOwner(BaseModel):
    user_id: str
    user_name: str
    user_email: str
    confidence: float  # 0.0 – 1.0
    reason: str


class NHI(BaseModel):
    id: str
    name: str
    display_name: str
    nhi_type: NHIType
    source: str           # vault name or SP app display name
    source_id: str        # full ARM / object ID
    vault_name: Optional[str] = None
    sp_name: Optional[str] = None
    sp_app_id: Optional[str] = None   # client id (GUID)

    # Ownership
    owner: Optional[str] = None
    owner_email: Optional[str] = None
    has_owner: bool = False

    # Dates (stored as ISO strings so they survive JSON round-trips)
    created_date: Optional[str] = None
    expiration_date: Optional[str] = None
    last_rotation_date: Optional[str] = None

    # Risk
    risk_score: float = 0
    risk_level: RiskLevel = RiskLevel.LOW
    risk_factors: List[str] = []
    rotation_recommendation: str = ""
    rotation_priority: int = 5   # 1 = immediate … 5 = monitor

    # Access mapping
    resource_access: List[ResourceAccess] = []
    user_access: List[UserAccess] = []

    # Recommended owners (max 2)
    recommended_owners: List[RecommendedOwner] = []

    # Meta
    enabled: bool = True
    tags: Dict[str, str] = {}
    rotation_policy: Optional[str] = None
    days_until_expiration: Optional[int] = None
    days_since_rotation: Optional[int] = None
    is_expired: bool = False


class AzureCredentials(BaseModel):
    tenant_id: str
    client_id: str
    client_secret: str
    subscription_id: str


class RotationRequest(BaseModel):
    nhi_ids: List[str]
    credentials: AzureCredentials
    dry_run: bool = False
    nhis: Optional[List[Any]] = None  # supplied by frontend when NHIs are not in backend cache


class DiscoveryStatus(BaseModel):
    session_id: str
    status: str = "running"   # running | completed | failed
    progress: int = 0
    message: str = ""
    nhi_count: int = 0
    sp_log: List[str] = []
    started_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat())
    completed_at: Optional[str] = None


class RotationResult(BaseModel):
    nhi_id: str
    success: bool
    message: str
    new_credential_id: Optional[str] = None
    rotated_at: Optional[str] = None
