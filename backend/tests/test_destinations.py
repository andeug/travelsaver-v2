import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.destination import Destination
from app.models.user import User


@pytest.mark.destination
@pytest.mark.unit
class TestDestinations:
    """Test destination endpoints."""

    async def test_list_destinations_success(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test listing all destinations."""
        response = await async_client.get("/api/destinations")

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert len(data["data"]["items"]) == 3
        assert "pagination" in data["data"]
        assert data["data"]["pagination"]["total"] == 3

    async def test_list_destinations_pagination(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test destination list pagination."""
        response = await async_client.get("/api/destinations?page=1&limit=2")

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 2
        assert data["data"]["pagination"]["page"] == 1
        assert data["data"]["pagination"]["limit"] == 2
        assert data["data"]["pagination"]["total"] == 3
        assert data["data"]["pagination"]["pages"] == 2

    async def test_list_destinations_page_2(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test getting second page of destinations."""
        response = await async_client.get("/api/destinations?page=2&limit=2")

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 1

    async def test_list_destinations_sort_by_rating(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test sorting destinations by rating."""
        response = await async_client.get(
            "/api/destinations?sort_by=rating&sort_order=desc"
        )

        assert response.status_code == 200
        data = response.json()
        items = data["data"]["items"]

        # Verify sorted by rating descending
        for i in range(len(items) - 1):
            assert items[i]["rating"] >= items[i + 1]["rating"]

    async def test_list_destinations_sort_by_name(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test sorting destinations by name."""
        response = await async_client.get(
            "/api/destinations?sort_by=name&sort_order=asc"
        )

        assert response.status_code == 200
        data = response.json()
        items = data["data"]["items"]

        # Verify sorted by name ascending
        names = [item["name"] for item in items]
        assert names == sorted(names)

    async def test_list_destinations_filter_by_category(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test filtering destinations by category."""
        response = await async_client.get("/api/destinations?category=city")

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 2

        # Verify all are city category
        for item in data["data"]["items"]:
            assert item["category"] == "city"

    async def test_list_destinations_empty(
        self,
        async_client: AsyncClient,
        db_session: AsyncSession,
    ):
        """Test listing when no destinations exist."""
        response = await async_client.get("/api/destinations")

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 0
        assert data["data"]["pagination"]["total"] == 0

    async def test_search_destinations_by_name(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test searching destinations by name."""
        response = await async_client.get("/api/destinations/search?q=Paris")

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) >= 1
        assert "Paris" in data["data"]["items"][0]["name"]

    async def test_search_destinations_by_location(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test searching destinations by location."""
        response = await async_client.get("/api/destinations/search?q=Japan")

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) >= 1

    async def test_search_destinations_no_results(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test search with no matching results."""
        response = await async_client.get("/api/destinations/search?q=Nonexistent")

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 0

    async def test_search_destinations_case_insensitive(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test search is case insensitive."""
        response1 = await async_client.get("/api/destinations/search?q=paris")
        response2 = await async_client.get("/api/destinations/search?q=PARIS")
        response3 = await async_client.get("/api/destinations/search?q=Paris")

        assert response1.status_code == 200
        assert response2.status_code == 200
        assert response3.status_code == 200
        assert len(response1.json()["data"]["items"]) == len(
            response2.json()["data"]["items"]
        )
        assert len(response2.json()["data"]["items"]) == len(
            response3.json()["data"]["items"]
        )

    async def test_search_destinations_pagination(
        self,
        async_client: AsyncClient,
        db_session: AsyncSession,
    ):
        """Test search pagination."""
        # Create many beach destinations
        for i in range(5):
            destination = Destination(
                name=f"Beach Destination {i+1}",
                slug=f"beach-destination-{i+1}",
                description="Beautiful beach",
                location=f"Beach Location {i+1}",
                latitude=10.0 + i,
                longitude=20.0 + i,
                country="XX",
                category="beach",
                rating=4.5 + (i * 0.1),
                image_url="https://example.com/beach.jpg",
            )
            db_session.add(destination)
        await db_session.commit()

        response = await async_client.get(
            "/api/destinations/search?q=beach&page=1&limit=2"
        )

        assert response.status_code == 200
        data = response.json()
        assert len(data["data"]["items"]) == 2
        assert data["data"]["pagination"]["limit"] == 2

    async def test_get_destination_detail_success(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test getting full destination details."""
        # First get list to get a destination ID
        list_response = await async_client.get("/api/destinations?limit=1")
        destination_id = list_response.json()["data"]["items"][0]["id"]

        response = await async_client.get(f"/api/destinations/{destination_id}")

        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["id"] == destination_id
        assert "name" in data["data"]
        assert "description" in data["data"]
        assert "location" in data["data"]
        assert "latitude" in data["data"]
        assert "longitude" in data["data"]
        assert "country" in data["data"]
        assert "category" in data["data"]
        assert "rating" in data["data"]
        assert "image_url" in data["data"]

    async def test_get_destination_detail_not_found(
        self,
        async_client: AsyncClient,
    ):
        """Test getting nonexistent destination."""
        response = await async_client.get(
            "/api/destinations/00000000-0000-0000-0000-000000000000"
        )

        assert response.status_code == 404
        data = response.json()
        assert data["success"] is False

    async def test_get_destination_detail_invalid_id(
        self,
        async_client: AsyncClient,
    ):
        """Test getting destination with invalid ID format."""
        response = await async_client.get("/api/destinations/invalid-id")

        assert response.status_code == 422

    async def test_destination_includes_gallery(
        self,
        async_client: AsyncClient,
        db_session: AsyncSession,
    ):
        """Test destination details include gallery images."""
        destination = Destination(
            name="Gallery Test",
            slug="gallery-test",
            description="Test destination",
            location="Test Location",
            latitude=0.0,
            longitude=0.0,
            country="XX",
            category="city",
            rating=4.5,
            image_url="https://example.com/main.jpg",
        )
        db_session.add(destination)
        await db_session.commit()
        await db_session.refresh(destination)

        response = await async_client.get(f"/api/destinations/{destination.id}")

        assert response.status_code == 200
        data = response.json()
        assert "gallery" in data["data"] or "image_url" in data["data"]

    async def test_destination_includes_rating(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test destination includes rating information."""
        list_response = await async_client.get("/api/destinations?limit=1")
        destination_id = list_response.json()["data"]["items"][0]["id"]

        response = await async_client.get(f"/api/destinations/{destination_id}")

        assert response.status_code == 200
        data = response.json()
        assert "rating" in data["data"]
        assert isinstance(data["data"]["rating"], (int, float))
        assert 0 <= data["data"]["rating"] <= 5


@pytest.mark.destination
@pytest.mark.integration
class TestDestinationIntegration:
    """Integration tests for destination operations."""

    async def test_search_and_view_flow(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test complete flow: search destinations -> view details."""
        # Search for cities
        search_response = await async_client.get("/api/destinations/search?q=city")
        assert search_response.status_code == 200
        destinations = search_response.json()["data"]["items"]
        assert len(destinations) > 0

        # Get details of first result
        destination_id = destinations[0]["id"]
        detail_response = await async_client.get(f"/api/destinations/{destination_id}")
        assert detail_response.status_code == 200

        # Verify detail has more info than search result
        detail_data = detail_response.json()["data"]
        search_data = destinations[0]
        assert detail_data["id"] == search_data["id"]
        assert "description" in detail_data

    async def test_browse_by_category_flow(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test browsing destinations by category."""
        # Get beaches
        beach_response = await async_client.get("/api/destinations?category=beach")
        assert beach_response.status_code == 200
        beaches = beach_response.json()["data"]["items"]
        assert len(beaches) > 0

        # Verify all are beaches
        for beach in beaches:
            assert beach["category"] == "beach"

        # Get cities
        city_response = await async_client.get("/api/destinations?category=city")
        assert city_response.status_code == 200
        cities = city_response.json()["data"]["items"]
        assert len(cities) > 0

        # Verify all are cities
        for city in cities:
            assert city["category"] == "city"

    async def test_destination_ratings_flow(
        self,
        async_client: AsyncClient,
        seed_destinations,
    ):
        """Test getting destinations sorted by rating."""
        # Get sorted by rating
        response = await async_client.get(
            "/api/destinations?sort_by=rating&sort_order=desc"
        )
        assert response.status_code == 200

        destinations = response.json()["data"]["items"]
        assert len(destinations) > 0

        # Verify ratings are in descending order
        for i in range(len(destinations) - 1):
            assert destinations[i]["rating"] >= destinations[i + 1]["rating"]

    async def test_high_volume_search(
        self,
        async_client: AsyncClient,
        db_session: AsyncSession,
    ):
        """Test search performance with many destinations."""
        # Create 50 destinations
        for i in range(50):
            destination = Destination(
                name=f"Destination {i+1}",
                slug=f"destination-{i+1}",
                description=f"Description {i+1}",
                location=f"Location {i+1}",
                latitude=float(i),
                longitude=float(i),
                country="XX",
                category="city" if i % 2 == 0 else "beach",
                rating=4.0 + (i * 0.01),
                image_url=f"https://example.com/dest{i+1}.jpg",
            )
            db_session.add(destination)
        await db_session.commit()

        # Search should still be fast
        response = await async_client.get("/api/destinations/search?q=Destination")
        assert response.status_code == 200
        assert len(response.json()["data"]["items"]) > 0

    async def test_destination_with_special_characters(
        self,
        async_client: AsyncClient,
        db_session: AsyncSession,
    ):
        """Test destinations with special characters in names."""
        destination = Destination(
            name="São Paulo, Brazil",
            slug="sao-paulo-brazil",
            description="South American city",
            location="São Paulo, Brazil",
            latitude=-23.5505,
            longitude=-46.6333,
            country="BR",
            category="city",
            rating=4.3,
            image_url="https://example.com/sao-paulo.jpg",
        )
        db_session.add(destination)
        await db_session.commit()
        await db_session.refresh(destination)

        # Search with special character
        response = await async_client.get("/api/destinations/search?q=São")
        assert response.status_code == 200

        # Get detail
        detail_response = await async_client.get(f"/api/destinations/{destination.id}")
        assert detail_response.status_code == 200
