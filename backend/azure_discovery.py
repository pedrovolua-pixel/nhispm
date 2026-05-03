"""
Azure Discovery Module
======================
Discovers Key Vault NHIs (keys, secrets, certificates) and Service Principal
NHIs (client secrets, certificates) from a target Azure tenant.

Authentication: ClientSecretCredential (tenant_id + client_id + client_secret).
Requires the following permissions on the service principal used for discovery:
  - Key Vault Reader + Key Vault Secrets User (or higher) on each vault
  - Microsoft Graph: Application.Read.All, Directory.Read.All
  - Azure RBAC: Reader on subscription (for role-assignment enrichment)
"""

from __future__ import annotations

import asyncio
import hashlib
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Callable, Dict, Any

import httpx
from azure.identity import ClientSecretCredential
from azure.mgmt.keyvault import KeyVaultManagementClient
from azure.keyvault.keys import KeyClient
from azure.keyvault.secrets import SecretClient
from azure.keyvault.certificates import CertificateClient
from azure.mgmt.authorization import AuthorizationManagementClient

from models import (
    NHI, NHIType, AzureCredentials,
    ResourceAccess, UserAccess, RecommendedOwner,
)

GRAPH_BASE = "https://graph.microsoft.com/v1.0"
ARM_BASE = "https://management.azure.com"


# ─────────────────────────────────────────────────────────────────────────────
# Helper: convert Azure SDK datetime to ISO string
# ─────────────────────────────────────────────────────────────────────────────
def _iso(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.isoformat()


def _make_id(*parts: str) -> str:
    return hashlib.md5("/".join(parts).encode()).hexdigest()


def _resource_group_from_arm_id(resource_id: str) -> Optional[str]:
    parts = resource_id.strip("/").split("/")
    try:
        rg_index = parts.index("resourceGroups") + 1
    except ValueError:
        return None
    if rg_index >= len(parts):
        return None
    return parts[rg_index]


class AzureDiscovery:
    def __init__(self, creds: AzureCredentials) -> None:
        self.creds = creds
        self.credential = ClientSecretCredential(
            tenant_id=creds.tenant_id,
            client_id=creds.client_id,
            client_secret=creds.client_secret,
        )
        self.sub_id = creds.subscription_id
        self._graph_token: Optional[str] = None
        self._arm_token: Optional[str] = None

    # ──────────────────────────────────────────────────────────────────
    # Entry point
    # ──────────────────────────────────────────────────────────────────

    async def discover_all(
        self,
        on_progress: Optional[Callable[[int, str], None]] = None,
        on_sp_found: Optional[Callable[[str], None]] = None,
    ) -> List[NHI]:
        nhis: List[NHI] = []

        self._progress(on_progress, 10, "Authenticating with Azure…")
        await self._prefetch_tokens()

        self._progress(on_progress, 20, "Scanning Key Vaults…")
        kv_nhis = await self._discover_key_vaults()
        nhis.extend(kv_nhis)

        self._progress(on_progress, 50, f"{len(kv_nhis)} Key Vault NHIs found. Scanning Service Principals…")
        sp_nhis = await self._discover_service_principals(on_sp_found=on_sp_found)
        nhis.extend(sp_nhis)

        self._progress(on_progress, 70, f"{len(sp_nhis)} SP NHIs found. Enriching role assignments…")
        await self._enrich_roles(nhis)

        self._progress(on_progress, 80, "Recommending owners for unowned NHIs…")
        await self._enrich_owner_recommendations(nhis)

        self._progress(on_progress, 90, "Finalising inventory…")
        return nhis

    # ──────────────────────────────────────────────────────────────────
    # Key Vault discovery
    # ──────────────────────────────────────────────────────────────────

    async def _discover_key_vaults(self) -> List[NHI]:
        nhis: List[NHI] = []
        try:
            kv_mgmt = KeyVaultManagementClient(self.credential, self.sub_id)
            vaults = list(kv_mgmt.vaults.list())
        except Exception:
            return nhis

        for vault_item in vaults:
            vault_name = vault_item.name
            vault_id = vault_item.id or ""
            vault_rg = _resource_group_from_arm_id(vault_id)
            if not vault_name or not vault_rg:
                continue

            try:
                vault = kv_mgmt.vaults.get(vault_rg, vault_name)
            except Exception:
                continue

            vault_url = vault.properties.vault_uri
            tags: Dict[str, str] = {k: v for k, v in (vault.tags or {}).items()}
            owner_name = tags.get("owner") or tags.get("Owner")
            owner_email = tags.get("owner_email") or tags.get("OwnerEmail")

            # Keys
            try:
                kc = KeyClient(vault_url=vault_url, credential=self.credential)
                for kp in kc.list_properties_of_keys():
                    nhis.append(NHI(
                        id=_make_id(vault_name, "keys", kp.name),
                        name=kp.name,
                        display_name=kp.name,
                        nhi_type=NHIType.KEY_VAULT_KEY,
                        source=vault_name,
                        source_id=vault_id,
                        vault_name=vault_name,
                        owner=owner_name,
                        owner_email=owner_email,
                        has_owner=bool(owner_name),
                        created_date=_iso(kp.created_on),
                        expiration_date=_iso(kp.expires_on),
                        last_rotation_date=_iso(kp.updated_on),
                        enabled=kp.enabled if kp.enabled is not None else True,
                        tags=tags,
                    ))
            except Exception:
                pass

            # Secrets
            try:
                sc = SecretClient(vault_url=vault_url, credential=self.credential)
                for sp in sc.list_properties_of_secrets():
                    nhis.append(NHI(
                        id=_make_id(vault_name, "secrets", sp.name),
                        name=sp.name,
                        display_name=sp.name,
                        nhi_type=NHIType.KEY_VAULT_SECRET,
                        source=vault_name,
                        source_id=vault_id,
                        vault_name=vault_name,
                        owner=owner_name,
                        owner_email=owner_email,
                        has_owner=bool(owner_name),
                        created_date=_iso(sp.created_on),
                        expiration_date=_iso(sp.expires_on),
                        last_rotation_date=_iso(sp.updated_on),
                        enabled=sp.enabled if sp.enabled is not None else True,
                        tags=tags,
                    ))
            except Exception:
                pass

            # Certificates
            try:
                cc = CertificateClient(vault_url=vault_url, credential=self.credential)
                for cp in cc.list_properties_of_certificates():
                    nhis.append(NHI(
                        id=_make_id(vault_name, "certificates", cp.name),
                        name=cp.name,
                        display_name=cp.name,
                        nhi_type=NHIType.KEY_VAULT_CERTIFICATE,
                        source=vault_name,
                        source_id=vault_id,
                        vault_name=vault_name,
                        owner=owner_name,
                        owner_email=owner_email,
                        has_owner=bool(owner_name),
                        created_date=_iso(cp.created_on),
                        expiration_date=_iso(cp.expires_on),
                        last_rotation_date=_iso(cp.updated_on),
                        enabled=cp.enabled if cp.enabled is not None else True,
                        tags=tags,
                    ))
            except Exception:
                pass

        return nhis

    # ──────────────────────────────────────────────────────────────────
    # Service Principal discovery (Microsoft Graph)
    # ──────────────────────────────────────────────────────────────────

    async def _discover_service_principals(
        self,
        on_sp_found: Optional[Callable[[str], None]] = None,
    ) -> List[NHI]:
        nhis: List[NHI] = []
        try:
            data = await self._graph_get(
                "/applications?$top=999"
                "&$select=id,appId,displayName,createdDateTime,"
                "passwordCredentials,keyCredentials"
            )
        except Exception:
            return nhis

        apps = data.get("value", [])
        for app in apps:
            obj_id: str = app.get("id", "")
            app_id: str = app.get("appId", "")
            app_name: str = app.get("displayName", obj_id[:8])

            if on_sp_found:
                on_sp_found(app_name)

            # Owners
            owner_name: Optional[str] = None
            owner_email: Optional[str] = None
            try:
                od = await self._graph_get(f"/applications/{obj_id}/owners?$top=5")
                owners = od.get("value", [])
                if owners:
                    o = owners[0]
                    owner_name = o.get("displayName")
                    owner_email = o.get("mail") or o.get("userPrincipalName")
            except Exception:
                pass

            # Client secrets (passwordCredentials)
            for cred in app.get("passwordCredentials", []):
                start = self._parse_graph_dt(cred.get("startDateTime"))
                end = self._parse_graph_dt(cred.get("endDateTime"))
                cred_name = cred.get("displayName") or f"Secret-{(cred.get('keyId') or '')[:8]}"
                nhis.append(NHI(
                    id=_make_id("sp", obj_id, "secret", cred.get("keyId", "")),
                    name=cred_name,
                    display_name=f"{app_name} › {cred_name}",
                    nhi_type=NHIType.SERVICE_PRINCIPAL_SECRET,
                    source=app_name,
                    source_id=obj_id,
                    sp_name=app_name,
                    sp_app_id=app_id,
                    owner=owner_name,
                    owner_email=owner_email,
                    has_owner=bool(owner_name),
                    created_date=_iso(start),
                    expiration_date=_iso(end),
                    last_rotation_date=_iso(start),
                    enabled=True,
                    tags={},
                ))

            # Certificates (keyCredentials)
            for cred in app.get("keyCredentials", []):
                start = self._parse_graph_dt(cred.get("startDateTime"))
                end = self._parse_graph_dt(cred.get("endDateTime"))
                cred_name = cred.get("displayName") or f"Cert-{(cred.get('keyId') or '')[:8]}"
                nhis.append(NHI(
                    id=_make_id("sp", obj_id, "cert", cred.get("keyId", "")),
                    name=cred_name,
                    display_name=f"{app_name} › {cred_name}",
                    nhi_type=NHIType.SERVICE_PRINCIPAL_CERTIFICATE,
                    source=app_name,
                    source_id=obj_id,
                    sp_name=app_name,
                    sp_app_id=app_id,
                    owner=owner_name,
                    owner_email=owner_email,
                    has_owner=bool(owner_name),
                    created_date=_iso(start),
                    expiration_date=_iso(end),
                    last_rotation_date=_iso(start),
                    enabled=True,
                    tags={},
                ))

        return nhis

    # ──────────────────────────────────────────────────────────────────
    # Role-assignment enrichment
    # ──────────────────────────────────────────────────────────────────

    async def _enrich_roles(self, nhis: List[NHI]) -> None:
        try:
            auth = AuthorizationManagementClient(self.credential, self.sub_id)
            all_ra = list(auth.role_assignments.list_for_subscription())
            rd_cache: Dict[str, str] = {}

            for nhi in nhis:
                if nhi.nhi_type not in (
                    NHIType.SERVICE_PRINCIPAL_SECRET,
                    NHIType.SERVICE_PRINCIPAL_CERTIFICATE,
                ):
                    continue

                sp_ras = [ra for ra in all_ra if ra.principal_id == nhi.source_id]
                accesses: List[ResourceAccess] = []
                for ra in sp_ras:
                    scope: str = ra.scope or ""
                    parts = scope.strip("/").split("/")
                    # Determine resource name and type from scope depth
                    if len(parts) >= 8:
                        res_name = parts[-1]
                        res_type = f"{parts[-3]}/{parts[-2]}"
                        rg = parts[3] if len(parts) > 3 else ""
                    elif len(parts) >= 4:
                        res_name = parts[-1]
                        res_type = "Resource Group"
                        rg = parts[-1]
                    else:
                        res_name = "Subscription"
                        res_type = "Subscription"
                        rg = ""

                    rd_id = (ra.role_definition_id or "").split("/")[-1]
                    if rd_id not in rd_cache:
                        try:
                            rd = auth.role_definitions.get_by_id(ra.role_definition_id)
                            rd_cache[rd_id] = rd.role_name or rd_id
                        except Exception:
                            rd_cache[rd_id] = rd_id

                    accesses.append(ResourceAccess(
                        resource_id=scope,
                        resource_name=res_name,
                        resource_type=res_type,
                        resource_group=rg,
                        permissions=[],
                        role_definition=rd_cache.get(rd_id, "Unknown"),
                    ))
                nhi.resource_access = accesses
        except Exception:
            pass

    # ──────────────────────────────────────────────────────────────────
    # Owner recommendations
    # ──────────────────────────────────────────────────────────────────

    async def _enrich_owner_recommendations(self, nhis: List[NHI]) -> None:
        for nhi in nhis:
            if not nhi.has_owner:
                recs = await self._recommend_owners(nhi)
                nhi.recommended_owners = recs[:2]

    async def _recommend_owners(self, nhi: NHI) -> List[RecommendedOwner]:
        recs: List[RecommendedOwner] = []
        seen: set = set()

        # Method 1 – Key Vault access policies (proximity)
        if nhi.vault_name:
            try:
                kv_mgmt = KeyVaultManagementClient(self.credential, self.sub_id)
                vaults = list(kv_mgmt.vaults.list())
                vault_item = next((v for v in vaults if v.name == nhi.vault_name), None)
                if vault_item and vault_item.id:
                    vault_rg = _resource_group_from_arm_id(vault_item.id)
                    if vault_rg:
                        vault = kv_mgmt.vaults.get(vault_rg, nhi.vault_name)
                        if vault.properties.access_policies:
                            for policy in vault.properties.access_policies[:3]:
                                oid = policy.object_id
                                try:
                                    ud = await self._graph_get(
                                        f"/users/{oid}?$select=displayName,mail,userPrincipalName"
                                    )
                                    email = ud.get("mail") or ud.get("userPrincipalName", "")
                                    if email and email not in seen:
                                        seen.add(email)
                                        recs.append(RecommendedOwner(
                                            user_id=oid,
                                            user_name=ud.get("displayName", email),
                                            user_email=email,
                                            confidence=0.75,
                                            reason=f"Has access policy on vault {nhi.vault_name}",
                                        ))
                                except Exception:
                                    pass
            except Exception:
                pass

        # Method 2 – SP owners from Graph (resource proximity)
        if nhi.sp_name and len(recs) < 2:
            try:
                # Find other apps with the same owner as a proxy
                od = await self._graph_get(
                    f"/applications/{nhi.source_id}/owners?$top=3"
                )
                for o in od.get("value", []):
                    email = o.get("mail") or o.get("userPrincipalName", "")
                    if email and email not in seen:
                        seen.add(email)
                        recs.append(RecommendedOwner(
                            user_id=o.get("id", ""),
                            user_name=o.get("displayName", email),
                            user_email=email,
                            confidence=0.80,
                            reason=f"Registered owner of app registration {nhi.sp_name}",
                        ))
            except Exception:
                pass

        return recs[:2]

    # ──────────────────────────────────────────────────────────────────
    # HTTP helpers
    # ──────────────────────────────────────────────────────────────────

    async def _prefetch_tokens(self) -> None:
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(None, self._get_graph_token_sync)
        await loop.run_in_executor(None, self._get_arm_token_sync)

    def _get_graph_token_sync(self) -> None:
        token = self.credential.get_token("https://graph.microsoft.com/.default")
        self._graph_token = token.token

    def _get_arm_token_sync(self) -> None:
        token = self.credential.get_token("https://management.azure.com/.default")
        self._arm_token = token.token

    async def _graph_get(self, path: str) -> Dict[str, Any]:
        if not self._graph_token:
            loop = asyncio.get_event_loop()
            await loop.run_in_executor(None, self._get_graph_token_sync)
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.get(
                f"{GRAPH_BASE}{path}",
                headers={"Authorization": f"Bearer {self._graph_token}"},
            )
            r.raise_for_status()
            return r.json()

    # ──────────────────────────────────────────────────────────────────
    # Utilities
    # ──────────────────────────────────────────────────────────────────

    @staticmethod
    def _parse_graph_dt(val: Optional[str]) -> Optional[datetime]:
        if not val:
            return None
        try:
            return datetime.fromisoformat(val.replace("Z", "+00:00"))
        except Exception:
            return None

    @staticmethod
    def _progress(
        cb: Optional[Callable[[int, str], None]],
        pct: int,
        msg: str,
    ) -> None:
        if cb:
            cb(pct, msg)
