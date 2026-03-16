from typing import Generic, List, Optional, TypeVar, Dict, Any
from math import ceil

T = TypeVar("T")


class PaginationParams:
    """Pagination parameters helper."""

    def __init__(self, offset: int = 0, limit: int = 20, max_limit: int = 100):
        """
        Initialize pagination parameters.

        Args:
            offset: Number of items to skip
            limit: Number of items to return
            max_limit: Maximum allowed limit
        """
        self.offset = max(0, offset)
        self.limit = min(max(1, limit), max_limit)
        self.max_limit = max_limit

    def get_slice(self) -> tuple:
        """Get slice tuple for list slicing."""
        return (self.offset, self.offset + self.limit)

    def to_dict(self) -> Dict[str, int]:
        """Convert to dictionary."""
        return {
            "offset": self.offset,
            "limit": self.limit
        }


class PaginatedResponse(Generic[T]):
    """Generic paginated response wrapper."""

    def __init__(
        self,
        items: List[T],
        total: int,
        offset: int,
        limit: int,
        page_number: Optional[int] = None,
        page_size: Optional[int] = None
    ):
        """
        Initialize paginated response.

        Args:
            items: List of items in current page
            total: Total number of items
            offset: Current offset
            limit: Current limit
            page_number: Page number (1-indexed)
            page_size: Items per page
        """
        self.items = items
        self.total = total
        self.offset = offset
        self.limit = limit

        # Calculate pagination metadata
        self.page_number = page_number or (offset // limit + 1) if limit > 0 else 1
        self.page_size = page_size or limit
        self.total_pages = ceil(total / limit) if limit > 0 else 1
        self.has_next = (offset + limit) < total
        self.has_previous = offset > 0

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary representation."""
        return {
            "items": self.items,
            "pagination": {
                "total": self.total,
                "count": len(self.items),
                "offset": self.offset,
                "limit": self.limit,
                "page": self.page_number,
                "pages": self.total_pages,
                "has_next": self.has_next,
                "has_previous": self.has_previous
            }
        }


def paginate(
    items: List[T],
    offset: int = 0,
    limit: int = 20,
    total: Optional[int] = None
) -> PaginatedResponse[T]:
    """
    Create a paginated response from a list of items.

    Args:
        items: Full list of items or page items
        offset: Number of items to skip
        limit: Number of items per page
        total: Total count (if None, uses len(items))

    Returns:
        PaginatedResponse with paginated items
    """
    total_count = total if total is not None else len(items)

    # If items is the full list, slice it
    if total is None and len(items) > limit:
        page_items = items[offset:offset + limit]
    else:
        page_items = items

    return PaginatedResponse(
        items=page_items,
        total=total_count,
        offset=offset,
        limit=limit
    )


def validate_pagination(offset: int, limit: int, max_limit: int = 100) -> tuple:
    """
    Validate and normalize pagination parameters.

    Args:
        offset: Requested offset
        limit: Requested limit
        max_limit: Maximum allowed limit

    Returns:
        Tuple of (valid_offset, valid_limit)

    Raises:
        ValueError: If parameters are invalid
    """
    if offset < 0:
        raise ValueError("offset must be non-negative")

    if limit < 1:
        raise ValueError("limit must be at least 1")

    if limit > max_limit:
        raise ValueError(f"limit cannot exceed {max_limit}")

    return offset, limit


def get_pagination_from_request(
    query_params: Dict[str, Any],
    max_limit: int = 100,
    default_limit: int = 20
) -> PaginationParams:
    """
    Extract pagination parameters from request query parameters.

    Args:
        query_params: Query parameters dictionary
        max_limit: Maximum allowed limit
        default_limit: Default limit if not provided

    Returns:
        PaginationParams object
    """
    try:
        offset = int(query_params.get("offset", 0))
    except (ValueError, TypeError):
        offset = 0

    try:
        limit = int(query_params.get("limit", default_limit))
    except (ValueError, TypeError):
        limit = default_limit

    return PaginationParams(
        offset=offset,
        limit=limit,
        max_limit=max_limit
    )


class CursorPagination:
    """Cursor-based pagination helper (for efficient keyset pagination)."""

    def __init__(self, cursor: Optional[str] = None, limit: int = 20):
        """
        Initialize cursor pagination.

        Args:
            cursor: Pagination cursor (base64 encoded)
            limit: Number of items to return
        """
        self.cursor = cursor
        self.limit = min(max(1, limit), 100)

    def get_offset(self) -> int:
        """Decode cursor to offset."""
        if not self.cursor:
            return 0

        try:
            import base64
            decoded = base64.b64decode(self.cursor).decode()
            return int(decoded)
        except Exception:
            return 0

    @staticmethod
    def encode_cursor(offset: int) -> str:
        """Encode offset to cursor."""
        import base64
        return base64.b64encode(str(offset).encode()).decode()

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary."""
        return {
            "cursor": self.cursor,
            "limit": self.limit
        }


class CursorPaginatedResponse(Generic[T]):
    """Cursor-based paginated response."""

    def __init__(
        self,
        items: List[T],
        total: int,
        cursor: Optional[str] = None,
        next_cursor: Optional[str] = None,
        has_more: bool = False
    ):
        """
        Initialize cursor paginated response.

        Args:
            items: Items in current page
            total: Total item count
            cursor: Current cursor
            next_cursor: Cursor for next page
            has_more: Whether more items exist
        """
        self.items = items
        self.total = total
        self.cursor = cursor
        self.next_cursor = next_cursor
        self.has_more = has_more

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary."""
        return {
            "items": self.items,
            "pagination": {
                "total": self.total,
                "count": len(self.items),
                "cursor": self.cursor,
                "next_cursor": self.next_cursor,
                "has_more": self.has_more
            }
        }
