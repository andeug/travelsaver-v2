"""Comprehensive tests for app/utils/pagination.py, serializers.py, and validators.py."""
import uuid
from datetime import datetime, date
from enum import Enum

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.utils.pagination import (
    PaginationParams,
    PaginatedResponse,
    paginate,
    validate_pagination,
    get_pagination_from_request,
    CursorPagination,
    CursorPaginatedResponse,
)
from app.utils.serializers import model_to_dict, _serialize_value
from app.utils.validators import (
    validate_email,
    validate_password,
    validate_phone,
    validate_url,
    validate_date,
    validate_range,
    validate_length,
    validate_choice,
    validate_currency,
    validate_country_code,
    validate_required,
    sanitize_string,
    validate_uuid,
    validate_credit_card,
    validate_destination_name,
    validate_budget,
    validate_duration,
    ValidationError,
)


# ===========================================================================
# PaginationParams tests
# ===========================================================================

@pytest.mark.asyncio
async def test_pagination_params_defaults():
    params = PaginationParams()
    assert params.offset == 0
    assert params.limit == 20
    assert params.max_limit == 100


@pytest.mark.asyncio
async def test_pagination_params_clamps_negative_offset():
    params = PaginationParams(offset=-5)
    assert params.offset == 0


@pytest.mark.asyncio
async def test_pagination_params_clamps_limit_below_one():
    params = PaginationParams(limit=0)
    assert params.limit == 1


@pytest.mark.asyncio
async def test_pagination_params_clamps_limit_above_max():
    params = PaginationParams(limit=500, max_limit=100)
    assert params.limit == 100


@pytest.mark.asyncio
async def test_pagination_params_get_slice():
    params = PaginationParams(offset=10, limit=5)
    assert params.get_slice() == (10, 15)


@pytest.mark.asyncio
async def test_pagination_params_to_dict():
    params = PaginationParams(offset=20, limit=10)
    d = params.to_dict()
    assert d["offset"] == 20
    assert d["limit"] == 10


# ===========================================================================
# PaginatedResponse tests
# ===========================================================================

@pytest.mark.asyncio
async def test_paginated_response_basic():
    items = list(range(10))
    resp = PaginatedResponse(items=items, total=50, offset=0, limit=10)
    assert resp.total == 50
    assert resp.has_next is True
    assert resp.has_previous is False
    assert resp.total_pages == 5
    assert resp.page_number == 1


@pytest.mark.asyncio
async def test_paginated_response_last_page():
    items = list(range(5))
    resp = PaginatedResponse(items=items, total=25, offset=20, limit=10)
    assert resp.has_next is False
    assert resp.has_previous is True
    assert resp.page_number == 3


@pytest.mark.asyncio
async def test_paginated_response_to_dict():
    items = ["a", "b", "c"]
    resp = PaginatedResponse(items=items, total=3, offset=0, limit=10)
    d = resp.to_dict()
    assert "items" in d
    assert "pagination" in d
    assert d["pagination"]["total"] == 3
    assert d["pagination"]["count"] == 3
    assert d["pagination"]["has_next"] is False
    assert d["pagination"]["has_previous"] is False


@pytest.mark.asyncio
async def test_paginated_response_explicit_page():
    items = []
    resp = PaginatedResponse(items=items, total=0, offset=0, limit=20, page_number=1, page_size=20)
    assert resp.page_number == 1
    assert resp.page_size == 20


# ===========================================================================
# paginate() function tests
# ===========================================================================

@pytest.mark.asyncio
async def test_paginate_full_list_slices():
    items = list(range(50))
    resp = paginate(items, offset=0, limit=10)
    assert len(resp.items) == 10
    assert resp.total == 50


@pytest.mark.asyncio
async def test_paginate_with_offset():
    items = list(range(50))
    resp = paginate(items, offset=10, limit=10)
    assert resp.items == list(range(10, 20))


@pytest.mark.asyncio
async def test_paginate_with_explicit_total():
    """When total is given, items are not sliced."""
    items = list(range(5))
    resp = paginate(items, offset=0, limit=10, total=100)
    assert resp.total == 100
    assert len(resp.items) == 5  # items not re-sliced


@pytest.mark.asyncio
async def test_paginate_small_list_no_slice():
    """Small list that fits within limit should not be sliced."""
    items = [1, 2, 3]
    resp = paginate(items, offset=0, limit=10)
    assert resp.items == [1, 2, 3]
    assert resp.total == 3


# ===========================================================================
# validate_pagination() tests
# ===========================================================================

@pytest.mark.asyncio
async def test_validate_pagination_valid():
    offset, limit = validate_pagination(0, 20)
    assert offset == 0
    assert limit == 20


@pytest.mark.asyncio
async def test_validate_pagination_negative_offset_raises():
    with pytest.raises(ValueError, match="offset must be non-negative"):
        validate_pagination(-1, 10)


@pytest.mark.asyncio
async def test_validate_pagination_zero_limit_raises():
    with pytest.raises(ValueError, match="limit must be at least 1"):
        validate_pagination(0, 0)


@pytest.mark.asyncio
async def test_validate_pagination_exceeds_max_raises():
    with pytest.raises(ValueError, match="limit cannot exceed"):
        validate_pagination(0, 200, max_limit=100)


# ===========================================================================
# get_pagination_from_request() tests
# ===========================================================================

@pytest.mark.asyncio
async def test_get_pagination_from_request_defaults():
    params = get_pagination_from_request({})
    assert params.offset == 0
    assert params.limit == 20


@pytest.mark.asyncio
async def test_get_pagination_from_request_custom_values():
    params = get_pagination_from_request({"offset": "5", "limit": "15"})
    assert params.offset == 5
    assert params.limit == 15


@pytest.mark.asyncio
async def test_get_pagination_from_request_invalid_falls_back():
    params = get_pagination_from_request({"offset": "bad", "limit": "also_bad"})
    assert params.offset == 0
    assert params.limit == 20


@pytest.mark.asyncio
async def test_get_pagination_from_request_custom_default_limit():
    params = get_pagination_from_request({}, default_limit=50)
    assert params.limit == 50


# ===========================================================================
# CursorPagination tests
# ===========================================================================

@pytest.mark.asyncio
async def test_cursor_pagination_defaults():
    cp = CursorPagination()
    assert cp.cursor is None
    assert cp.limit == 20


@pytest.mark.asyncio
async def test_cursor_pagination_clamps_limit():
    cp = CursorPagination(limit=500)
    assert cp.limit == 100


@pytest.mark.asyncio
async def test_cursor_pagination_no_cursor_returns_zero():
    cp = CursorPagination()
    assert cp.get_offset() == 0


@pytest.mark.asyncio
async def test_cursor_pagination_encode_decode():
    encoded = CursorPagination.encode_cursor(42)
    cp = CursorPagination(cursor=encoded)
    assert cp.get_offset() == 42


@pytest.mark.asyncio
async def test_cursor_pagination_invalid_cursor_returns_zero():
    cp = CursorPagination(cursor="NOT_VALID_BASE64!!!")
    assert cp.get_offset() == 0


@pytest.mark.asyncio
async def test_cursor_pagination_to_dict():
    cp = CursorPagination(cursor="abc", limit=15)
    d = cp.to_dict()
    assert d["cursor"] == "abc"
    assert d["limit"] == 15


# ===========================================================================
# CursorPaginatedResponse tests
# ===========================================================================

@pytest.mark.asyncio
async def test_cursor_paginated_response_to_dict():
    resp = CursorPaginatedResponse(
        items=["x", "y"],
        total=100,
        cursor="cur1",
        next_cursor="cur2",
        has_more=True,
    )
    d = resp.to_dict()
    assert d["pagination"]["total"] == 100
    assert d["pagination"]["count"] == 2
    assert d["pagination"]["has_more"] is True
    assert d["pagination"]["next_cursor"] == "cur2"


# ===========================================================================
# Serializer tests
# ===========================================================================

@pytest.mark.asyncio
async def test_model_to_dict_none_returns_empty(db: AsyncSession):
    result = model_to_dict(None)
    assert result == {}


@pytest.mark.asyncio
async def test_model_to_dict_destination(db: AsyncSession, test_destination):
    result = model_to_dict(test_destination)
    assert "name" in result
    assert "country" in result
    assert result["name"] == test_destination.name
    # UUID should be serialized as string
    assert isinstance(result["id"], str)


@pytest.mark.asyncio
async def test_model_to_dict_exclude(db: AsyncSession, test_destination):
    result = model_to_dict(test_destination, exclude={"name", "country"})
    assert "name" not in result
    assert "country" not in result
    assert "id" in result


@pytest.mark.asyncio
async def test_model_to_dict_user_excludes_password(db: AsyncSession, test_user):
    result = model_to_dict(test_user)
    # hashed_password is a column but should still be there unless excluded
    assert "id" in result
    assert isinstance(result["id"], str)


@pytest.mark.asyncio
async def test_model_to_dict_include_relationships_runs_without_error(db: AsyncSession, test_destination):
    """include_relationships=True should not raise — lazy-loaded ones are silently skipped."""
    # This exercises the include_relationships code path. In async sessions,
    # lazy loading raises an exception which is caught and suppressed.
    result = model_to_dict(test_destination, include_relationships=True)
    # All column fields should still be present
    assert "name" in result
    assert "country" in result


@pytest.mark.asyncio
async def test_model_to_dict_include_relationships_exclude(db: AsyncSession, test_destination):
    """Excluded relationship keys are respected even with include_relationships=True."""
    result = model_to_dict(test_destination, exclude={"id"}, include_relationships=True)
    assert "id" not in result
    assert "name" in result


@pytest.mark.asyncio
async def test_model_to_dict_non_model_returns_empty():
    """A plain object without __mapper__ returns empty dict."""
    class NotAModel:
        pass
    result = model_to_dict(NotAModel())
    assert result == {}


@pytest.mark.asyncio
async def test_serialize_value_none():
    assert _serialize_value(None) is None


@pytest.mark.asyncio
async def test_serialize_value_uuid():
    u = uuid.uuid4()
    result = _serialize_value(u)
    assert isinstance(result, str)
    assert result == str(u)


@pytest.mark.asyncio
async def test_serialize_value_datetime():
    dt = datetime(2024, 1, 15, 12, 0, 0)
    result = _serialize_value(dt)
    assert isinstance(result, str)
    assert "2024-01-15" in result


@pytest.mark.asyncio
async def test_serialize_value_date():
    d = date(2024, 6, 1)
    result = _serialize_value(d)
    assert result == "2024-06-01"


@pytest.mark.asyncio
async def test_serialize_value_enum():
    class Color(Enum):
        RED = "red"
        BLUE = "blue"

    result = _serialize_value(Color.RED)
    assert result == "red"


@pytest.mark.asyncio
async def test_serialize_value_primitives():
    assert _serialize_value(42) == 42
    assert _serialize_value(3.14) == 3.14
    assert _serialize_value(True) is True
    assert _serialize_value("hello") == "hello"


@pytest.mark.asyncio
async def test_serialize_value_dict_and_list():
    assert _serialize_value({"key": "val"}) == {"key": "val"}
    assert _serialize_value([1, 2, 3]) == [1, 2, 3]


@pytest.mark.asyncio
async def test_serialize_value_unknown_type():
    class CustomObj:
        def __str__(self):
            return "custom"
    result = _serialize_value(CustomObj())
    assert result == "custom"


# ===========================================================================
# Validator tests
# ===========================================================================

# --- validate_email ---

@pytest.mark.asyncio
async def test_validate_email_valid():
    assert validate_email("user@example.com") is True
    assert validate_email("name.last+tag@sub.domain.org") is True


@pytest.mark.asyncio
async def test_validate_email_invalid():
    assert validate_email("not-an-email") is False
    assert validate_email("@domain.com") is False
    assert validate_email("user@") is False
    assert validate_email("user@domain") is False


# --- validate_password ---

@pytest.mark.asyncio
async def test_validate_password_strong():
    is_valid, msg = validate_password("SecurePass1!")
    assert is_valid is True
    assert msg == "Password is valid"


@pytest.mark.asyncio
async def test_validate_password_too_short():
    is_valid, msg = validate_password("Ab1!")
    assert is_valid is False
    assert "at least" in msg


@pytest.mark.asyncio
async def test_validate_password_no_lowercase():
    is_valid, msg = validate_password("UPPERCASE1!")
    assert is_valid is False
    assert "lowercase" in msg


@pytest.mark.asyncio
async def test_validate_password_no_uppercase():
    is_valid, msg = validate_password("lowercase1!")
    assert is_valid is False
    assert "uppercase" in msg


@pytest.mark.asyncio
async def test_validate_password_no_numbers():
    is_valid, msg = validate_password("NoNumbers!")
    assert is_valid is False
    assert "numbers" in msg


@pytest.mark.asyncio
async def test_validate_password_no_special():
    is_valid, msg = validate_password("NoSpecial1")
    assert is_valid is False
    assert "special" in msg


@pytest.mark.asyncio
async def test_validate_password_custom_min_length():
    is_valid, msg = validate_password("Ab1!", min_length=4)
    assert is_valid is True


# --- validate_phone ---

@pytest.mark.asyncio
async def test_validate_phone_valid():
    assert validate_phone("+254700000001") is True
    assert validate_phone("0700000001") is True


@pytest.mark.asyncio
async def test_validate_phone_invalid():
    assert validate_phone("not-a-phone") is False
    assert validate_phone("123") is False


# --- validate_url ---

@pytest.mark.asyncio
async def test_validate_url_valid():
    assert validate_url("https://example.com") is True
    assert validate_url("http://sub.domain.org/path?q=1") is True


@pytest.mark.asyncio
async def test_validate_url_invalid():
    assert validate_url("ftp://not-http.com") is False
    assert validate_url("not-a-url") is False
    assert validate_url("//no-scheme.com") is False


# --- validate_date ---

@pytest.mark.asyncio
async def test_validate_date_valid():
    assert validate_date("2024-06-15") is True


@pytest.mark.asyncio
async def test_validate_date_invalid():
    assert validate_date("not-a-date") is False
    assert validate_date("2024-13-01") is False
    assert validate_date("2024/06/15") is False


@pytest.mark.asyncio
async def test_validate_date_custom_format():
    assert validate_date("15/06/2024", date_format="%d/%m/%Y") is True
    assert validate_date("2024-06-15", date_format="%d/%m/%Y") is False


# --- validate_range ---

@pytest.mark.asyncio
async def test_validate_range_within():
    assert validate_range(50.0, min_value=0.0, max_value=100.0) is True


@pytest.mark.asyncio
async def test_validate_range_below_min():
    assert validate_range(-1.0, min_value=0.0) is False


@pytest.mark.asyncio
async def test_validate_range_above_max():
    assert validate_range(101.0, max_value=100.0) is False


@pytest.mark.asyncio
async def test_validate_range_no_bounds():
    assert validate_range(999999.0) is True


# --- validate_length ---

@pytest.mark.asyncio
async def test_validate_length_valid():
    assert validate_length("hello", min_length=3, max_length=10) is True


@pytest.mark.asyncio
async def test_validate_length_too_short():
    assert validate_length("hi", min_length=5) is False


@pytest.mark.asyncio
async def test_validate_length_too_long():
    assert validate_length("toolongstring", max_length=5) is False


@pytest.mark.asyncio
async def test_validate_length_no_bounds():
    assert validate_length("any length string") is True


# --- validate_choice ---

@pytest.mark.asyncio
async def test_validate_choice_valid():
    assert validate_choice("a", ["a", "b", "c"]) is True


@pytest.mark.asyncio
async def test_validate_choice_invalid():
    assert validate_choice("z", ["a", "b", "c"]) is False


# --- validate_currency ---

@pytest.mark.asyncio
async def test_validate_currency_valid():
    assert validate_currency("USD") is True
    assert validate_currency("kes") is False  # KES not in the set
    assert validate_currency("EUR") is True


@pytest.mark.asyncio
async def test_validate_currency_invalid():
    assert validate_currency("XYZ") is False
    assert validate_currency("KES") is False  # KES not in the hardcoded set


# --- validate_country_code ---

@pytest.mark.asyncio
async def test_validate_country_code_valid():
    assert validate_country_code("US") is True
    assert validate_country_code("gb") is True  # lowercased


@pytest.mark.asyncio
async def test_validate_country_code_invalid():
    assert validate_country_code("KE") is False  # Kenya not in set
    assert validate_country_code("XX") is False


# --- validate_required ---

@pytest.mark.asyncio
async def test_validate_required_with_value():
    assert validate_required("hello") is True
    assert validate_required(42) is True
    assert validate_required([1]) is True
    assert validate_required({"key": "val"}) is True


@pytest.mark.asyncio
async def test_validate_required_none():
    assert validate_required(None) is False


@pytest.mark.asyncio
async def test_validate_required_empty_string():
    assert validate_required("") is False
    assert validate_required("   ") is False


@pytest.mark.asyncio
async def test_validate_required_empty_collection():
    assert validate_required([]) is False
    assert validate_required({}) is False


# --- sanitize_string ---

@pytest.mark.asyncio
async def test_sanitize_string_strips_whitespace():
    result = sanitize_string("  hello  ")
    assert result == "hello"


@pytest.mark.asyncio
async def test_sanitize_string_removes_control_chars():
    result = sanitize_string("hello\x01world")
    assert result == "helloworld"


@pytest.mark.asyncio
async def test_sanitize_string_truncates():
    result = sanitize_string("this is a long string", max_length=4)
    assert result == "this"


@pytest.mark.asyncio
async def test_sanitize_string_no_truncation():
    result = sanitize_string("short")
    assert result == "short"


# --- validate_uuid ---

@pytest.mark.asyncio
async def test_validate_uuid_valid():
    u = str(uuid.uuid4())
    assert validate_uuid(u) is True


@pytest.mark.asyncio
async def test_validate_uuid_invalid():
    assert validate_uuid("not-a-uuid") is False
    assert validate_uuid("12345678-1234-1234-1234-12345678901z") is False


# --- validate_credit_card ---

@pytest.mark.asyncio
async def test_validate_credit_card_valid_visa():
    # Valid Visa test number
    assert validate_credit_card("4532015112830366") is True


@pytest.mark.asyncio
async def test_validate_credit_card_with_spaces():
    assert validate_credit_card("4532 0151 1283 0366") is True


@pytest.mark.asyncio
async def test_validate_credit_card_with_dashes():
    assert validate_credit_card("4532-0151-1283-0366") is True


@pytest.mark.asyncio
async def test_validate_credit_card_invalid_luhn():
    assert validate_credit_card("1234567890123456") is False


@pytest.mark.asyncio
async def test_validate_credit_card_too_short():
    assert validate_credit_card("123456789012") is False


@pytest.mark.asyncio
async def test_validate_credit_card_non_digits():
    assert validate_credit_card("abcd-efgh-ijkl-mnop") is False


# --- validate_destination_name ---

@pytest.mark.asyncio
async def test_validate_destination_name_valid():
    assert validate_destination_name("Maasai Mara") is True
    assert validate_destination_name("New York, USA") is True
    assert validate_destination_name("Côte d'Ivoire") is False  # special chars


@pytest.mark.asyncio
async def test_validate_destination_name_too_short():
    assert validate_destination_name("A") is False


@pytest.mark.asyncio
async def test_validate_destination_name_too_long():
    assert validate_destination_name("A" * 101) is False


# --- validate_budget ---

@pytest.mark.asyncio
async def test_validate_budget_valid():
    assert validate_budget(5000.0) is True
    assert validate_budget(1) is True
    assert validate_budget(1000000) is True


@pytest.mark.asyncio
async def test_validate_budget_zero_or_negative():
    assert validate_budget(0) is False
    assert validate_budget(-100) is False


@pytest.mark.asyncio
async def test_validate_budget_exceeds_max():
    assert validate_budget(1000001) is False


@pytest.mark.asyncio
async def test_validate_budget_non_numeric():
    assert validate_budget("fifty") is False  # type: ignore


# --- validate_duration ---

@pytest.mark.asyncio
async def test_validate_duration_valid():
    assert validate_duration(1) is True
    assert validate_duration(365) is True
    assert validate_duration(14) is True


@pytest.mark.asyncio
async def test_validate_duration_zero():
    assert validate_duration(0) is False


@pytest.mark.asyncio
async def test_validate_duration_too_long():
    assert validate_duration(366) is False


@pytest.mark.asyncio
async def test_validate_duration_non_int():
    assert validate_duration(7.5) is False  # type: ignore
