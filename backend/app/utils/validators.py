import re
from typing import Any, Optional
from datetime import datetime


class ValidationError(Exception):
    """Custom validation error."""
    pass


def validate_email(email: str) -> bool:
    """
    Validate email address format.

    Args:
        email: Email address to validate

    Returns:
        True if valid, False otherwise
    """
    pattern = r"^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$"
    return bool(re.match(pattern, email))


def validate_password(password: str, min_length: int = 8) -> tuple[bool, str]:
    """
    Validate password strength.

    Args:
        password: Password to validate
        min_length: Minimum password length

    Returns:
        Tuple of (is_valid, message)
    """
    errors = []

    if len(password) < min_length:
        errors.append(f"Password must be at least {min_length} characters")

    if not re.search(r"[a-z]", password):
        errors.append("Password must contain lowercase letters")

    if not re.search(r"[A-Z]", password):
        errors.append("Password must contain uppercase letters")

    if not re.search(r"[0-9]", password):
        errors.append("Password must contain numbers")

    if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", password):
        errors.append("Password must contain special characters")

    if errors:
        return False, "; ".join(errors)

    return True, "Password is valid"


def validate_phone(phone: str) -> bool:
    """
    Validate phone number format.

    Args:
        phone: Phone number to validate

    Returns:
        True if valid, False otherwise
    """
    # Support multiple formats
    pattern = r"^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$"
    return bool(re.match(pattern, phone.replace(" ", "")))


def validate_url(url: str) -> bool:
    """
    Validate URL format.

    Args:
        url: URL to validate

    Returns:
        True if valid, False otherwise
    """
    pattern = r"^https?://[^\s/$.?#].[^\s]*$"
    return bool(re.match(pattern, url, re.IGNORECASE))


def validate_date(date_str: str, date_format: str = "%Y-%m-%d") -> bool:
    """
    Validate date string.

    Args:
        date_str: Date string to validate
        date_format: Expected date format

    Returns:
        True if valid, False otherwise
    """
    try:
        datetime.strptime(date_str, date_format)
        return True
    except ValueError:
        return False


def validate_range(
    value: float,
    min_value: Optional[float] = None,
    max_value: Optional[float] = None
) -> bool:
    """
    Validate numeric value is within range.

    Args:
        value: Value to validate
        min_value: Minimum allowed value
        max_value: Maximum allowed value

    Returns:
        True if valid, False otherwise
    """
    if min_value is not None and value < min_value:
        return False

    if max_value is not None and value > max_value:
        return False

    return True


def validate_length(
    value: str,
    min_length: Optional[int] = None,
    max_length: Optional[int] = None
) -> bool:
    """
    Validate string length.

    Args:
        value: String to validate
        min_length: Minimum length
        max_length: Maximum length

    Returns:
        True if valid, False otherwise
    """
    if min_length is not None and len(value) < min_length:
        return False

    if max_length is not None and len(value) > max_length:
        return False

    return True


def validate_choice(value: Any, choices: list) -> bool:
    """
    Validate value is in list of choices.

    Args:
        value: Value to validate
        choices: List of valid choices

    Returns:
        True if valid, False otherwise
    """
    return value in choices


def validate_currency(currency_code: str) -> bool:
    """
    Validate ISO 4217 currency code.

    Args:
        currency_code: Currency code to validate

    Returns:
        True if valid, False otherwise
    """
    valid_currencies = {
        "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "CHF", "CNY",
        "INR", "MXN", "BRL", "ZAR", "SGD", "HKD", "NZD", "KRW"
    }
    return currency_code.upper() in valid_currencies


def validate_country_code(country_code: str) -> bool:
    """
    Validate ISO 3166-1 country code.

    Args:
        country_code: Country code to validate (2-letter)

    Returns:
        True if valid, False otherwise
    """
    valid_countries = {
        "US", "GB", "FR", "DE", "JP", "AU", "CA", "IN", "BR",
        "MX", "ZA", "SG", "HK", "NZ", "KR", "IT", "ES", "NL",
        "SE", "CH", "AT", "BE", "DK", "FI", "NO", "PL", "TR",
        "AR", "CL", "CO", "PE", "VE", "TH", "MY", "ID", "PH"
    }
    return country_code.upper() in valid_countries


def validate_required(value: Any, field_name: str = "Field") -> bool:
    """
    Validate required field is not empty.

    Args:
        value: Value to validate
        field_name: Field name for error message

    Returns:
        True if valid, False otherwise
    """
    if value is None:
        return False

    if isinstance(value, str) and not value.strip():
        return False

    if isinstance(value, (list, dict)) and len(value) == 0:
        return False

    return True


def sanitize_string(value: str, max_length: Optional[int] = None) -> str:
    """
    Sanitize string input.

    Args:
        value: String to sanitize
        max_length: Maximum length to truncate to

    Returns:
        Sanitized string
    """
    # Remove leading/trailing whitespace
    sanitized = value.strip()

    # Remove control characters
    sanitized = "".join(char for char in sanitized if ord(char) >= 32)

    # Truncate if needed
    if max_length and len(sanitized) > max_length:
        sanitized = sanitized[:max_length]

    return sanitized


def validate_uuid(value: str) -> bool:
    """
    Validate UUID format.

    Args:
        value: UUID string to validate

    Returns:
        True if valid, False otherwise
    """
    pattern = r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
    return bool(re.match(pattern, value.lower()))


def validate_credit_card(card_number: str) -> bool:
    """
    Validate credit card number using Luhn algorithm.

    Args:
        card_number: Credit card number to validate

    Returns:
        True if valid, False otherwise
    """
    # Remove spaces and dashes
    card_number = card_number.replace(" ", "").replace("-", "")

    # Check if all digits
    if not card_number.isdigit():
        return False

    # Check length
    if len(card_number) < 13 or len(card_number) > 19:
        return False

    # Luhn algorithm
    total = 0
    for i, digit in enumerate(reversed(card_number)):
        d = int(digit)
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d

    return total % 10 == 0


def validate_destination_name(destination: str) -> bool:
    """
    Validate destination name.

    Args:
        destination: Destination name to validate

    Returns:
        True if valid, False otherwise
    """
    # Allow alphanumeric, spaces, commas, hyphens
    pattern = r"^[a-zA-Z0-9\s,\-]{2,100}$"
    return bool(re.match(pattern, destination))


def validate_budget(budget: float) -> bool:
    """
    Validate budget value.

    Args:
        budget: Budget amount to validate

    Returns:
        True if valid, False otherwise
    """
    return isinstance(budget, (int, float)) and budget > 0 and budget <= 1000000


def validate_duration(duration: int) -> bool:
    """
    Validate trip duration in days.

    Args:
        duration: Duration in days

    Returns:
        True if valid, False otherwise
    """
    return isinstance(duration, int) and 1 <= duration <= 365
