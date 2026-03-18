"""Comprehensive tests for remaining uncovered API endpoints.

Covers:
  - app/api/v1/users.py
  - app/api/v1/analytics.py
  - app/api/v1/communications.py
  - app/api/v1/insurance.py
  - app/api/v1/referrals.py
  - app/api/v1/wishlist.py
  - app/api/v1/weather.py
  - app/api/v1/price_alerts.py
  - app/api/deps.py
"""
import io
import uuid
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from tests.conftest import auth_headers
from app.models.user import User, UserRole, UserProfile, ActivityLog
from app.models.enterprise import (
    Wishlist,
    PriceAlert,
    PriceHistory,
    DestinationWeather,
    TravelAdvisory,
    InsurancePolicy,
)
from app.models.destination import Destination
from app.models.communication import CommunicationLog, NotificationPreference
from app.models.booking import Booking, BookingStatus, BookingType


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _unique_email(prefix: str = "u") -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8]}@example.com"


async def _make_user(db: AsyncSession, role: UserRole = UserRole.USER, is_active: bool = True) -> User:
    user = User(
        email=_unique_email(role.value),
        hashed_password="hashed",
        first_name="Test",
        last_name="User",
        role=role,
        is_active=is_active,
        is_verified=True,
    )
    db.add(user)
    await db.flush()
    profile = UserProfile(user_id=user.id, country="Kenya", city="Nairobi")
    db.add(profile)
    await db.flush()
    return user


async def _make_destination(db: AsyncSession, safety_score: float = 8.0) -> Destination:
    d = Destination(
        name=f"Test Dest {uuid.uuid4().hex[:6]}",
        slug=f"test-dest-{uuid.uuid4().hex[:8]}",
        country="Kenya",
        continent="Africa",
        description="Test destination.",
        short_description="Test.",
        price_from=10000.0,
        rating=4.5,
        review_count=10,
        is_active=True,
        safety_score=safety_score,
    )
    db.add(d)
    await db.flush()
    return d


async def _make_booking(db: AsyncSession, user: User, destination: Destination) -> Booking:
    b = Booking(
        user_id=user.id,
        destination_id=destination.id,
        booking_type=BookingType.TRIP,
        status=BookingStatus.CONFIRMED,
        total_amount=50000.0,
        start_date=datetime.now(timezone.utc) + timedelta(days=10),
        end_date=datetime.now(timezone.utc) + timedelta(days=17),
        travelers_count=1,
    )
    db.add(b)
    await db.flush()
    return b


# ===========================================================================
# app/api/v1/users.py tests
# ===========================================================================

class TestUsersMe:
    """GET/PUT /api/v1/users/me"""

    @pytest.mark.asyncio
    async def test_get_my_profile_success(self, client: AsyncClient, test_user: User):
        resp = await client.get("/api/v1/users/me", headers=auth_headers(test_user))
        assert resp.status_code == 200
        data = resp.json()
        assert data["email"] == test_user.email
        assert "hashed_password" not in data

    @pytest.mark.asyncio
    async def test_get_my_profile_unauthenticated(self, client: AsyncClient):
        resp = await client.get("/api/v1/users/me")
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_update_my_profile_with_full_name(self, client: AsyncClient, test_user: User):
        """Lines 184-185, 196-200 — update profile creates new profile if missing; returns updated user."""
        resp = await client.put(
            "/api/v1/users/me",
            json={"full_name": "Alice Wonderland", "city": "Mombasa"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["first_name"] == "Alice"
        assert data["last_name"] == "Wonderland"

    @pytest.mark.asyncio
    async def test_update_my_profile_single_name(self, client: AsyncClient, test_user: User):
        """full_name with no space sets only first_name."""
        resp = await client.put(
            "/api/v1/users/me",
            json={"full_name": "Mononym"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["first_name"] == "Mononym"

    @pytest.mark.asyncio
    async def test_update_my_profile_creates_new_profile(self, client: AsyncClient, db: AsyncSession):
        """Lines 183-185 — user without profile gets one created."""
        user = User(
            email=_unique_email("noprofile"),
            hashed_password="hashed",
            first_name="No",
            last_name="Profile",
            role=UserRole.USER,
            is_active=True,
            is_verified=True,
        )
        db.add(user)
        await db.flush()

        resp = await client.put(
            "/api/v1/users/me",
            json={"phone": "+254700001234"},
            headers=auth_headers(user),
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_update_my_profile_no_data(self, client: AsyncClient, test_user: User):
        """Empty update returns current profile unchanged."""
        resp = await client.put(
            "/api/v1/users/me",
            json={},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200


class TestUsersPreferences:
    """GET/PUT /api/v1/users/preferences"""

    @pytest.mark.asyncio
    async def test_get_preferences_defaults(self, client: AsyncClient, test_user: User):
        """Lines 259-266 — returns merged defaults when no preferences stored."""
        resp = await client.get("/api/v1/users/preferences", headers=auth_headers(test_user))
        assert resp.status_code == 200
        data = resp.json()
        assert data["language"] == "en"
        assert data["currency"] == "KES"
        assert data["timezone"] == "Africa/Nairobi"

    @pytest.mark.asyncio
    async def test_get_preferences_with_stored_values(self, client: AsyncClient, test_user: User, db: AsyncSession):
        """Stored preferences are merged with defaults."""
        result = await db.execute(
            select(UserProfile).where(UserProfile.user_id == test_user.id)
        )
        profile = result.scalars().first()
        if profile:
            profile.preferences = {"language": "sw", "currency": "USD"}
            await db.flush()

        resp = await client.get("/api/v1/users/preferences", headers=auth_headers(test_user))
        assert resp.status_code == 200
        data = resp.json()
        assert data["language"] == "sw"
        assert data["currency"] == "USD"

    @pytest.mark.asyncio
    async def test_update_preferences_valid_language(self, client: AsyncClient, test_user: User):
        """Lines 295-311 — valid language update succeeds."""
        resp = await client.put(
            "/api/v1/users/preferences",
            json={"language": "sw", "currency": "USD"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["language"] == "sw"
        assert data["currency"] == "USD"

    @pytest.mark.asyncio
    async def test_update_preferences_invalid_language(self, client: AsyncClient, test_user: User):
        """Lines 286-290 — unsupported language returns 400."""
        resp = await client.put(
            "/api/v1/users/preferences",
            json={"language": "xx"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 400
        assert "Unsupported language" in resp.json()["detail"]

    @pytest.mark.asyncio
    async def test_update_preferences_creates_profile_if_missing(self, client: AsyncClient, db: AsyncSession):
        """Lines 299-302 — if no profile, one is created during preferences update."""
        user = User(
            email=_unique_email("prefnoprofile"),
            hashed_password="hashed",
            first_name="Pref",
            last_name="NoProfile",
            role=UserRole.USER,
            is_active=True,
            is_verified=True,
        )
        db.add(user)
        await db.flush()

        resp = await client.put(
            "/api/v1/users/preferences",
            json={"notification_email": False},
            headers=auth_headers(user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["notification_email"] is False


class TestUsersAdmin:
    """Admin-only user endpoints."""

    @pytest.mark.asyncio
    async def test_get_user_by_id_admin(self, client: AsyncClient, admin_user: User, test_user: User):
        """Lines 323-333 — admin can fetch any user."""
        resp = await client.get(
            f"/api/v1/users/{test_user.id}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["id"] == str(test_user.id)

    @pytest.mark.asyncio
    async def test_get_user_by_id_not_found(self, client: AsyncClient, admin_user: User):
        """Lines 325-329 — non-existent user returns 404."""
        resp = await client.get(
            f"/api/v1/users/{uuid.uuid4()}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_user_by_id_non_admin_forbidden(self, client: AsyncClient, test_user: User):
        """Non-admin cannot access other users."""
        resp = await client.get(
            f"/api/v1/users/{uuid.uuid4()}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_list_users_admin(self, client: AsyncClient, admin_user: User, test_user: User):
        """Lines 347-354 — admin can list users with pagination."""
        resp = await client.get(
            "/api/v1/users?skip=0&limit=10",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "total" in data
        assert "items" in data
        assert isinstance(data["items"], list)

    @pytest.mark.asyncio
    async def test_list_users_non_admin_forbidden(self, client: AsyncClient, test_user: User):
        resp = await client.get("/api/v1/users", headers=auth_headers(test_user))
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_activate_user(self, client: AsyncClient, admin_user: User, db: AsyncSession):
        """Lines 371-382 — admin can activate user."""
        user = await _make_user(db, is_active=False)

        resp = await client.put(
            f"/api/v1/users/{user.id}/activate",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        assert "activated" in resp.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_activate_user_not_found(self, client: AsyncClient, admin_user: User):
        """Lines 373-377 — activating non-existent user returns 404."""
        resp = await client.put(
            f"/api/v1/users/{uuid.uuid4()}/activate",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_deactivate_user(self, client: AsyncClient, admin_user: User, test_user: User):
        """Lines 394-405 — admin can deactivate user."""
        resp = await client.put(
            f"/api/v1/users/{test_user.id}/deactivate",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        assert "deactivated" in resp.json()["message"].lower()

    @pytest.mark.asyncio
    async def test_deactivate_user_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.put(
            f"/api/v1/users/{uuid.uuid4()}/deactivate",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_delete_user_super_admin(self, client: AsyncClient, admin_user: User, db: AsyncSession):
        """Lines 480-491 — super admin can delete a user."""
        user = await _make_user(db)

        resp = await client.delete(
            f"/api/v1/users/{user.id}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 204

    @pytest.mark.asyncio
    async def test_delete_user_not_found(self, client: AsyncClient, admin_user: User):
        resp = await client.delete(
            f"/api/v1/users/{uuid.uuid4()}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_delete_user_regular_user_forbidden(self, client: AsyncClient, test_user: User):
        resp = await client.delete(
            f"/api/v1/users/{test_user.id}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403


class TestUsersActivity:
    """GET /api/v1/users/{user_id}/activity"""

    @pytest.mark.asyncio
    async def test_get_own_activity(self, client: AsyncClient, test_user: User, db: AsyncSession):
        """Lines 430-432 — user can view their own activity."""
        log = ActivityLog(
            user_id=test_user.id,
            action="login",
            resource_type="auth",
        )
        db.add(log)
        await db.flush()

        resp = await client.get(
            f"/api/v1/users/{test_user.id}/activity",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert isinstance(resp.json(), list)

    @pytest.mark.asyncio
    async def test_get_other_user_activity_forbidden(self, client: AsyncClient, test_user: User, db: AsyncSession):
        """Lines 417-421 — regular user cannot view another user's activity."""
        other = await _make_user(db)
        resp = await client.get(
            f"/api/v1/users/{other.id}/activity",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_admin_can_view_any_activity(self, client: AsyncClient, admin_user: User, test_user: User):
        """Admin can view any user's activity."""
        resp = await client.get(
            f"/api/v1/users/{test_user.id}/activity",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200


class TestUsersProfile:
    """GET /api/v1/users/{user_id}/profile"""

    @pytest.mark.asyncio
    async def test_get_own_profile_full(self, client: AsyncClient, test_user: User):
        """Lines 444-462 — own profile returns full details."""
        resp = await client.get(
            f"/api/v1/users/{test_user.id}/profile",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_get_other_user_profile_public(self, client: AsyncClient, test_user: User, db: AsyncSession):
        """Other user's profile returns only public fields."""
        other = await _make_user(db)
        resp = await client.get(
            f"/api/v1/users/{other.id}/profile",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "user_id" in data
        assert "first_name" in data

    @pytest.mark.asyncio
    async def test_get_profile_user_not_found(self, client: AsyncClient, test_user: User):
        """Lines 446-450 — non-existent user returns 404."""
        resp = await client.get(
            f"/api/v1/users/{uuid.uuid4()}/profile",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_profile_no_profile(self, client: AsyncClient, db: AsyncSession):
        """Lines 452-456 — user exists but no profile returns 404."""
        user = User(
            email=_unique_email("noprof"),
            hashed_password="hashed",
            first_name="No",
            last_name="Prof",
            role=UserRole.USER,
            is_active=True,
            is_verified=True,
        )
        db.add(user)
        await db.flush()

        resp = await client.get(
            f"/api/v1/users/{user.id}/profile",
            headers=auth_headers(user),
        )
        assert resp.status_code == 404
        assert "profile not found" in resp.json()["detail"].lower()


class TestAvatarUpload:
    """POST /api/v1/users/me/avatar"""

    @pytest.mark.asyncio
    async def test_upload_avatar_invalid_type(self, client: AsyncClient, test_user: User):
        """Lines 221 — non-image type rejected with 400."""
        file_content = b"not an image"
        resp = await client.post(
            "/api/v1/users/me/avatar",
            files={"file": ("test.txt", io.BytesIO(file_content), "text/plain")},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 400
        assert "not allowed" in resp.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_upload_avatar_valid(self, client: AsyncClient, test_user: User):
        """Lines 242-243 — valid image upload creates profile and returns url."""
        tiny_png = (
            b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01"
            b"\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00"
            b"\x00\x0cIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18"
            b"\xd8N\x00\x00\x00\x00IEND\xaeB`\x82"
        )
        resp = await client.post(
            "/api/v1/users/me/avatar",
            files={"file": ("avatar.png", io.BytesIO(tiny_png), "image/png")},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "avatar_url" in data
        assert data["avatar_url"].startswith("/uploads/avatars/")


# ===========================================================================
# app/api/v1/analytics.py tests
# ===========================================================================

class TestAnalyticsEvents:
    """Analytics event tracking and listing."""

    @pytest.mark.asyncio
    async def test_track_event_success(self, client: AsyncClient):
        """POST /api/v1/analytics/events — no auth required."""
        resp = await client.post(
            "/api/v1/analytics/events",
            json={"event_type": "page_view", "page_url": "/home"},
        )
        assert resp.status_code == 201
        assert resp.json()["message"] == "Event tracked successfully"

    @pytest.mark.asyncio
    async def test_track_event_with_user_id(self, client: AsyncClient, test_user: User):
        resp = await client.post(
            "/api/v1/analytics/events",
            json={
                "event_type": "page_view",
                "user_id": str(test_user.id),
                "page_url": "/bookings",
                "device_type": "mobile",
            },
        )
        assert resp.status_code == 201

    @pytest.mark.asyncio
    async def test_list_events_admin(self, client: AsyncClient, admin_user: User):
        """Lines 173 — admin can list events."""
        resp = await client.get(
            "/api/v1/analytics/events",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data
        assert "total" in data

    @pytest.mark.asyncio
    async def test_list_events_non_admin_forbidden(self, client: AsyncClient, test_user: User):
        resp = await client.get("/api/v1/analytics/events", headers=auth_headers(test_user))
        assert resp.status_code == 403


class TestAnalyticsInsights:
    """AI Insight CRUD."""

    @pytest.mark.asyncio
    async def test_create_insight_admin(self, client: AsyncClient, admin_user: User):
        """Lines 211 — admin can create insights."""
        resp = await client.post(
            "/api/v1/analytics/insights",
            json={
                "insight_type": "trend",
                "title": "Booking spike",
                "description": "Bookings increased 20% this week",
                "confidence": 0.85,
                "impact_score": 0.9,
                "category": "bookings",
                "is_actionable": True,
            },
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["title"] == "Booking spike"

    @pytest.mark.asyncio
    async def test_list_insights_admin(self, client: AsyncClient, admin_user: User):
        """Lines 221-230 — admin can list insights."""
        resp = await client.get(
            "/api/v1/analytics/insights",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data

    @pytest.mark.asyncio
    async def test_get_insight_not_found(self, client: AsyncClient, admin_user: User):
        """Lines 264 — non-existent insight returns 404."""
        resp = await client.get(
            f"/api/v1/analytics/insights/{uuid.uuid4()}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404


class TestAnalyticsReports:
    """Data Report CRUD."""

    @pytest.mark.asyncio
    async def test_create_report_admin(self, client: AsyncClient, admin_user: User):
        """Lines 277-282 — admin can create reports."""
        resp = await client.post(
            "/api/v1/analytics/reports",
            json={
                "title": "Monthly Revenue Report",
                "report_type": "revenue",
                "data_json": '{"total": 500000}',
                "date_range_start": "2026-01-01T00:00:00Z",
                "date_range_end": "2026-01-31T23:59:59Z",
            },
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 201
        data = resp.json()
        assert data["title"] == "Monthly Revenue Report"

    @pytest.mark.asyncio
    async def test_list_reports_admin(self, client: AsyncClient, admin_user: User):
        """Lines 292-301 — admin can list reports."""
        resp = await client.get(
            "/api/v1/analytics/reports",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data

    @pytest.mark.asyncio
    async def test_get_report_not_found(self, client: AsyncClient, admin_user: User):
        """Lines 313 — non-existent report returns 404."""
        resp = await client.get(
            f"/api/v1/analytics/reports/{uuid.uuid4()}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_delete_report_not_found(self, client: AsyncClient, admin_user: User):
        """Lines 334-335, 338 — deleting non-existent report returns 404."""
        resp = await client.delete(
            f"/api/v1/analytics/reports/{uuid.uuid4()}",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_create_and_delete_report(self, client: AsyncClient, admin_user: User):
        """Create a report then delete it."""
        create_resp = await client.post(
            "/api/v1/analytics/reports",
            json={
                "title": "Temp Report",
                "report_type": "users",
                "data_json": '{"count": 100}',
                "date_range_start": "2026-02-01T00:00:00Z",
                "date_range_end": "2026-02-28T23:59:59Z",
            },
            headers=auth_headers(admin_user),
        )
        assert create_resp.status_code == 201
        report_id = create_resp.json()["id"]

        delete_resp = await client.delete(
            f"/api/v1/analytics/reports/{report_id}",
            headers=auth_headers(admin_user),
        )
        assert delete_resp.status_code == 204


class TestAnalyticsDashboard:
    """Dashboard stats and trends."""

    @pytest.mark.asyncio
    async def test_get_dashboard_stats(self, client: AsyncClient, admin_user: User):
        """Lines 350-352 — dashboard stats accessible by admin."""
        resp = await client.get(
            "/api/v1/analytics/dashboard/stats",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "total_users" in data
        assert "total_events" in data

    @pytest.mark.asyncio
    async def test_get_trends(self, client: AsyncClient, admin_user: User):
        """Trends endpoint returns data."""
        resp = await client.get(
            "/api/v1/analytics/dashboard/trends?days=7",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_get_trends_with_period(self, client: AsyncClient, admin_user: User):
        """Period string maps to days correctly."""
        resp = await client.get(
            "/api/v1/analytics/dashboard/trends?period=30d",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200


# ===========================================================================
# app/api/v1/communications.py tests
# ===========================================================================

class TestCommunicationPreferences:
    """GET/PUT /api/v1/communications/preferences"""

    @pytest.mark.asyncio
    async def test_get_preferences_creates_default(self, client: AsyncClient, db: AsyncSession):
        """Lines 56-62 — creates NotificationPreference if not existing."""
        user = await _make_user(db)
        resp = await client.get(
            "/api/v1/communications/preferences",
            headers=auth_headers(user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "email_enabled" in data
        assert data["email_enabled"] is True

    @pytest.mark.asyncio
    async def test_get_preferences_existing(self, client: AsyncClient, test_user: User):
        """Returns existing preferences."""
        resp = await client.get(
            "/api/v1/communications/preferences",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200

    @pytest.mark.asyncio
    async def test_update_preferences_partial(self, client: AsyncClient, test_user: User):
        """Lines 72-73 — partial update only changes provided fields."""
        resp = await client.put(
            "/api/v1/communications/preferences",
            json={"email_enabled": False, "marketing_enabled": False},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Preferences updated"

    @pytest.mark.asyncio
    async def test_update_preferences_creates_new(self, client: AsyncClient, db: AsyncSession):
        """Lines 78-83 — creates preferences for user without existing record."""
        user = await _make_user(db)
        resp = await client.put(
            "/api/v1/communications/preferences",
            json={"sms_enabled": False, "push_enabled": True},
            headers=auth_headers(user),
        )
        assert resp.status_code == 200


class TestCommunicationHistory:
    """GET /api/v1/communications/history"""

    @pytest.mark.asyncio
    async def test_communication_history_empty(self, client: AsyncClient, test_user: User):
        """Lines 105 — returns empty items list when no logs."""
        resp = await client.get(
            "/api/v1/communications/history",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data
        assert isinstance(data["items"], list)

    @pytest.mark.asyncio
    async def test_communication_history_with_log(self, client: AsyncClient, test_user: User, db: AsyncSession):
        """Lines 112-113 — returns communication logs."""
        log = CommunicationLog(
            user_id=test_user.id,
            template="welcome",
            channels="email",
            status="sent",
        )
        db.add(log)
        await db.flush()

        resp = await client.get(
            "/api/v1/communications/history",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["items"]) >= 1
        assert data["items"][0]["template"] == "welcome"


class TestCommunicationAdmin:
    """Admin communication endpoints."""

    @pytest.mark.asyncio
    async def test_admin_logs(self, client: AsyncClient, admin_user: User):
        """Lines 160-161 — admin can view all communication logs."""
        resp = await client.get(
            "/api/v1/communications/admin/logs",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "items" in data

    @pytest.mark.asyncio
    async def test_admin_stats(self, client: AsyncClient, admin_user: User):
        """Lines 169 — admin can view communication stats."""
        resp = await client.get(
            "/api/v1/communications/admin/stats",
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        assert "by_template" in resp.json()

    @pytest.mark.asyncio
    async def test_admin_test_endpoint(self, client: AsyncClient, admin_user: User):
        """Lines 174 — admin test endpoint returns message."""
        resp = await client.post(
            "/api/v1/communications/admin/test",
            json={"template": "welcome", "data": {"name": "Test"}},
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["message"] == "Test message sent"
        assert data["template"] == "welcome"

    @pytest.mark.asyncio
    async def test_admin_broadcast_missing_message(self, client: AsyncClient, admin_user: User):
        """Lines 121-148 — broadcast with no message body returns 400."""
        resp = await client.post(
            "/api/v1/communications/admin/broadcast",
            json={"title": "Hey"},
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 400
        assert "Message body is required" in resp.json()["detail"]

    @pytest.mark.asyncio
    async def test_admin_broadcast_invalid_channel(self, client: AsyncClient, admin_user: User):
        """Lines 110-113 — broadcast with unknown channel returns 400."""
        resp = await client.post(
            "/api/v1/communications/admin/broadcast",
            json={"title": "Hi", "message": "Hello", "channels": ["fax"]},
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 400
        assert "Unknown channel" in resp.json()["detail"]

    @pytest.mark.asyncio
    async def test_admin_broadcast_success(self, client: AsyncClient, admin_user: User, test_user: User):
        """Lines 128-153 — broadcast to active users succeeds."""
        resp = await client.post(
            "/api/v1/communications/admin/broadcast",
            json={"title": "Announcement", "message": "Hello everyone!", "channels": ["in_app"]},
            headers=auth_headers(admin_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "recipients" in data
        assert data["recipients"] >= 1

    @pytest.mark.asyncio
    async def test_admin_endpoint_non_staff_forbidden(self, client: AsyncClient, test_user: User):
        """Non-staff cannot access admin endpoints."""
        resp = await client.get(
            "/api/v1/communications/admin/logs",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403


# ===========================================================================
# app/api/v1/insurance.py tests
# ===========================================================================

class TestInsuranceQuote:
    """POST /api/v1/insurance/quote"""

    @pytest.mark.asyncio
    async def test_get_quote_with_known_destination(self, client: AsyncClient, test_destination: Destination):
        """Lines 37-43 — quote calculated using destination safety score."""
        resp = await client.post(
            "/api/v1/insurance/quote",
            json={
                "destination_id": str(test_destination.id),
                "duration_days": 7,
                "travelers": 2,
                "tier": "standard",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["tier"] == "standard"
        assert data["premium"] > 0
        assert data["currency"] == "KES"
        assert data["travelers"] == 2

    @pytest.mark.asyncio
    async def test_get_quote_unknown_destination(self, client: AsyncClient):
        """Lines 38-39 — unknown destination uses default safety_score of 8.0."""
        resp = await client.post(
            "/api/v1/insurance/quote",
            json={
                "destination_id": str(uuid.uuid4()),
                "duration_days": 5,
                "travelers": 1,
                "tier": "basic",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["coverage"] == "Medical only"

    @pytest.mark.asyncio
    async def test_get_quote_premium_tier(self, client: AsyncClient):
        """Premium tier returns all-inclusive coverage."""
        resp = await client.post(
            "/api/v1/insurance/quote",
            json={
                "destination_id": str(uuid.uuid4()),
                "duration_days": 14,
                "travelers": 3,
                "tier": "premium",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "All-inclusive" in data["coverage"]


class TestInsurancePurchase:
    """POST /api/v1/insurance/purchase"""

    @pytest.mark.asyncio
    async def test_purchase_insurance(self, client: AsyncClient, test_user: User, db: AsyncSession, test_destination: Destination):
        """Lines 48-65 — authenticated user can purchase insurance."""
        booking = await _make_booking(db, test_user, test_destination)

        resp = await client.post(
            "/api/v1/insurance/purchase",
            json={
                "booking_id": str(booking.id),
                "destination_id": str(test_destination.id),
                "duration_days": 7,
                "travelers": 1,
                "tier": "standard",
            },
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "policy_id" in data
        assert data["status"] == "active"

    @pytest.mark.asyncio
    async def test_purchase_insurance_unauthenticated(self, client: AsyncClient):
        resp = await client.post(
            "/api/v1/insurance/purchase",
            json={
                "booking_id": str(uuid.uuid4()),
                "destination_id": str(uuid.uuid4()),
                "duration_days": 3,
                "travelers": 1,
                "tier": "basic",
            },
        )
        assert resp.status_code == 401


class TestInsurancePolicies:
    """GET /api/v1/insurance/policies"""

    @pytest.mark.asyncio
    async def test_list_policies_empty(self, client: AsyncClient, db: AsyncSession):
        """Lines 72-73 — user with no policies gets empty list."""
        user = await _make_user(db)
        resp = await client.get(
            "/api/v1/insurance/policies",
            headers=auth_headers(user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["items"] == []

    @pytest.mark.asyncio
    async def test_list_policies_with_data(self, client: AsyncClient, test_user: User, db: AsyncSession, test_destination: Destination):
        """Returns policies for authenticated user."""
        booking = await _make_booking(db, test_user, test_destination)
        policy = InsurancePolicy(
            booking_id=booking.id,
            user_id=test_user.id,
            tier="standard",
            premium=5600.0,
            coverage_start=datetime.now(timezone.utc),
            coverage_end=datetime.now(timezone.utc) + timedelta(days=7),
        )
        db.add(policy)
        await db.flush()

        resp = await client.get(
            "/api/v1/insurance/policies",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert len(data["items"]) >= 1
        assert data["items"][0]["tier"] == "standard"


# ===========================================================================
# app/api/v1/referrals.py tests
# ===========================================================================

class TestReferrals:
    """Referral system endpoints."""

    @pytest.mark.asyncio
    async def test_get_referral_code(self, client: AsyncClient, test_user: User):
        """Lines 20-23 — generates referral code for user."""
        resp = await client.get(
            "/api/v1/referrals/code",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "referral_code" in data
        assert data["referral_code"].startswith("TS")

    @pytest.mark.asyncio
    async def test_get_referral_code_idempotent(self, client: AsyncClient, test_user: User):
        """Same code returned on subsequent calls."""
        resp1 = await client.get("/api/v1/referrals/code", headers=auth_headers(test_user))
        resp2 = await client.get("/api/v1/referrals/code", headers=auth_headers(test_user))
        assert resp1.json()["referral_code"] == resp2.json()["referral_code"]

    @pytest.mark.asyncio
    async def test_apply_referral_missing_code(self, client: AsyncClient, test_user: User):
        """Lines 33-35 — empty code returns 400."""
        resp = await client.post(
            "/api/v1/referrals/apply",
            json={"code": ""},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 400
        assert "Referral code is required" in resp.json()["detail"]

    @pytest.mark.asyncio
    async def test_apply_referral_invalid_code(self, client: AsyncClient, test_user: User):
        """Lines 38-43 — invalid code raises 400."""
        resp = await client.post(
            "/api/v1/referrals/apply",
            json={"code": "INVALID999"},
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 400

    @pytest.mark.asyncio
    async def test_get_referral_stats(self, client: AsyncClient, test_user: User):
        """Lines 52-54 — returns referral stats."""
        resp = await client.get(
            "/api/v1/referrals/stats",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "data" in data

    @pytest.mark.asyncio
    async def test_get_referral_leaderboard(self, client: AsyncClient, test_user: User):
        """Lines 64-66 — returns leaderboard."""
        resp = await client.get(
            "/api/v1/referrals/leaderboard",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "data" in data

    @pytest.mark.asyncio
    async def test_referral_endpoints_unauthenticated(self, client: AsyncClient):
        resp = await client.get("/api/v1/referrals/code")
        assert resp.status_code == 401


# ===========================================================================
# app/api/v1/wishlist.py tests
# ===========================================================================

class TestWishlist:
    """Wishlist CRUD endpoints."""

    @pytest.mark.asyncio
    async def test_get_empty_wishlist(self, client: AsyncClient, test_user: User):
        """Lines 20-21 — empty wishlist returns empty items."""
        resp = await client.get("/api/v1/wishlist", headers=auth_headers(test_user))
        assert resp.status_code == 200
        data = resp.json()
        assert data["items"] == []

    @pytest.mark.asyncio
    async def test_add_to_wishlist(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """Lines 28-33 — add destination to wishlist."""
        resp = await client.post(
            f"/api/v1/wishlist/{test_destination.id}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Added to wishlist"

    @pytest.mark.asyncio
    async def test_add_to_wishlist_duplicate(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """Lines 28-29 — duplicate add returns 400."""
        await client.post(f"/api/v1/wishlist/{test_destination.id}", headers=auth_headers(test_user))
        resp = await client.post(
            f"/api/v1/wishlist/{test_destination.id}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 400
        assert "Already in wishlist" in resp.json()["detail"]

    @pytest.mark.asyncio
    async def test_remove_from_wishlist(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """Lines 41-46 — remove destination from wishlist."""
        await client.post(f"/api/v1/wishlist/{test_destination.id}", headers=auth_headers(test_user))
        resp = await client.delete(
            f"/api/v1/wishlist/{test_destination.id}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Removed from wishlist"

    @pytest.mark.asyncio
    async def test_remove_from_wishlist_not_found(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """Lines 42-43 — remove non-existent wishlist item returns 404."""
        resp = await client.delete(
            f"/api/v1/wishlist/{test_destination.id}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_wishlist_with_items(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """After adding, get_wishlist returns the item."""
        await client.post(f"/api/v1/wishlist/{test_destination.id}", headers=auth_headers(test_user))
        resp = await client.get("/api/v1/wishlist", headers=auth_headers(test_user))
        assert resp.status_code == 200
        items = resp.json()["items"]
        assert len(items) >= 1
        assert items[0]["destination_id"] == str(test_destination.id)

    @pytest.mark.asyncio
    async def test_wishlist_count(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """Lines 53-54 — count endpoint returns correct count."""
        await client.post(f"/api/v1/wishlist/{test_destination.id}", headers=auth_headers(test_user))
        resp = await client.get(f"/api/v1/wishlist/count/{test_destination.id}")
        assert resp.status_code == 200
        data = resp.json()
        assert data["wishlist_count"] >= 1
        assert data["destination_id"] == str(test_destination.id)

    @pytest.mark.asyncio
    async def test_wishlist_count_zero(self, client: AsyncClient, test_destination: Destination):
        """Count returns 0 for destination with no wishlist entries."""
        resp = await client.get(f"/api/v1/wishlist/count/{test_destination.id}")
        assert resp.status_code == 200
        assert resp.json()["wishlist_count"] == 0


# ===========================================================================
# app/api/v1/weather.py tests
# ===========================================================================

class TestWeather:
    """Weather and travel advisory endpoints."""

    @pytest.mark.asyncio
    async def test_get_weather_empty(self, client: AsyncClient, test_destination: Destination):
        """Lines 15-18 — returns empty forecasts when no data."""
        resp = await client.get(f"/api/v1/weather/destinations/{test_destination.id}")
        assert resp.status_code == 200
        data = resp.json()
        assert "forecasts" in data
        assert isinstance(data["forecasts"], list)

    @pytest.mark.asyncio
    async def test_get_weather_with_data(self, client: AsyncClient, test_destination: Destination, db: AsyncSession):
        """Lines 15-18 — returns stored weather forecasts."""
        weather = DestinationWeather(
            destination_id=test_destination.id,
            date=datetime.now(timezone.utc) + timedelta(days=1),
            temp_high=32.0,
            temp_low=18.0,
            condition="Sunny",
            humidity=60.0,
            wind_speed=12.0,
            rain_chance=5.0,
        )
        db.add(weather)
        await db.flush()

        resp = await client.get(f"/api/v1/weather/destinations/{test_destination.id}")
        assert resp.status_code == 200
        forecasts = resp.json()["forecasts"]
        assert len(forecasts) >= 1
        assert forecasts[0]["condition"] == "Sunny"

    @pytest.mark.asyncio
    async def test_get_advisories_empty(self, client: AsyncClient, test_destination: Destination):
        """Lines 23-26 — returns empty advisories when no data."""
        resp = await client.get(f"/api/v1/weather/destinations/{test_destination.id}/advisories")
        assert resp.status_code == 200
        data = resp.json()
        assert "advisories" in data
        assert isinstance(data["advisories"], list)

    @pytest.mark.asyncio
    async def test_get_advisories_with_data(self, client: AsyncClient, test_destination: Destination, db: AsyncSession):
        """Lines 23-26 — returns stored travel advisories."""
        advisory = TravelAdvisory(
            destination_id=test_destination.id,
            advisory_type="safety",
            title="Exercise caution",
            description="Petty crime in tourist areas.",
            severity="medium",
        )
        db.add(advisory)
        await db.flush()

        resp = await client.get(f"/api/v1/weather/destinations/{test_destination.id}/advisories")
        assert resp.status_code == 200
        advisories = resp.json()["advisories"]
        assert len(advisories) >= 1
        assert advisories[0]["title"] == "Exercise caution"
        assert advisories[0]["severity"] == "medium"


# ===========================================================================
# app/api/v1/price_alerts.py tests
# ===========================================================================

class TestPriceAlerts:
    """Price alert CRUD and price history."""

    @pytest.mark.asyncio
    async def test_create_alert(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """Lines 23-26 — create a price alert."""
        resp = await client.post(
            "/api/v1/price-alerts",
            json={
                "destination_id": str(test_destination.id),
                "target_price": 8000.0,
            },
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        data = resp.json()
        assert "id" in data
        assert data["message"] == "Price alert created"

    @pytest.mark.asyncio
    async def test_list_alerts_empty(self, client: AsyncClient, db: AsyncSession):
        """Lines 31-34 — empty list when no alerts."""
        user = await _make_user(db)
        resp = await client.get("/api/v1/price-alerts", headers=auth_headers(user))
        assert resp.status_code == 200
        assert resp.json()["items"] == []

    @pytest.mark.asyncio
    async def test_list_alerts_with_data(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """Lines 31-34 — alerts returned for user."""
        await client.post(
            "/api/v1/price-alerts",
            json={"destination_id": str(test_destination.id), "target_price": 9000.0},
            headers=auth_headers(test_user),
        )
        resp = await client.get("/api/v1/price-alerts", headers=auth_headers(test_user))
        assert resp.status_code == 200
        items = resp.json()["items"]
        assert len(items) >= 1
        assert float(items[0]["target_price"]) == 9000.0

    @pytest.mark.asyncio
    async def test_delete_alert(self, client: AsyncClient, test_user: User, test_destination: Destination):
        """Lines 39-45 — delete an existing alert."""
        create_resp = await client.post(
            "/api/v1/price-alerts",
            json={"destination_id": str(test_destination.id), "target_price": 7500.0},
            headers=auth_headers(test_user),
        )
        alert_id = create_resp.json()["id"]

        resp = await client.delete(
            f"/api/v1/price-alerts/{alert_id}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 200
        assert resp.json()["message"] == "Alert deleted"

    @pytest.mark.asyncio
    async def test_delete_alert_not_found(self, client: AsyncClient, test_user: User):
        """Lines 42-43 — deleting non-existent alert returns 404."""
        resp = await client.delete(
            f"/api/v1/price-alerts/{uuid.uuid4()}",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 404

    @pytest.mark.asyncio
    async def test_get_price_history_empty(self, client: AsyncClient, test_destination: Destination):
        """Lines 50-53 — empty history when no data."""
        resp = await client.get(f"/api/v1/price-alerts/price-history/{test_destination.id}")
        assert resp.status_code == 200
        assert resp.json()["history"] == []

    @pytest.mark.asyncio
    async def test_get_price_history_with_data(self, client: AsyncClient, test_destination: Destination, db: AsyncSession):
        """Lines 50-53 — returns stored price history."""
        history = PriceHistory(
            destination_id=test_destination.id,
            date=datetime.now(timezone.utc) - timedelta(days=5),
            price=12000.0,
            season_modifier=1.2,
            demand_modifier=0.9,
        )
        db.add(history)
        await db.flush()

        resp = await client.get(f"/api/v1/price-alerts/price-history/{test_destination.id}")
        assert resp.status_code == 200
        history_data = resp.json()["history"]
        assert len(history_data) >= 1
        assert history_data[0]["price"] == 12000.0

    @pytest.mark.asyncio
    async def test_price_alerts_unauthenticated(self, client: AsyncClient, test_destination: Destination):
        resp = await client.post(
            "/api/v1/price-alerts",
            json={"destination_id": str(test_destination.id), "target_price": 5000.0},
        )
        assert resp.status_code == 401


# ===========================================================================
# app/api/deps.py tests
# ===========================================================================

class TestDeps:
    """Tests for auth dependency edge cases."""

    @pytest.mark.asyncio
    async def test_inactive_user_forbidden(self, client: AsyncClient, db: AsyncSession):
        """Inactive user gets 403 on any protected endpoint."""
        user = await _make_user(db, is_active=False)
        # We need a valid token; manually create one
        from app.core.security import create_access_token
        token = create_access_token(data={"sub": str(user.id)})

        # Re-activate so token is valid but mark inactive in DB
        # Actually the user is inactive in DB; the dep should reject it
        resp = await client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 403
        assert "inactive" in resp.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_locked_user_forbidden(self, client: AsyncClient, db: AsyncSession):
        """Locked user account is rejected with 403."""
        from app.core.security import create_access_token
        user = User(
            email=_unique_email("locked"),
            hashed_password="hashed",
            first_name="Locked",
            last_name="User",
            role=UserRole.USER,
            is_active=True,
            is_verified=True,
            locked_until=datetime.now(timezone.utc) + timedelta(minutes=30),
        )
        db.add(user)
        await db.flush()
        profile = UserProfile(user_id=user.id)
        db.add(profile)
        await db.flush()

        token = create_access_token(data={"sub": str(user.id)})
        resp = await client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 403
        assert "locked" in resp.json()["detail"].lower()

    @pytest.mark.asyncio
    async def test_invalid_token_format(self, client: AsyncClient):
        """Malformed token returns 401."""
        resp = await client.get(
            "/api/v1/users/me",
            headers={"Authorization": "Bearer not.a.valid.token.here"},
        )
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_missing_token(self, client: AsyncClient):
        """No token returns 401."""
        resp = await client.get("/api/v1/users/me")
        assert resp.status_code == 401

    @pytest.mark.asyncio
    async def test_non_staff_cannot_access_admin_comm(self, client: AsyncClient, test_user: User):
        """get_current_staff dependency blocks non-staff users."""
        resp = await client.get(
            "/api/v1/communications/admin/logs",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403
        assert "Staff privileges required" in resp.json()["detail"]

    @pytest.mark.asyncio
    async def test_require_role_wrong_role(self, client: AsyncClient, test_user: User):
        """require_role returns 403 for user without required role."""
        resp = await client.get(
            "/api/v1/users",
            headers=auth_headers(test_user),
        )
        assert resp.status_code == 403

    @pytest.mark.asyncio
    async def test_user_not_found_in_db(self, client: AsyncClient):
        """Token with non-existent user ID returns 401."""
        from app.core.security import create_access_token
        fake_id = str(uuid.uuid4())
        token = create_access_token(data={"sub": fake_id})
        resp = await client.get(
            "/api/v1/users/me",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert resp.status_code == 401
        assert "User not found" in resp.json()["detail"]
