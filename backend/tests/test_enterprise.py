"""Tests for enterprise endpoints: group savings, wishlist, carbon, currency, search, insurance."""
import uuid

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User
from app.models.destination import Destination
from app.models.savings import Wallet
from tests.conftest import auth_headers


# ---------------------------------------------------------------------------
# Group Savings
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_create_group_savings(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Creating a group savings goal returns an id and invite code."""
    headers = auth_headers(test_user)
    payload = {"name": "Safari Fund", "target": 200000.0}
    resp = await client.post("/api/v1/group-savings", json=payload, headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Safari Fund"
    assert "invite_code" in data
    assert "id" in data


@pytest.mark.asyncio
async def test_create_group_savings_unauthorized(client: AsyncClient):
    """Creating a group without auth returns 401."""
    payload = {"name": "No Auth Group", "target": 100000.0}
    resp = await client.post("/api/v1/group-savings", json=payload)
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_list_groups_returns_own(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """After creating a group, it appears in the list."""
    headers = auth_headers(test_user)
    await client.post(
        "/api/v1/group-savings",
        json={"name": "List Test Group", "target": 50000.0},
        headers=headers,
    )
    resp = await client.get("/api/v1/group-savings", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert len(data["items"]) >= 1
    names = [g["name"] for g in data["items"]]
    assert "List Test Group" in names


@pytest.mark.asyncio
async def test_get_group_by_id(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Fetch a single group by its id."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Get By ID Group", "target": 75000.0},
        headers=headers,
    )
    group_id = create_resp.json()["id"]
    resp = await client.get(f"/api/v1/group-savings/{group_id}", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["name"] == "Get By ID Group"
    assert len(data["members"]) == 1


@pytest.mark.asyncio
async def test_get_group_not_found(client: AsyncClient, test_user: User):
    """Fetching a non-existent group returns 404."""
    headers = auth_headers(test_user)
    fake_id = str(uuid.uuid4())
    resp = await client.get(f"/api/v1/group-savings/{fake_id}", headers=headers)
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_join_group_via_invite_code(
    client: AsyncClient,
    test_user: User,
    test_user2: User,
    test_wallet: Wallet,
    test_wallet2: Wallet,
):
    """A second user can join a group using its invite code."""
    headers1 = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Join Test", "target": 100000.0},
        headers=headers1,
    )
    invite_code = create_resp.json()["invite_code"]

    headers2 = auth_headers(test_user2)
    resp = await client.post(
        f"/api/v1/group-savings/join?invite_code={invite_code}",
        headers=headers2,
    )
    assert resp.status_code == 200
    assert "Joined" in resp.json()["message"]


@pytest.mark.asyncio
async def test_join_group_invalid_code(client: AsyncClient, test_user: User):
    """Joining with an invalid invite code returns 404."""
    headers = auth_headers(test_user)
    resp = await client.post(
        "/api/v1/group-savings/join?invite_code=INVALIDX",
        headers=headers,
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_group_deposit(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Depositing to a group deducts from wallet and increases group total."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Deposit Group", "target": 100000.0},
        headers=headers,
    )
    group_id = create_resp.json()["id"]
    resp = await client.post(
        f"/api/v1/group-savings/{group_id}/deposit",
        json={"amount": 5000.0},
        headers=headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["group_total"] == 5000.0
    assert "deposited" in data["message"]


@pytest.mark.asyncio
async def test_group_deposit_insufficient_balance(
    client: AsyncClient, test_user: User, test_wallet: Wallet
):
    """Depositing more than the wallet balance returns 400."""
    headers = auth_headers(test_user)
    create_resp = await client.post(
        "/api/v1/group-savings",
        json={"name": "Overdraft Group", "target": 500000.0},
        headers=headers,
    )
    group_id = create_resp.json()["id"]
    resp = await client.post(
        f"/api/v1/group-savings/{group_id}/deposit",
        json={"amount": 999999999.0},
        headers=headers,
    )
    assert resp.status_code == 400


# ---------------------------------------------------------------------------
# Wishlist
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_wishlist_initially_empty(client: AsyncClient, test_user: User):
    """A new user has an empty wishlist."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/wishlist", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["items"] == []


@pytest.mark.asyncio
async def test_add_to_wishlist(
    client: AsyncClient, test_user: User, test_destination: Destination
):
    """Adding a destination to wishlist returns success."""
    headers = auth_headers(test_user)
    resp = await client.post(
        f"/api/v1/wishlist/{test_destination.id}", headers=headers
    )
    assert resp.status_code == 200
    assert "Added" in resp.json()["message"]


@pytest.mark.asyncio
async def test_add_to_wishlist_duplicate(
    client: AsyncClient, test_user: User, test_destination: Destination
):
    """Adding the same destination twice returns 400."""
    headers = auth_headers(test_user)
    await client.post(f"/api/v1/wishlist/{test_destination.id}", headers=headers)
    resp = await client.post(
        f"/api/v1/wishlist/{test_destination.id}", headers=headers
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_remove_from_wishlist(
    client: AsyncClient, test_user: User, test_destination: Destination
):
    """Removing a previously added destination succeeds."""
    headers = auth_headers(test_user)
    await client.post(f"/api/v1/wishlist/{test_destination.id}", headers=headers)
    resp = await client.delete(
        f"/api/v1/wishlist/{test_destination.id}", headers=headers
    )
    assert resp.status_code == 200
    assert "Removed" in resp.json()["message"]


@pytest.mark.asyncio
async def test_remove_from_wishlist_not_present(
    client: AsyncClient, test_user: User, test_destination: Destination
):
    """Removing a destination not in wishlist returns 404."""
    headers = auth_headers(test_user)
    resp = await client.delete(
        f"/api/v1/wishlist/{test_destination.id}", headers=headers
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_wishlist_count(
    client: AsyncClient, test_user: User, test_destination: Destination
):
    """Wishlist count endpoint returns correct count."""
    headers = auth_headers(test_user)
    await client.post(f"/api/v1/wishlist/{test_destination.id}", headers=headers)
    resp = await client.get(f"/api/v1/wishlist/count/{test_destination.id}")
    assert resp.status_code == 200
    assert resp.json()["wishlist_count"] >= 1


# ---------------------------------------------------------------------------
# Carbon Footprint
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_carbon_estimate(
    client: AsyncClient, test_destination: Destination
):
    """Carbon estimate returns calculated values."""
    payload = {
        "destination_id": str(test_destination.id),
        "flight_distance_km": 1000,
        "hotel_nights": 5,
        "car_rental_days": 3,
    }
    resp = await client.post("/api/v1/carbon/estimate", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["flight_co2_kg"] == 255.0
    assert data["hotel_co2_kg"] == 105.0
    assert data["car_co2_kg"] == 36.0
    assert data["total_co2_kg"] == 396.0
    assert data["offset_cost_kes"] == 19800.0
    assert "trees_equivalent" in data


@pytest.mark.asyncio
async def test_my_footprint_empty(client: AsyncClient, test_user: User):
    """A user with no trips has zero footprint."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/carbon/my-footprint", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_co2_kg"] == 0
    assert data["trip_count"] == 0


# ---------------------------------------------------------------------------
# Currency
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_get_exchange_rates(client: AsyncClient):
    """GET /currency/rates returns a base and rates dict."""
    resp = await client.get("/api/v1/currency/rates")
    assert resp.status_code == 200
    data = resp.json()
    assert data["base"] == "KES"
    assert "rates" in data


@pytest.mark.asyncio
async def test_convert_same_currency(client: AsyncClient):
    """Converting the same currency returns the original amount."""
    resp = await client.get(
        "/api/v1/currency/convert?amount=1000&from_currency=KES&to_currency=KES"
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["converted"] == 1000
    assert data["rate"] == 1.0


@pytest.mark.asyncio
async def test_convert_missing_rate(client: AsyncClient):
    """Converting between currencies with no rate returns 404."""
    resp = await client.get(
        "/api/v1/currency/convert?amount=100&from_currency=ZZZ&to_currency=YYY"
    )
    assert resp.status_code == 404


# ---------------------------------------------------------------------------
# Search
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_global_search(
    client: AsyncClient, test_destination: Destination, test_user: User
):
    """Search for the test destination by partial name."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/search?q=Maasai", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["query"] == "Maasai"
    assert data["total"] >= 1
    assert len(data["results"]["destinations"]) >= 1


@pytest.mark.asyncio
async def test_global_search_no_results(client: AsyncClient, test_user: User):
    """Search for a non-existent term returns zero results."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/search?q=xyznonexistent12345", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["total"] == 0


# ---------------------------------------------------------------------------
# Insurance
# ---------------------------------------------------------------------------

@pytest.mark.asyncio
async def test_insurance_quote(
    client: AsyncClient, test_destination: Destination
):
    """Get an insurance quote for a destination."""
    payload = {
        "destination_id": str(test_destination.id),
        "duration_days": 7,
        "travelers": 2,
        "tier": "standard",
    }
    resp = await client.post("/api/v1/insurance/quote", json=payload)
    assert resp.status_code == 200
    data = resp.json()
    assert data["tier"] == "standard"
    assert data["premium"] > 0
    assert data["currency"] == "KES"
    assert data["duration_days"] == 7
    assert data["travelers"] == 2
    assert "coverage" in data


@pytest.mark.asyncio
async def test_insurance_policies_empty(client: AsyncClient, test_user: User):
    """A user with no policies gets an empty list."""
    headers = auth_headers(test_user)
    resp = await client.get("/api/v1/insurance/policies", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["items"] == []
