"""Simple multi-language translation system using JSON files.

Supported languages: en (English), sw (Swahili), fr (French), es (Spanish).

Usage:
    from app.core.i18n import get_translation, t

    msg = get_translation("email.welcome_subject", language="sw")
    # or shorthand
    msg = t("error.not_found", "fr")
"""
import json
import logging
from pathlib import Path
from typing import Optional

logger = logging.getLogger(__name__)

SUPPORTED_LANGUAGES = ("en", "sw", "fr", "es")
DEFAULT_LANGUAGE = "en"

# Directory containing translation JSON files
_TRANSLATIONS_DIR = Path(__file__).resolve().parent.parent / "translations"

# In-memory cache: {language: {key: value}}
_cache: dict[str, dict[str, str]] = {}


def _load_language(language: str) -> dict[str, str]:
    """Load a language file from disk and flatten nested keys with dot notation."""
    filepath = _TRANSLATIONS_DIR / f"{language}.json"
    if not filepath.exists():
        logger.warning("Translation file not found: %s", filepath)
        return {}

    try:
        with open(filepath, "r", encoding="utf-8") as f:
            raw = json.load(f)
    except (json.JSONDecodeError, OSError) as exc:
        logger.error("Failed to load translation file %s: %s", filepath, exc)
        return {}

    # Flatten nested dicts: {"email": {"welcome": "Hello"}} -> {"email.welcome": "Hello"}
    flat: dict[str, str] = {}

    def _flatten(obj: dict, prefix: str = ""):
        for key, value in obj.items():
            full_key = f"{prefix}.{key}" if prefix else key
            if isinstance(value, dict):
                _flatten(value, full_key)
            else:
                flat[full_key] = str(value)

    _flatten(raw)
    return flat


def _get_translations(language: str) -> dict[str, str]:
    """Retrieve translations for a language, loading from disk on first access."""
    if language not in _cache:
        _cache[language] = _load_language(language)
    return _cache[language]


def get_translation(key: str, language: str = DEFAULT_LANGUAGE) -> str:
    """Look up a translation key in the given language.

    Falls back to English if the key is missing in the requested language,
    and returns the key itself if no translation exists at all.

    Args:
        key: Dot-separated translation key, e.g. ``"email.welcome_subject"``.
        language: ISO 639-1 language code (``"en"``, ``"sw"``, ``"fr"``, ``"es"``).

    Returns:
        Translated string, English fallback, or the raw key.
    """
    if language not in SUPPORTED_LANGUAGES:
        language = DEFAULT_LANGUAGE

    translations = _get_translations(language)
    value = translations.get(key)
    if value is not None:
        return value

    # Fallback to English
    if language != DEFAULT_LANGUAGE:
        en_translations = _get_translations(DEFAULT_LANGUAGE)
        value = en_translations.get(key)
        if value is not None:
            return value

    # Return the raw key as a last resort
    return key


# Convenience alias
t = get_translation


def reload_translations() -> None:
    """Clear the translation cache so files are re-read on next access."""
    _cache.clear()


def get_supported_languages() -> tuple[str, ...]:
    """Return the tuple of supported language codes."""
    return SUPPORTED_LANGUAGES
