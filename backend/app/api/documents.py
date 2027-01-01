import os
import shutil
import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from sqlalchemy.orm import selectinload
from typing import List

from app.core.config import get_settings
from app.db.session import get_db
from app.db.models import (
    User, SyllabusDocument, Topic, DocumentChunk, Question, PlannedTopic
)
from app.models.schemas import (
    DocumentUploadResponse, DocumentStatusResponse, TopicResponse,
    ProcessingStatus, Difficulty, ErrorResponse
)
from app.services.document_processor import document_processor
from app.services.vector_store import vector_store
from app.services.openai_client import openai_client
from app.api.deps import get_current_user_id

router = APIRouter(prefix="/documents", tags=["documents"])
settings = get_settings()

# Upload directory
UPLOAD_DIR = Path("./uploads")
UPLOAD_DIR.mkdir(exist_ok=True)


def validate_file(file: UploadFile) -> None:
    """Validate uploaded file."""
    ext = Path(file.filename).suffix.lower()
    if ext not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"File type {ext} not allowed. Allowed: {settings.ALLOWED_EXTENSIONS}"
        )
    
    # Check file size (read first chunk)
    file.file.seek(0, 2)  # Seek to end
    size = file.file.tell()
    file.file.seek(0)  # Reset
    
    if size > settings.MAX_FILE_SIZE_MB * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail=f"File too large. Max size: {settings.MAX_FILE_SIZE_MB}MB"
        )


@router.post("/upload", response_model=DocumentUploadResponse)
async def upload_document(
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Upload a syllabus/document for processing."""
    
    validate_file(file)
    
    # Verify user exists
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Save file
    file_id = str(uuid.uuid4())
    ext = Path(file.filename).suffix.lower()
    file_path = UPLOAD_DIR / f"{file_id}{ext}"
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Create document record
    document = SyllabusDocument(
        id=file_id,
        user_id=user_id,
        filename=file.filename,
        content="",  # Will be filled after extraction
        processing_status=ProcessingStatus.PENDING,
    )
    
    db.add(document)
    await db.commit()
    
    # Process asynchronously (in background)
    # For hackathon demo, we'll process synchronously but return quickly
    return DocumentUploadResponse(
        id=document.id,
        filename=document.filename,
        status=ProcessingStatus.PENDING,
        message="Document uploaded. Processing started.",
    )


@router.post("/{document_id}/process", response_model=DocumentStatusResponse)
async def process_document(
    document_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Process uploaded document: extract text, chunk, embed, analyze topics."""
    
    # Get document
    result = await db.execute(
        select(SyllabusDocument).where(
            SyllabusDocument.id == document_id,
            SyllabusDocument.user_id == user_id
        ).options(selectinload(SyllabusDocument.topics))
    )
    document = result.scalar_one_or_none()
    
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    if document.processing_status == ProcessingStatus.COMPLETED:
        return DocumentStatusResponse(
            id=document.id,
            filename=document.filename,
            status=document.processing_status,
            num_pages=document.num_pages,
            num_chunks=document.num_chunks,
            topics_extracted=len(document.topics),
            uploaded_at=document.uploaded_at,
            processed_at=document.processed_at,
        )
    
    # Update status
    document.processing_status = ProcessingStatus.PROCESSING
    await db.commit()
    
    try:
        # Find file
        file_path = None
        for ext in settings.ALLOWED_EXTENSIONS:
            potential = UPLOAD_DIR / f"{document_id}{ext}"
            if potential.exists():
                file_path = potential
                break
        
        if not file_path:
            raise FileNotFoundError("Original file not found")
        
        # Extract text
        content, num_pages = document_processor.extract_text(str(file_path), document.filename)
        document.content = content
        document.num_pages = num_pages
        
        # Compute hash for deduplication
        content_hash = document_processor.compute_hash(content)
        document.content_hash = content_hash
        
        # Check for duplicate
        existing = await db.execute(
            select(SyllabusDocument).where(
                SyllabusDocument.content_hash == content_hash,
                SyllabusDocument.id != document_id,
                SyllabusDocument.user_id == user_id,
            )
        )
        if existing.scalar_one_or_none():
            document.processing_status = ProcessingStatus.FAILED
            document.processing_error = "Duplicate document already processed"
            await db.commit()
            raise HTTPException(status_code=400, detail="This document was already uploaded")
        
        # Chunk text
        chunks_data = document_processor.chunk_text(content)
        document.num_chunks = len(chunks_data)
        
        # Get embeddings for all chunks
        chunk_texts = [c["content"] for c in chunks_data]
        embeddings = await openai_client.get_embeddings(chunk_texts)
        
        # Analyze document for topics
        analysis = await document_processor.analyze_document(content)
        
        # Create topics
        topics = []
        for i, topic_data in enumerate(analysis.get("topics", [])):
            topic = Topic(
                id=str(uuid.uuid4()),
                document_id=document.id,
                name=topic_data["name"],
                description=topic_data.get("description"),
                difficulty=Difficulty(topic_data.get("difficulty", 3)),
                prerequisites=topic_data.get("prerequisites", []),
                estimated_hours=topic_data.get("estimated_hours", 1.0),
                bloom_distribution=topic_data.get("bloom_distribution", {}),
                importance_weight=topic_data.get("importance_weight", 1.0),
                order_index=i,
            )
            topics.append(topic)
            db.add(topic)
        
        # Assign each chunk to the topic with the strongest term overlap
        import re
        def _overlap(text: str, topic) -> int:
            words = set(re.findall(r"[a-z]{4,}", text.lower()))
            topic_words = set(re.findall(r"[a-z]{4,}", (topic.name + " " + (topic.description or "")).lower()))
            return len(words & topic_words)

        chunks = []
        for i, (chunk_data, embedding) in enumerate(zip(chunks_data, embeddings)):
            topic_id = (
                max(topics, key=lambda t: _overlap(chunk_data["content"], t)).id
                if topics else None
            )
            
            chunk = DocumentChunk(
                id=str(uuid.uuid4()),
                document_id=document.id,
                content=chunk_data["content"],
                chunk_index=chunk_data["chunk_index"],
                topic_id=topic_id,
                token_count=chunk_data["token_count"],
            )
            chunks.append(chunk)
            db.add(chunk)
        
        # Store in vector database
        chroma_ids = await vector_store.add_chunks(
            chunks=[{
                "content": c.content,
                "chunk_index": c.chunk_index,
                "topic_id": c.topic_id or "",
                "page_number": c.page_number or 0,
            } for c in chunks],
            embeddings=embeddings,
            document_id=document.id,
            user_id=user_id,
        )
        
        # Update chunks with chroma IDs
        for chunk, chroma_id in zip(chunks, chroma_ids):
            chunk.chroma_id = chroma_id
        
        # Mark complete
        document.processing_status = ProcessingStatus.COMPLETED
        document.processed_at = datetime.utcnow()
        
        await db.commit()
        
        return DocumentStatusResponse(
            id=document.id,
            filename=document.filename,
            status=document.processing_status,
            num_pages=document.num_pages,
            num_chunks=document.num_chunks,
            topics_extracted=len(topics),
            uploaded_at=document.uploaded_at,
            processed_at=document.processed_at,
        )
        
    except HTTPException:
        # Preserve deliberate client errors (e.g. duplicate document 400)
        raise
    except Exception as e:
        document.processing_status = ProcessingStatus.FAILED
        document.processing_error = str(e)
        await db.commit()
        
        logger.error(f"Document processing failed: {e}")
        # Return a failed status instead of a 500 so the client can show
        # the per-document error state (matching the status polling contract).
        return DocumentStatusResponse(
            id=document.id,
            filename=document.filename,
            status=document.processing_status,
            num_pages=document.num_pages or 0,
            num_chunks=document.num_chunks or 0,
            topics_extracted=0,
            error=str(e),
            uploaded_at=document.uploaded_at,
            processed_at=document.processed_at,
        )


@router.get("/{document_id}", response_model=DocumentStatusResponse)
async def get_document_status(
    document_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get document processing status."""
    
    result = await db.execute(
        select(SyllabusDocument).where(
            SyllabusDocument.id == document_id,
            SyllabusDocument.user_id == user_id
        ).options(selectinload(SyllabusDocument.topics))
    )
    document = result.scalar_one_or_none()
    
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    return DocumentStatusResponse(
        id=document.id,
        filename=document.filename,
        status=document.processing_status,
        num_pages=document.num_pages,
        num_chunks=document.num_chunks,
        topics_extracted=len(document.topics),
        error=document.processing_error,
        uploaded_at=document.uploaded_at,
        processed_at=document.processed_at,
    )


@router.get("/{document_id}/topics", response_model=List[TopicResponse])
async def get_document_topics(
    document_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get extracted topics for a document."""
    
    result = await db.execute(
        select(SyllabusDocument).where(
            SyllabusDocument.id == document_id,
            SyllabusDocument.user_id == user_id
        )
    )
    document = result.scalar_one_or_none()
    
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    if document.processing_status != ProcessingStatus.COMPLETED:
        raise HTTPException(status_code=400, detail="Document not yet processed")
    
    topics_result = await db.execute(
        select(Topic).where(Topic.document_id == document_id).order_by(Topic.order_index)
    )
    topics = topics_result.scalars().all()
    
    return [
        TopicResponse(
            id=t.id,
            name=t.name,
            description=t.description,
            difficulty=t.difficulty,
            prerequisites=t.prerequisites,
            estimated_hours=t.estimated_hours,
            bloom_distribution=t.bloom_distribution,
            importance_weight=t.importance_weight,
            order_index=t.order_index,
        )
        for t in topics
    ]


@router.get("", response_model=List[DocumentStatusResponse])
async def list_documents(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """List all documents for the user."""
    
    result = await db.execute(
        select(SyllabusDocument).where(SyllabusDocument.user_id == user_id)
        .order_by(SyllabusDocument.uploaded_at.desc())
        .options(selectinload(SyllabusDocument.topics))
    )
    documents = result.scalars().all()
    
    return [
        DocumentStatusResponse(
            id=d.id,
            filename=d.filename,
            status=d.processing_status,
            num_pages=d.num_pages,
            num_chunks=d.num_chunks,
            topics_extracted=len(d.topics),
            error=d.processing_error,
            uploaded_at=d.uploaded_at,
            processed_at=d.processed_at,
        )
        for d in documents
    ]


@router.delete("/{document_id}")
async def delete_document(
    document_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Delete a document and all associated data."""
    
    result = await db.execute(
        select(SyllabusDocument).where(
            SyllabusDocument.id == document_id,
            SyllabusDocument.user_id == user_id
        )
    )
    document = result.scalar_one_or_none()
    
    if not document:
        raise HTTPException(status_code=404, detail="Document not found")
    
    # Delete from vector store
    await vector_store.delete_document_chunks(document_id)
    
    # Delete file
    for ext in settings.ALLOWED_EXTENSIONS:
        file_path = UPLOAD_DIR / f"{document_id}{ext}"
        if file_path.exists():
            file_path.unlink()
    
    # Delete dependent rows explicitly (SQLite has FK enforcement off by default)
    topic_ids_result = await db.execute(select(Topic.id).where(Topic.document_id == document_id))
    topic_ids = [row[0] for row in topic_ids_result.all()]
    if topic_ids:
        await db.execute(delete(Question).where(Question.topic_id.in_(topic_ids)))
        await db.execute(delete(PlannedTopic).where(PlannedTopic.topic_id.in_(topic_ids)))
    await db.execute(delete(DocumentChunk).where(DocumentChunk.document_id == document_id))
    await db.execute(delete(Topic).where(Topic.document_id == document_id))
    await db.execute(delete(SyllabusDocument).where(SyllabusDocument.id == document_id))
    await db.commit()
    
    return {"message": "Document deleted successfully"}


# Import datetime at top
from datetime import datetime
import logging
logger = logging.getLogger(__name__)