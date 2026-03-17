"""Tests for analytics endpoints in app/api/v1/analytics.py."""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from tests.conftest import auth_headers


def _event_payload(**overrides) -> dict:
    base = {
        "event_type": "page_view",
        "page_url": "/destinations/mombasa",
        "device_type": "mobile",
        "browser": "chrome",
        "country": "Kenya",
        "city": "Nairobi",
    }
    base.update(overrides)
    return base


def _insight_payload(**overrides) -> dict:
    base = {
        "insight_type": "trend",
        "title": "Booking surge detected",
        "description": "Bookings increased 40% in the last 7 days.",
        "confidence": 0.92,
        "impact_score": 8.5,
        "category": "bookings",
        "is_actionable": True,
    }
    base.update(overrides)
    return base


def _report_payload(**overrides) -> dict:
    base = {
        "title": "Weekly Revenue Report",
        "report_type": "revenue",
        "description": "Revenue breakdown for the past week.",
        "data_json": '{"total": 150000, "currency": "KES"}',
        "date_range_start": "2026-03-10T00:00:00",
        "date_range_end": "2026-03-17T00:00:00",
        "is_scheduled": False,
    }
    base.update(overrides)
    return base


# --- Analytics Events ---

@pytest.mark.asyncio
async def test_track_event(client: AsyncClient):
    """POST /analytics/events tracks an event (public endpoint)."""
    resp = await client.post(
        "/api/v1/analytics/events", json=_event_payload()
    )
    assert resp.status_code == 201
    assert resp.json()["message"] == "Event tracked successfully"


@pytest.mark.asyncio
async def test_list_events_admin(client: AsyncClient, admin_user: User):
    """GET /analytics/events returns events list for admin."""
    # Track an event first
    await client.post("/api/v1/analytics/events", json=_event_payload())

    headers = auth_headers(admin_user)
    resp = await client.get("/api/v1/analytics/events", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert data["total"] >= 1
    assert len(data["items"]) >= 1


@pytest.mark.asyncio
async def test_list_events_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """GET /analytics/events returns 403 for regular users."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/analytics/events", headers=headers)
    assert resp.status_code == 403


# --- Dashboard ---

@pytest.mark.asyncio
async def test_dashboard_stats_admin(client: AsyncClient, admin_user: User):
    """GET /analytics/dashboard/stats returns stats for admin."""
    headers = auth_headers(admin_user)
    resp = await client.get("/api/v1/analytics/dashboard/stats", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total_users" in data
    assert "total_events" in data
    assert "total_bookings" in data
    assert "total_revenue" in data
    assert "active_users_today" in data
    assert "new_users_today" in data
    assert "average_session_duration" in data


@pytest.mark.asyncio
async def test_dashboard_stats_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """GET /analytics/dashboard/stats returns 403 for regular users."""
    headers = auth_headers(test_user)
    resp = await client.get(
        "/api/v1/analytics/dashboard/stats", headers=headers
    )
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_dashboard_trends_admin(client: AsyncClient, admin_user: User):
    """GET /analytics/dashboard/trends returns trend data for admin."""
    headers = auth_headers(admin_user)
    resp = await client.get(
        "/api/v1/analytics/dashboard/trends", headers=headers
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "period_days" in data
    assert "total_events" in data
    assert "event_types" in data


# --- AI Insights ---

@pytest.mark.asyncio
async def test_create_insight_admin(client: AsyncClient, admin_user: User):
    """POST /analytics/insights creates an insight for admin."""
    headers = auth_headers(admin_user)
    resp = await client.post(
        "/api/v1/analytics/insights",
        json=_insight_payload(),
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Booking surge detected"
    assert data["insight_type"] == "trend"
    assert data["category"] == "bookings"
    assert data["is_actionable"] is True


@pytest.mark.asyncio
async def test_list_insights_admin(client: AsyncClient, admin_user: User):
    """GET /analytics/insights lists insights for admin."""
    headers = auth_headers(admin_user)
    # Create one first
    await client.post(
        "/api/v1/analytics/insights",
        json=_insight_payload(),
        headers=headers,
    )

    resp = await client.get("/api/v1/analytics/insights", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert data["total"] >= 1
    assert len(data["items"]) >= 1


@pytest.mark.asyncio
async def test_create_insight_forbidden_for_regular_user(
    client: AsyncClient, test_user: User
):
    """POST /analytics/insights returns 403 for regular users."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/analytics/insights",
        json=_insight_payload(),
        headers=headers,
    )
    assert resp.status_code == 403


# --- Data Reports ---

@pytest.mark.asyncio
async def test_create_report_admin(client: AsyncClient, admin_user: User):
    """POST /analytics/reports creates a report for admin."""
    headers = auth_headers(admin_user)
    resp = await client.post(
        "/api/v1/analytics/reports",
        json=_report_payload(),
        headers=headers,
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["title"] == "Weekly Revenue Report"
    assert data["report_type"] == "revenue"


@pytest.mark.asyncio
async def test_list_reports_admin(client: AsyncClient, admin_user: User):
    """GET /analytics/reports lists reports for admin."""
    headers = auth_headers(admin_user)
    # Create one first
    await client.post(
        "/api/v1/analytics/reports",
        json=_report_payload(),
        headers=headers,
    )

    resp = await client.get("/api/v1/analytics/reports", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert "total" in data
    assert data["total"] >= 1
    assert len(data["items"]) >= 1


@pytest.mark.asyncio
async def test_get_report_by_id(client: AsyncClient, admin_user: User):
    """GET /analytics/reports/{id} returns a specific report."""
    headers = auth_headers(admin_user)
    create_resp = await client.post(
        "/api/v1/analytics/reports",
        json=_report_payload(),
        headers=headers,
    )
    report_id = create_resp.json()["id"]

    resp = await client.get(
        f"/api/v1/analytics/reports/{report_id}", headers=headers
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == report_id
    assert data["title"] == "Weekly Revenue Report"
