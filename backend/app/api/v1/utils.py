"""Shared utilities for API v1 endpoints."""
from app.utils.serializers import model_to_dict


def to_dict(obj, exclude: set = None):
    """Convert a SQLAlchemy ORM object to a JSON-serializable dict."""
    return model_to_dict(obj, exclude=exclude)


def to_list(items, exclude: set = None):
    """Convert a list of ORM objects to a list of dicts."""
    return [to_dict(obj, exclude=exclude) for obj in items]
