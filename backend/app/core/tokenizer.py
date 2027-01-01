"""Lazy tokenizer with offline fallback.

tiktoken downloads its BPE vocabulary on first use, which fails on restricted
networks (and would crash the app at import time). We load it lazily and fall
back to a whitespace tokenizer if unavailable, so the app always boots.
"""
import logging

logger = logging.getLogger(__name__)

_encoding = None


class SimpleEncoding:
    """Whitespace tokenizer fallback (approximate token counts)."""

    def encode(self, text: str):
        return text.split()

    def decode(self, tokens):
        return " ".join(tokens)


def get_encoding():
    global _encoding
    if _encoding is None:
        try:
            import tiktoken
            _encoding = tiktoken.encoding_for_model("gpt-4o")
            logger.info("Loaded tiktoken gpt-4o encoding")
        except Exception as e:  # network blocked, missing cache, etc.
            logger.warning(f"tiktoken unavailable ({e}); using whitespace fallback tokenizer")
            _encoding = SimpleEncoding()
    return _encoding
