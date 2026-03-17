"""Shared utilities for API v1 endpoints."""
import uuid
from datetime import datetime, date


def to_dict(obj):
    """Convert a SQLAlchemy ORM object to a JSON-serializable dict."""
    if obj is None:
        return None
    d = {}
    for c in obj.__table__.columns:
        val = getattr(obj, c.name)
        if isinstance(val, (datetime, date)):
            val = val.isoformat()
        elif isinstance(val, uuid.UUID):
            val = str(val)
        elif hasattr(val, 'value') and not isinstance(val, (str, int, float, bool)):
            val = val.value
        d[c.name] = val
    return d


def to_list(items):
    """Convert a list of ORM objects to a list of dicts."""
    return [to_dict(obj) for obj in items]
