import hashlib
import logging
from typing import List, Dict, Any, Tuple
from pypdf import PdfReader
from docx import Document as DocxDocument
from app.core.tokenizer import get_encoding
from app.services.openai_client import openai_client
from app.models.schemas import TopicResponse, Difficulty, ProcessingStatus

logger = logging.getLogger(__name__)


DOCUMENT_ANALYSIS_PROMPT = """You are an expert curriculum designer and educational content analyst.
Given a document's text content (syllabus, textbook chapter, course outline, etc.), extract a structured topic hierarchy.

Your task:
1. Identify main topics and subtopics
2. Determine prerequisites between topics
3. Rate difficulty (1-5) for each topic
4. Estimate study hours per topic
5. Identify Bloom's taxonomy distribution for each topic
6. Assign importance weight (0.5-2.0) based on centrality to curriculum

Return JSON with this structure:
{
  "topics": [
    {
      "name": "Topic Name",
      "description": "Brief description of what this topic covers",
      "difficulty": 1-5,
      "prerequisites": ["topic_name_1", "topic_name_2"],  // names of prerequisite topics
      "estimated_hours": float,
      "bloom_distribution": {"remember": 0.2, "understand": 0.3, "apply": 0.3, "analyze": 0.1, "evaluate": 0.1, "create": 0.0},
      "importance_weight": 1.0,
      "subtopics": [...]  // optional nested structure
    }
  ],
  "total_estimated_hours": float,
  "key_concepts": ["concept1", "concept2", ...],
  "learning_objectives": ["objective1", "objective2", ...]
}

Guidelines:
- Aim for 5-20 topics depending on document length
- Prerequisites should form a valid DAG (no cycles)
- Difficulty: 1=introductory, 3=intermediate, 5=advanced
- Hours: realistic for a motivated student (0.5-4 hours per topic)
- Importance weight: 1.0 = normal, >1.0 = core/foundational, <1.0 = supplementary
- If document is not educational (e.g., random PDF), return empty topics with note
"""


class DocumentProcessor:
    def __init__(self, chunk_size: int = 1000, chunk_overlap: int = 200):
        self.chunk_size = chunk_size
        self.chunk_overlap = chunk_overlap

    @property
    def encoding(self):
        return get_encoding()
    
    def extract_text(self, file_path: str, filename: str) -> Tuple[str, int]:
        """Extract text from PDF, DOCX, or text file."""
        ext = filename.lower().split('.')[-1]
        
        if ext == 'pdf':
            return self._extract_pdf(file_path)
        elif ext == 'docx':
            return self._extract_docx(file_path)
        elif ext in ('txt', 'md'):
            return self._extract_text(file_path)
        else:
            raise ValueError(f"Unsupported file type: {ext}")
    
    def _extract_pdf(self, file_path: str) -> Tuple[str, int]:
        reader = PdfReader(file_path)
        text_parts = []
        for page in reader.pages:
            text = page.extract_text()
            if text:
                text_parts.append(text)
        return "\n\n".join(text_parts), len(reader.pages)
    
    def _extract_docx(self, file_path: str) -> Tuple[str, int]:
        doc = DocxDocument(file_path)
        text_parts = [para.text for para in doc.paragraphs if para.text.strip()]
        return "\n\n".join(text_parts), 0  # No page count for DOCX
    
    def _extract_text(self, file_path: str) -> Tuple[str, int]:
        with open(file_path, 'r', encoding='utf-8') as f:
            return f.read(), 0
    
    def chunk_text(self, text: str) -> List[Dict[str, Any]]:
        """Split text into overlapping chunks with token counts."""
        import re
        cleaned = re.sub(r"(?m)^#{1,6}\s*", "", text)
        tokens = self.encoding.encode(cleaned)
        chunks = []
        
        for i in range(0, len(tokens), self.chunk_size - self.chunk_overlap):
            chunk_tokens = tokens[i:i + self.chunk_size]
            chunk_text = self.encoding.decode(chunk_tokens)
            chunks.append({
                "content": chunk_text,
                "token_count": len(chunk_tokens),
                "chunk_index": len(chunks),
            })
        
        return chunks
    
    def compute_hash(self, content: str) -> str:
        """Compute SHA256 hash of content for deduplication."""
        return hashlib.sha256(content.encode()).hexdigest()
    
    async def analyze_document(self, content: str) -> Dict[str, Any]:
        """Analyze document and extract topics using AI."""
        # Truncate if too long for context window
        max_tokens = 100000  # Leave room for response
        tokens = self.encoding.encode(content)
        if len(tokens) > max_tokens:
            content = self.encoding.decode(tokens[:max_tokens])
            logger.warning(f"Document truncated to {max_tokens} tokens for analysis")
        
        messages = [
            {"role": "system", "content": DOCUMENT_ANALYSIS_PROMPT},
            {"role": "user", "content": content[:50000]}  # Further safety limit
        ]
        
        try:
            result = await openai_client.chat_completion_json(messages, temperature=0.2)
            if not result.get("topics"):
                result = self._heuristic_topics(content)
            return result
        except Exception as e:
            logger.warning(f"Document analysis failed ({e}); using heuristic topic extraction")
            return self._heuristic_topics(content)

    def _heuristic_topics(self, content: str) -> Dict[str, Any]:
        """Offline fallback: derive topics from headings / paragraphs."""
        import re

        lines = [ln.strip() for ln in content.splitlines() if ln.strip()]
        # Prefer explicit markdown section headers (H2-H4); treat a lone H1 as the doc title
        md_sections = [ln for ln in lines if re.match(r"^#{2,4}\s+", ln)]
        md_h1 = [ln for ln in lines if re.match(r"^#\s+", ln)]
        if len(md_sections) >= 2:
            heading_lines = md_sections
        elif md_sections or md_h1:
            heading_lines = md_h1 + md_sections
        else:
            heading_lines = [
                ln for ln in lines
                if (
                    re.match(r"^(\d+[\.\)]\s+|[IVX]+\.\s+)", ln)
                    or (ln.isupper() and 3 <= len(ln) <= 80)
                    or (len(ln) <= 60 and not ln.endswith(".") and len(ln.split()) <= 8 and ln[0].isupper())
                )
            ]

        heading_set = set(heading_lines)
        entries: List[tuple] = []  # (cleaned_name, line_index)
        for idx, ln in enumerate(lines):
            if ln in heading_set:
                cleaned = re.sub(r"^(#{1,4}\s+|\d+[\.\)]\s+|[IVX]+\.\s+)", "", ln).strip(" :-")
                if len(cleaned) >= 3 and cleaned not in {n for n, _ in entries}:
                    entries.append((cleaned, idx))
                if len(entries) >= 10:
                    break

        if not entries:
            # Fall back to meaningful sentences as topic seeds
            sentences = re.split(r"(?<=[.!?])\s+", content)
            entries = [(s.strip()[:80], -1) for s in sentences if len(s.strip()) > 25][:6]

        if not entries:
            entries = [("Introduction", -1)]

        headings = [name for name, _ in entries]
        topics = []
        for i, (name, idx) in enumerate(entries):
            # Take the body lines immediately following this heading, skipping other headings
            desc = ""
            if idx >= 0:
                body = [l for l in lines[idx + 1:idx + 5] if not re.match(r"^#{1,6}\s+", l)]
                desc = " ".join(body)[:400]
            topics.append({
                "name": name[:120],
                "description": desc or f"Key concepts of {name}.",
                "difficulty": 2 if i < 2 else 3,
                "prerequisites": [headings[i - 1]] if i > 0 else [],
                "estimated_hours": 1.0,
                "bloom_distribution": {"remember": 0.2, "understand": 0.3, "apply": 0.3, "analyze": 0.1, "evaluate": 0.1, "create": 0.0},
                "importance_weight": 1.0,
            })

        return {
            "topics": topics,
            "total_estimated_hours": float(len(topics)),
            "key_concepts": headings[:10],
            "learning_objectives": [f"Understand {h}" for h in headings[:5]],
            "heuristic": True,
        }
    
    def build_topic_hierarchy(self, topics_data: List[Dict]) -> List[Dict]:
        """Convert flat topic list to hierarchy with resolved prerequisite IDs."""
        # This will be called after topics are created in DB with IDs
        # For now, return as-is with placeholder prerequisite names
        return topics_data


# Singleton
document_processor = DocumentProcessor()