from datetime import datetime, timezone
from typing import List, Optional
from models import NHI, RiskLevel


class RiskEngine:
    """Score each NHI 0-100 based on expiration proximity, rotation age,
    owner presence, and resource-access breadth, then derive risk level
    and a human-readable rotation recommendation."""

    # ──────────────────────────────────────────────────────────────────
    # Public API
    # ──────────────────────────────────────────────────────────────────

    def score_all(self, nhis: List[NHI]) -> List[NHI]:
        for nhi in nhis:
            self._score(nhi)
        nhis.sort(key=lambda x: x.risk_score, reverse=True)
        return nhis

    # ──────────────────────────────────────────────────────────────────
    # Internal helpers
    # ──────────────────────────────────────────────────────────────────

    def _score(self, nhi: NHI) -> None:
        score = 0
        factors: List[str] = []
        now = datetime.now(timezone.utc)

        # ── Expiration ──────────────────────────────────── max 40 pts
        days_until_exp = self._days_until(nhi.expiration_date, now)
        nhi.days_until_expiration = days_until_exp
        nhi.is_expired = days_until_exp is not None and days_until_exp < 0

        if days_until_exp is None:
            score += 15
            factors.append("No expiration date set")
        elif days_until_exp < 0:
            score += 40
            factors.append(f"Expired {abs(days_until_exp)} days ago")
        elif days_until_exp <= 7:
            score += 35
            factors.append(f"Expires in {days_until_exp} day(s) — CRITICAL")
        elif days_until_exp <= 14:
            score += 28
            factors.append(f"Expires in {days_until_exp} days")
        elif days_until_exp <= 30:
            score += 20
            factors.append(f"Expires in {days_until_exp} days")
        elif days_until_exp <= 60:
            score += 12
            factors.append(f"Expires in {days_until_exp} days")
        elif days_until_exp <= 90:
            score += 6
            factors.append(f"Expires in {days_until_exp} days")

        # ── Rotation age ─────────────────────────────────── max 25 pts
        days_since_rot = self._days_since(nhi.last_rotation_date, now)
        nhi.days_since_rotation = days_since_rot

        if days_since_rot is None:
            score += 25
            factors.append("Never rotated")
        elif days_since_rot > 365:
            score += 25
            factors.append(f"Last rotated {days_since_rot} days ago (>1 year)")
        elif days_since_rot > 180:
            score += 20
            factors.append(f"Last rotated {days_since_rot} days ago (>6 months)")
        elif days_since_rot > 90:
            score += 15
            factors.append(f"Last rotated {days_since_rot} days ago (>3 months)")
        elif days_since_rot > 60:
            score += 10
            factors.append(f"Last rotated {days_since_rot} days ago")
        elif days_since_rot > 30:
            score += 5
            factors.append(f"Last rotated {days_since_rot} days ago")

        # ── No owner ─────────────────────────────────────── flat 20 pts
        if not nhi.has_owner:
            score += 20
            factors.append("No owner assigned")

        # ── Resource-access breadth ──────────────────────── max 15 pts
        _write_keywords = ["contributor", "owner", "admin", "write",
                           "delete", "data owner", "data contributor"]
        if nhi.resource_access:
            has_write = any(
                any(kw in ra.role_definition.lower() for kw in _write_keywords)
                for ra in nhi.resource_access
            )
            n = len(nhi.resource_access)
            if n >= 5:
                score += 15
                factors.append(f"Broad access: {n} resources")
            elif has_write:
                score += 10
                factors.append(f"Write / admin access to {n} resource(s)")
            else:
                score += 5
                factors.append(f"Read access to {n} resource(s)")

        nhi.risk_score = min(100, score)
        nhi.risk_factors = factors

        if nhi.risk_score >= 70:
            nhi.risk_level = RiskLevel.CRITICAL
        elif nhi.risk_score >= 45:
            nhi.risk_level = RiskLevel.HIGH
        elif nhi.risk_score >= 20:
            nhi.risk_level = RiskLevel.MEDIUM
        else:
            nhi.risk_level = RiskLevel.LOW

        nhi.rotation_recommendation = self._recommendation(nhi)
        nhi.rotation_priority = self._priority(nhi)

    # ── Recommendation text ─────────────────────────────────────────

    def _recommendation(self, nhi: NHI) -> str:
        no_owner = " Assign an owner immediately." if not nhi.has_owner else ""

        if nhi.is_expired:
            days = abs(nhi.days_until_expiration or 0)
            return (
                f"IMMEDIATE ACTION: Credential expired {days} day(s) ago.{no_owner} "
                "Rotate now to remediate this critical security risk."
            )
        if nhi.risk_level == RiskLevel.CRITICAL:
            if not nhi.has_owner:
                return (
                    "CRITICAL: Assign an owner and rotate within 24 hours. "
                    "Unowned credentials with high risk scores have no accountability."
                )
            if nhi.days_until_expiration is not None and nhi.days_until_expiration <= 7:
                d = nhi.days_until_expiration
                return (
                    f"URGENT: Expires in {d} day(s). Rotate immediately to prevent "
                    "service disruption."
                )
            return (
                "Rotate within 24 hours. Critical risk based on credential age, "
                "access scope, and missing controls."
            )
        if nhi.risk_level == RiskLevel.HIGH:
            if nhi.days_until_expiration is not None and nhi.days_until_expiration <= 30:
                return (
                    f"Rotate within 7 days. Expiring in "
                    f"{nhi.days_until_expiration} day(s) — plan rotation now."
                )
            return (
                "Schedule rotation within 30 days. High risk based on "
                "rotation age and access scope."
            )
        if nhi.risk_level == RiskLevel.MEDIUM:
            return "Plan rotation within 90 days. Meets minimum requirements but overdue."
        return (
            "Low priority. Review during next scheduled rotation cycle "
            "(recommended every 90 days)."
        )

    def _priority(self, nhi: NHI) -> int:
        if nhi.is_expired:
            return 1
        if nhi.risk_level == RiskLevel.CRITICAL:
            return 2
        if nhi.risk_level == RiskLevel.HIGH:
            return 3
        if nhi.risk_level == RiskLevel.MEDIUM:
            return 4
        return 5

    # ── Date helpers ────────────────────────────────────────────────

    @staticmethod
    def _parse(dt_str: Optional[str], now: datetime) -> Optional[datetime]:
        if not dt_str:
            return None
        try:
            dt = datetime.fromisoformat(str(dt_str).replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt
        except Exception:
            return None

    def _days_until(self, dt_str: Optional[str], now: datetime) -> Optional[int]:
        dt = self._parse(dt_str, now)
        if dt is None:
            return None
        return (dt - now).days

    def _days_since(self, dt_str: Optional[str], now: datetime) -> Optional[int]:
        dt = self._parse(dt_str, now)
        if dt is None:
            return None
        return (now - dt).days
