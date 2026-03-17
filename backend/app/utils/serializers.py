"""Generic SQLAlchemy model serialization utilities."""
from datetime import datetime, date
from enum import Enum
from uuid import UUID
from typing import Any, Optional, Set


def model_to_dict(
    instance: Any,
    exclude: Optional[Set[str]] = None,
    include_relationships: bool = False,
) -> dict:
    """Convert a SQLAlchemy model instance to a JSON-serializable dict.

    Args:
        instance: SQLAlchemy model instance
        exclude: Set of field names to exclude
        include_relationships: Whether to include relationship fields (shallow)
    """
    if instance is None:
        return {}

    exclude = exclude or set()
    result = {}

    # Get column attributes
    mapper = instance.__class__.__mapper__ if hasattr(instance.__class__, '__mapper__') else None
    if mapper is None:
        return {}

    for column in mapper.columns:
        key = column.key
        if key in exclude:
            continue

        value = getattr(instance, key, None)
        result[key] = _serialize_value(value)

    if include_relationships:
        for rel in mapper.relationships:
            key = rel.key
            if key in exclude:
                continue
            try:
                value = getattr(instance, key, None)
                if value is None:
                    result[key] = None
                elif isinstance(value, list):
                    result[key] = [model_to_dict(item, exclude={"password", "hashed_password"}) for item in value[:10]]
                else:
                    result[key] = model_to_dict(value, exclude={"password", "hashed_password"})
            except Exception:
                # Lazy-loaded relationship not available
                pass

    return result


def _serialize_value(value: Any) -> Any:
    """Serialize a single value to JSON-compatible format."""
    if value is None:
        return None
    if isinstance(value, UUID):
        return str(value)
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Enum):
        return value.value
    if isinstance(value, (dict, list)):
        return value
    if isinstance(value, (str, int, float, bool)):
        return value
    return str(value)
