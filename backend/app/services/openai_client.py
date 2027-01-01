from openai import AsyncOpenAI
from app.core.config import get_settings
import json
import logging
from typing import Any, Dict, List, Optional
from app.core.tokenizer import get_encoding

logger = logging.getLogger(__name__)
settings = get_settings()


class OpenAIClient:
    def __init__(self):
        self.enabled = bool(settings.OPENAI_API_KEY)
        self.client = AsyncOpenAI(
            api_key=settings.OPENAI_API_KEY or "not-configured",
            timeout=8.0,
            max_retries=0,
        )
        self.model = settings.OPENAI_MODEL
        self.embedding_model = settings.OPENAI_EMBEDDING_MODEL

    @property
    def encoding(self):
        return get_encoding()
    
    async def chat_completion(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.7,
        max_tokens: int = 4096,
        response_format: Optional[Dict[str, str]] = None,
    ) -> str:
        """Get chat completion from OpenAI, or fail fast when offline."""
        if not self.enabled:
            raise RuntimeError("OpenAI API key not configured; using offline study-twin engine")
        try:
            kwargs = {
                "model": self.model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
            }
            if response_format:
                kwargs["response_format"] = response_format
            
            response = await self.client.chat.completions.create(**kwargs)
            return response.choices[0].message.content
        except Exception as e:
            logger.error(f"OpenAI chat completion error: {e}")
            raise
    
    async def chat_completion_json(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.3,
        max_tokens: int = 4096,
    ) -> Dict[str, Any]:
        """Get JSON response from OpenAI."""
        response = await self.chat_completion(
            messages=messages,
            temperature=temperature,
            max_tokens=max_tokens,
            response_format={"type": "json_object"},
        )
        try:
            return json.loads(response)
        except json.JSONDecodeError as e:
            logger.error(f"Failed to parse JSON response: {response}")
            raise
    
    async def get_embeddings(self, texts: List[str]) -> List[List[float]]:
        """Get embeddings for a list of texts.

        Falls back to a deterministic local hashing embedding when OpenAI is
        unavailable, so the RAG pipeline still works offline for demos.
        """
        if not self.enabled:
            return [self._fallback_embedding(t) for t in texts]
        try:
            response = await self.client.embeddings.create(
                model=self.embedding_model,
                input=texts,
            )
            return [data.embedding for data in response.data]
        except Exception as e:
            logger.warning(f"OpenAI embeddings failed ({e}); using local fallback embeddings")
            return [self._fallback_embedding(t) for t in texts]

    @staticmethod
    def _fallback_embedding(text: str, dims: int = 384) -> List[float]:
        """Deterministic bag-of-words hashing embedding (normalized)."""
        import hashlib
        import math
        import re

        vec = [0.0] * dims
        words = re.findall(r"[a-z0-9']+", text.lower())
        for word in words:
            h = int(hashlib.md5(word.encode()).hexdigest(), 16)
            idx = h % dims
            sign = 1.0 if (h >> 8) % 2 == 0 else -1.0
            vec[idx] += sign
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]
    
    async def get_embedding(self, text: str) -> List[float]:
        """Get embedding for a single text."""
        embeddings = await self.get_embeddings([text])
        return embeddings[0]
    
    def count_tokens(self, text: str) -> int:
        """Count tokens in text."""
        return len(self.encoding.encode(text))
    
    def count_messages_tokens(self, messages: List[Dict[str, str]]) -> int:
        """Count tokens in messages."""
        total = 0
        for msg in messages:
            total += self.count_tokens(msg.get("content", ""))
            total += 4  # Role overhead
        return total + 2  # Completion overhead


# Singleton instance
openai_client = OpenAIClient()