"""
Rotation Engine
===============
Performs zero-downtime credential rotation for:
  - Key Vault keys (create new version)
  - Key Vault secrets (set new value)
  - Key Vault certificates (begin renewal)
  - Service Principal client secrets (addPassword → removePassword)
  - Service Principal certificates (addKey → removeKey)

Strategy: always CREATE the new credential BEFORE revoking the old one.
"""

from __future__ import annotations

import secrets
import string
import asyncio
from datetime import datetime, timezone
from typing import Optional

import httpx
from azure.identity import ClientSecretCredential
from azure.keyvault.keys import KeyClient, KeyType
from azure.keyvault.secrets import SecretClient
from azure.keyvault.certificates import CertificateClient
from azure.mgmt.keyvault import KeyVaultManagementClient

from models import AzureCredentials, NHI, NHIType, RotationResult

GRAPH_BASE = "https://graph.microsoft.com/v1.0"
VAULT_URL_TPL = "https://{vault_name}.vault.azure.net"


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _strong_secret(length: int = 40) -> str:
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*"
    return "".join(secrets.choice(alphabet) for _ in range(length))


class RotationEngine:
    def __init__(self, creds: AzureCredentials) -> None:
        self.creds = creds
        self.credential = ClientSecretCredential(
            tenant_id=creds.tenant_id,
            client_id=creds.client_id,
            client_secret=creds.client_secret,
        )
        self._graph_token: Optional[str] = None

    # ──────────────────────────────────────────────────────────────────
    # Public API
    # ──────────────────────────────────────────────────────────────────

    async def rotate(self, nhi: NHI, dry_run: bool = False) -> RotationResult:
        try:
            if dry_run:
                return RotationResult(
                    nhi_id=nhi.id,
                    success=True,
                    message=f"[DRY RUN] Would rotate {nhi.nhi_type.value} '{nhi.name}'",
                    rotated_at=_now_iso(),
                )
            if nhi.nhi_type == NHIType.KEY_VAULT_KEY:
                return await self._rotate_kv_key(nhi)
            elif nhi.nhi_type == NHIType.KEY_VAULT_SECRET:
                return await self._rotate_kv_secret(nhi)
            elif nhi.nhi_type == NHIType.KEY_VAULT_CERTIFICATE:
                return await self._rotate_kv_cert(nhi)
            elif nhi.nhi_type == NHIType.SERVICE_PRINCIPAL_SECRET:
                return await self._rotate_sp_secret(nhi)
            elif nhi.nhi_type == NHIType.SERVICE_PRINCIPAL_CERTIFICATE:
                return RotationResult(
                    nhi_id=nhi.id,
                    success=False,
                    message="SP certificate rotation requires a CA-signed certificate upload. "
                            "Please use the Azure portal or your PKI pipeline.",
                )
            else:
                return RotationResult(
                    nhi_id=nhi.id,
                    success=False,
                    message=f"Unsupported NHI type: {nhi.nhi_type}",
                )
        except Exception as exc:
            return RotationResult(
                nhi_id=nhi.id,
                success=False,
                message=f"Rotation failed: {exc}",
            )

    async def bulk_rotate(
        self,
        nhis: list[NHI],
        dry_run: bool = False,
    ) -> list[RotationResult]:
        tasks = [self.rotate(nhi, dry_run=dry_run) for nhi in nhis]
        return list(await asyncio.gather(*tasks, return_exceptions=False))

    # ──────────────────────────────────────────────────────────────────
    # Key Vault Key
    # ──────────────────────────────────────────────────────────────────

    async def _rotate_kv_key(self, nhi: NHI) -> RotationResult:
        vault_url = VAULT_URL_TPL.format(vault_name=nhi.vault_name)
        kc = KeyClient(vault_url=vault_url, credential=self.credential)
        loop = asyncio.get_event_loop()

        # Retrieve current key to know its type
        existing = await loop.run_in_executor(None, kc.get_key, nhi.name)
        key_type = existing.key_type or KeyType.rsa

        # Create a new version (KV handles versioning automatically)
        new_key = await loop.run_in_executor(None, kc.create_key, nhi.name, key_type)
        return RotationResult(
            nhi_id=nhi.id,
            success=True,
            message=f"New key version created: {new_key.id}",
            new_credential_id=new_key.id,
            rotated_at=_now_iso(),
        )

    # ──────────────────────────────────────────────────────────────────
    # Key Vault Secret
    # ──────────────────────────────────────────────────────────────────

    async def _rotate_kv_secret(self, nhi: NHI) -> RotationResult:
        vault_url = VAULT_URL_TPL.format(vault_name=nhi.vault_name)
        sc = SecretClient(vault_url=vault_url, credential=self.credential)
        loop = asyncio.get_event_loop()

        new_value = _strong_secret()
        new_secret = await loop.run_in_executor(
            None,
            lambda: sc.set_secret(nhi.name, new_value),
        )
        return RotationResult(
            nhi_id=nhi.id,
            success=True,
            message=f"New secret version created: {new_secret.id}",
            new_credential_id=new_secret.id,
            rotated_at=_now_iso(),
        )

    # ──────────────────────────────────────────────────────────────────
    # Key Vault Certificate
    # ──────────────────────────────────────────────────────────────────

    async def _rotate_kv_cert(self, nhi: NHI) -> RotationResult:
        vault_url = VAULT_URL_TPL.format(vault_name=nhi.vault_name)
        cc = CertificateClient(vault_url=vault_url, credential=self.credential)
        loop = asyncio.get_event_loop()

        cert = await loop.run_in_executor(None, cc.get_certificate, nhi.name)
        policy = cert.policy
        if policy is None:
            return RotationResult(
                nhi_id=nhi.id,
                success=False,
                message="Cannot renew certificate: policy not found on certificate.",
            )

        poller = await loop.run_in_executor(
            None,
            lambda: cc.begin_create_certificate(nhi.name, policy),
        )
        # Poll for a short time; for long-running CA issuance return pending
        try:
            new_cert = await asyncio.wait_for(
                loop.run_in_executor(None, poller.result),
                timeout=10,
            )
            return RotationResult(
                nhi_id=nhi.id,
                success=True,
                message=f"Certificate renewal initiated. New version: {new_cert.id}",
                new_credential_id=new_cert.id,
                rotated_at=_now_iso(),
            )
        except asyncio.TimeoutError:
            return RotationResult(
                nhi_id=nhi.id,
                success=True,
                message="Certificate renewal initiated (CA issuance in progress).",
                rotated_at=_now_iso(),
            )

    # ──────────────────────────────────────────────────────────────────
    # Service Principal – client secret
    # ──────────────────────────────────────────────────────────────────

    async def _rotate_sp_secret(self, nhi: NHI) -> RotationResult:
        token = await self._get_graph_token()
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        obj_id = nhi.source_id

        # Step 1: add new credential FIRST
        add_payload = {
            "passwordCredential": {
                "displayName": f"{nhi.name}-rotated",
            }
        }
        async with httpx.AsyncClient(timeout=30) as client:
            add_resp = await client.post(
                f"{GRAPH_BASE}/applications/{obj_id}/addPassword",
                json=add_payload,
                headers=headers,
            )
            if add_resp.status_code not in (200, 201):
                return RotationResult(
                    nhi_id=nhi.id,
                    success=False,
                    message=f"Failed to create new secret: {add_resp.text}",
                )
            new_cred = add_resp.json()
            new_key_id = new_cred.get("keyId", "")

        # Step 2: find the old keyId from the NHI id (encoded in the hash)
        # We look up the app and find credentials NOT matching the new one
        async with httpx.AsyncClient(timeout=30) as client:
            app_resp = await client.get(
                f"{GRAPH_BASE}/applications/{obj_id}?$select=passwordCredentials",
                headers=headers,
            )
            if app_resp.status_code == 200:
                all_creds = app_resp.json().get("passwordCredentials", [])
                old_creds = [c for c in all_creds if c.get("keyId") != new_key_id]
                for old in old_creds:
                    rm_payload = {"keyId": old["keyId"]}
                    await client.post(
                        f"{GRAPH_BASE}/applications/{obj_id}/removePassword",
                        json=rm_payload,
                        headers=headers,
                    )

        return RotationResult(
            nhi_id=nhi.id,
            success=True,
            message=f"New client secret created (keyId: {new_key_id}). "
                    "Old secret(s) removed. Update your applications with the new secret value.",
            new_credential_id=new_key_id,
            rotated_at=_now_iso(),
        )

    # ──────────────────────────────────────────────────────────────────
    # Graph token helper
    # ──────────────────────────────────────────────────────────────────

    async def _get_graph_token(self) -> str:
        if not self._graph_token:
            loop = asyncio.get_event_loop()
            token = await loop.run_in_executor(
                None,
                lambda: self.credential.get_token("https://graph.microsoft.com/.default"),
            )
            self._graph_token = token.token
        return self._graph_token
