import os
os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_IMPL", "none")
import chromadb
from chromadb.config import Settings as ChromaSettings
from app.core.config import get_settings
from app.services.openai_client import openai_client
import logging
from typing import List, Dict, Any, Optional
import uuid

logger = logging.getLogger(__name__)
settings = get_settings()


class VectorStore:
    def __init__(self):
        self.client = chromadb.PersistentClient(
            path=settings.CHROMA_PERSIST_DIR,
            settings=ChromaSettings(anonymized_telemetry=False)
        )
        self.collection = self.client.get_or_create_collection(
            name=settings.CHROMA_COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"}
        )
    
    async def add_chunks(
        self,
        chunks: List[Dict[str, Any]],
        embeddings: List[List[float]],
        document_id: str,
        user_id: str
    ) -> List[str]:
        """Add document chunks to vector store."""
        ids = []
        metadatas = []
        documents = []
        
        for i, (chunk, embedding) in enumerate(zip(chunks, embeddings)):
            chunk_id = chunk.get("chroma_id") or str(uuid.uuid4())
            ids.append(chunk_id)
            metadatas.append({
                "document_id": document_id,
                "user_id": user_id,
                "chunk_index": chunk["chunk_index"],
                "topic_id": chunk.get("topic_id", ""),
                "page_number": chunk.get("page_number", 0),
            })
            documents.append(chunk["content"])
        
        self.collection.add(
            ids=ids,
            embeddings=embeddings,
            metadatas=metadatas,
            documents=documents,
        )
        
        return ids
    
    async def search(
        self,
        query: str,
        user_id: str,
        document_ids: Optional[List[str]] = None,
        topic_id: Optional[str] = None,
        n_results: int = 5
    ) -> List[Dict[str, Any]]:
        """Search for relevant chunks (vector recall + lexical rerank)."""
        query_embedding = await openai_client.get_embedding(query)

        where = {"user_id": user_id}
        if document_ids:
            where["document_id"] = {"$in": document_ids}
        if topic_id:
            where["topic_id"] = topic_id

        # Over-fetch candidates, then rerank lexically so offline hash embeddings
        # still surface the right passage.
        candidate_count = max(n_results, min(20, n_results * 4))
        results = self.collection.query(
            query_embeddings=[query_embedding],
            n_results=candidate_count,
            where=where,
            include=["documents", "metadatas", "distances"]
        )

        chunks = []
        if results["ids"] and results["ids"][0]:
            for i in range(len(results["ids"][0])):
                chunks.append({
                    "id": results["ids"][0][i],
                    "content": results["documents"][0][i],
                    "metadata": results["metadatas"][0][i],
                    "distance": results["distances"][0][i],
                    "similarity": 1 - results["distances"][0][i],
                })

        return self._lexical_rerank(query, chunks, n_results)

    @staticmethod
    def _lexical_rerank(query: str, chunks: List[Dict[str, Any]], top_k: int) -> List[Dict[str, Any]]:
        import re
        q_terms = set(re.findall(r"[a-z0-9]{4,}", query.lower()))
        q_phrase = re.sub(r"[^a-z0-9 ]", " ", query.lower()).strip()

        def score(chunk: Dict[str, Any]) -> float:
            text = chunk.get("content", "").lower()
            terms = set(re.findall(r"[a-z0-9]{4,}", text))
            overlap = len(q_terms & terms)
            if q_phrase and len(q_phrase) > 6 and q_phrase in text:
                overlap += 6
            # Prefer chunks whose metadata topic matches (caller may pass topic_id)
            return overlap + chunk.get("similarity", 0.0) * 0.1

        return sorted(chunks, key=score, reverse=True)[:top_k]
    
    async def delete_document_chunks(self, document_id: str) -> None:
        """Delete all chunks for a document."""
        try:
            self.collection.delete(where={"document_id": document_id})
        except Exception as e:
            logger.warning(f"Failed to delete chunks for document {document_id}: {e}")
    
    async def get_collection_stats(self) -> Dict[str, Any]:
        """Get collection statistics."""
        count = self.collection.count()
        return {"total_chunks": count}


vector_store = VectorStore()