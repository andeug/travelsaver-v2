"""HTML email template loader with variable substitution.

Usage:
    from app.templates import render_template

    html = render_template("welcome", {
        "user_name": "Alice",
        "cta_url": "https://travelsaver.com/explore",
    })
"""

import logging
import os
import re
from pathlib import Path
from typing import Any

logger = logging.getLogger(__name__)

# Directory containing the HTML template files
_TEMPLATE_DIR = Path(__file__).parent


def render_template(template_name: str, variables: dict[str, Any] | None = None) -> str:
    """Load an HTML template and substitute ``{{ variable }}`` placeholders.

    The *template_name* is resolved as ``<template_name>.html`` inside the
    templates directory.  If the template contains a ``{{ BASE_CONTENT }}``
    placeholder **and** the file ``base.html`` exists, the template body is
    injected into the base layout automatically.

    Parameters
    ----------
    template_name:
        Filename stem (e.g. ``"welcome"`` for ``welcome.html``).
    variables:
        Mapping of placeholder names to their replacement values.
        Missing keys are replaced with an empty string.

    Returns
    -------
    str
        Fully rendered HTML string.
    """
    variables = variables or {}

    # Load the child template
    child_path = _TEMPLATE_DIR / f"{template_name}.html"
    if not child_path.exists():
        logger.error("Email template not found: %s", child_path)
        raise FileNotFoundError(f"Email template '{template_name}.html' not found")

    child_html = child_path.read_text(encoding="utf-8")

    # If a base template exists, inject the child content into it
    base_path = _TEMPLATE_DIR / "base.html"
    if base_path.exists() and template_name != "base":
        base_html = base_path.read_text(encoding="utf-8")
        # Extract a subject line from the child if present (<!-- subject: ... -->)
        subject_match = re.search(r"<!--\s*subject:\s*(.+?)\s*-->", child_html)
        if subject_match:
            variables.setdefault("email_subject", subject_match.group(1))
        html = base_html.replace("{{ BODY_CONTENT }}", child_html)
    else:
        html = child_html

    # Substitute all {{ variable }} placeholders
    def _replacer(match: re.Match) -> str:
        key = match.group(1).strip()
        value = variables.get(key, "")
        return str(value)

    html = re.sub(r"\{\{\s*(.+?)\s*\}\}", _replacer, html)

    return html


def list_templates() -> list[str]:
    """Return a list of available template names (without the .html extension)."""
    return sorted(
        p.stem
        for p in _TEMPLATE_DIR.glob("*.html")
        if p.stem != "base"
    )
