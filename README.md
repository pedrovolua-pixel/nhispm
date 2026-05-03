# NHISPM — NHI Rotation Manager

Discover, score, and rotate **Non-Human Identities (NHIs)** in Azure — focusing on
**Key Vault** credentials (keys, secrets, certificates) and **Service Principal**
credentials (client secrets, certificates).

---

## Quick Start 

### Backend (Python 3.9 +)

```bash
cd backend
pip install -r requirements.txt
../.venv/bin/uvicorn main:app --reload --port 8000
```

### Frontend (Node 18 +)

```bash
cd frontend
npm install
npm run dev          # → http://localhost:5173
```

The Vite dev server proxies `/api/*` to `http://localhost:8000`.

---

## Features

| Feature | Details |
|---|---|
| **Discovery** | Scan all Key Vaults + App Registrations in a subscription |
|  | ![Connect to Azure Tenant](screenshots/connect.png) <br>_Connect to your Azure tenant and scan for all Key Vaults and Service Principals. Progress and discovered principals are shown in real time._ |
| **Risk Scoring** | 0–100 composite score (expiry, rotation age, owner, access breadth) |
|  | ![Dashboard Risk Scoring](screenshots/dashboard.png) <br>_Dashboard displays risk distribution, compliance, and top risk NHIs for immediate action._ |
| **NHI Cards** | Per-credential card: owner, dates, risk factors, recommended owners |
|  | ![NHI Inventory Cards](screenshots/inventory.png) <br>_Each NHI is shown as a card with risk, expiry, owner, and quick actions for access graph and rotation._ |
| **Access Graph** | Mermaid LR diagram: User → NHI → Azure Resources |
|  | _Access Graph visualizes the relationship between users, NHIs, and Azure resources (see app for details)._ |
| **Rotation Workflow** | Zero-downtime process diagram with rollback path |
|  | ![Rotation Workflow](screenshots/rotation.png) <br>_Bulk rotation workflow allows dry-run or live execution, with selection by risk tier and progress tracking._ |
| **Bulk Rotation** | Select by risk tier; dry-run or live execution |
| **Owner Recommendation** | Up to 2 candidates via KV access policies + Graph owners |
| **Demo Mode** | 9 sample NHIs, no Azure credentials required |

---

## Architecture

```
frontend/          React 18 + TypeScript + Vite + Tailwind + Mermaid + Recharts
backend/           Python FastAPI + Azure SDK (Key Vault, Graph, RBAC)
  models.py        Pydantic data models
  risk_engine.py   Composite risk scoring (0-100)
  azure_discovery  Key Vault + Graph API discovery
  rotation_engine  Zero-downtime rotation per NHI type
  main.py          FastAPI app with discovery polling + rotation endpoints
```

---

## Risk Score Breakdown

| Factor | Max Points | Trigger |
|---|---|---|
| Expiration proximity | 40 | Expired = 40, <7d = 35, <30d = 20 … |
| Rotation age | 25 | Never rotated = 25, >365d = 25, >90d = 15 … |
| No owner assigned | 20 | Flat 20 points |
| Resource-access breadth | 15 | ≥5 resources = 15, write/admin = 10, read = 5 |

**Risk Levels:** Critical ≥70 · High ≥45 · Medium ≥20 · Low <20

---

## Required Azure Permissions

| Scope | Permission |
|---|---|
| Microsoft Graph | `Application.Read.All`, `Directory.Read.All` |
| Azure RBAC (subscription) | `Reader` |
| Each Key Vault | `Key Vault Reader` |
| For rotation (KV) | `Key Vault Secrets Officer`, `Key Vault Crypto Officer` |
| For rotation (SP) | `Application.ReadWrite.All` |

---

## Rotation Strategy (Zero-Downtime)

1. **Identify all consumers** of the credential (tags, CMDB, secrets manager).
2. **Create new credential** — before touching the old one.
3. **Update all consumers** with the new value.
4. **Run smoke tests** to verify connectivity.
5. **Grace period (24 h)** — old credential remains active while cached tokens expire.
6. **Revoke old credential** — disable then delete after the grace period.
7. **Audit** — log rotation event to SIEM / ITSM.

If smoke tests fail at step 4 → **rollback**: revert consumers to old credential.

---

## Why This App Is Important

This application automates the discovery, risk assessment, and secure rotation of non-human identities (NHIs) in Azure, including Key Vault secrets, keys, certificates, and Service Principal credentials. By providing visibility, risk scoring, and automated remediation, it helps organizations:

- Reduce the risk of credential compromise and privilege escalation.
- Meet compliance requirements for secret management and rotation.
- Enforce least privilege and zero-downtime credential rotation.
- Streamline audit and reporting for cloud security posture.

## Alignment to Microsoft Best Practices

| Practice/Guideline | How This App Aligns | Reference |
|--------------------|---------------------|-----------|
| **Least Privilege** | Requires only Key Vault Reader, Secrets User, and RBAC Reader roles for discovery and rotation. | [Microsoft: Least Privilege Principle](https://learn.microsoft.com/en-us/azure/security/fundamentals/identity-management-best-practices#apply-the-principle-of-least-privilege) |
| **Automated Secret Rotation** | Implements zero-downtime rotation for secrets, keys, and certificates, always creating new credentials before revoking old ones. | [Microsoft: Key Vault Secret Management](https://learn.microsoft.com/en-us/azure/key-vault/secrets/overview-secret-management) |
| **Credential Expiry and Rotation Policy** | Tracks last rotation date, scores risk, and recommends timely rotation based on policy. | [Microsoft: Manage Key Vault Expiration and Rotation](https://learn.microsoft.com/en-us/azure/key-vault/general/overview-security) |
| **Auditability & Compliance** | Records rotation events, risk factors, and access policies for audit and compliance. | [Microsoft: Azure Key Vault Monitoring](https://learn.microsoft.com/en-us/azure/key-vault/general/monitoring) |
| **RBAC & Access Policy** | Enriches NHI data with RBAC assignments and access policies for better risk assessment. | [Microsoft: Azure RBAC](https://learn.microsoft.com/en-us/azure/role-based-access-control/overview) |

## Mapping to OWASP and NIST

| Standard | Relevant Control | How This App Supports |
|----------|-----------------|----------------------|
| **OWASP ASVS 4.0** | V2.1, V2.2, V4.3 (Secret Storage, Credential Rotation, Audit) | Automates secure storage, rotation, and audit of secrets and credentials. |
| **OWASP Top 10** | A07:2021 (Identification and Authentication Failures) | Reduces risk of stale or over-privileged credentials. |
| **NIST SP 800-53** | AC-2, AC-6, IA-5, SI-4 (Least Privilege, Credential Management, Audit) | Enforces least privilege, automates credential lifecycle, and supports auditability. |
| **NIST CSF** | PR.AC-1, PR.AC-4, PR.DS-5 | Manages identities, restricts access, and protects credentials. |

## Further Reading

- [Microsoft Azure Key Vault Best Practices](https://learn.microsoft.com/en-us/azure/key-vault/general/best-practices)
- [OWASP Application Security Verification Standard 4.0](https://owasp.org/www-project-application-security-verification-standard/)
- [NIST SP 800-53 Rev. 5](https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final)

## Trade-offs & Edge Cases

- **Mobile / IoT clients** may hold long-lived tokens; use token introspection callbacks.
- **CI/CD secrets** need in-pipeline rotation hooks (GitHub Actions Secrets, ADO variable groups).
- **KV certificates** issued by external CAs require out-of-band issuance — the engine initiates renewal but cannot complete CA-signed issuance automatically.
- **Service Principal certificates** require a new certificate upload; automated generation is out of scope and should be handled by a PKI pipeline.
- **Bulk rotation** is rate-limited by the Azure APIs; failures are reported per-NHI without aborting the batch.
