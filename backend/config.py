"""Settings for the Gemini connection. Values come from environment variables / the .env file."""
import os
from pathlib import Path

try:  # python-dotenv is optional; it just loads the .env file
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parent / ".env", override=True)
except ImportError:
    pass

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")

# Model names change over time. Check the current list at https://ai.google.dev/gemini-api/docs/models
# and override these in .env if needed, no code change required.
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
GEMINI_FALLBACK_MODEL = os.getenv("GEMINI_FALLBACK_MODEL", "gemini-3.5-flash-lite")

TEMPERATURE = float(os.getenv("GEMINI_TEMPERATURE", "0.7"))
MAX_RETRIES = int(os.getenv("GEMINI_MAX_RETRIES", "3"))            # attempts per request
RETRY_DELAY_SECONDS = float(os.getenv("GEMINI_RETRY_DELAY", "2"))   # doubles after each failure
REQUEST_TIMEOUT_SECONDS = int(os.getenv("GEMINI_TIMEOUT", "30"))

MONGODB_URI = os.getenv("MONGODB_URI", "").strip()
MONGODB_DB_NAME = os.getenv("MONGODB_DB_NAME", "pactora").strip() or "pactora"
JWT_SECRET = os.getenv("JWT_SECRET", "pactora-dev-secret-change-in-production")

VALID_DECISIONS = ("accept", "counter", "reject")


def require_api_key() -> str:
    if not GEMINI_API_KEY:
        raise RuntimeError(
            "GEMINI_API_KEY is missing. Create a key in Google AI Studio and put it in a .env file "
            "(see .env.example)."
        )
    return GEMINI_API_KEY
