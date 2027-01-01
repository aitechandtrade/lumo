from datetime import datetime
from enum import Enum as PyEnum
from sqlalchemy import (
    Column, String, Integer, Float, Boolean, DateTime, Text, ForeignKey, Enum, JSON, Index
)
from sqlalchemy.orm import relationship
from app.db.session import Base
import uuid


class ModalityEnum(str, PyEnum):
    VISUAL = "visual"
    AUDITORY = "auditory"
    READING = "reading"
    KINESTHETIC = "kinesthetic"


class DifficultyEnum(int, PyEnum):
    ONE = 1
    TWO = 2
    THREE = 3
    FOUR = 4
    FIVE = 5


class BloomLevelEnum(str, PyEnum):
    REMEMBER = "remember"
    UNDERSTAND = "understand"
    APPLY = "apply"
    ANALYZE = "analyze"
    EVALUATE = "evaluate"
    CREATE = "create"


class QuestionTypeEnum(str, PyEnum):
    MULTIPLE_CHOICE = "multiple_choice"
    SHORT_ANSWER = "short_answer"
    EXPLAIN = "explain"
    APPLY = "apply"


class User(Base):
    __tablename__ = "users"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String(255), unique=True, nullable=True, index=True)
    is_demo = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    learning_profile = relationship("LearningStyleProfile", back_populates="user", uselist=False)
    documents = relationship("SyllabusDocument", back_populates="user")
    study_plans = relationship("StudyPlan", back_populates="user")
    progress = relationship("UserProgress", back_populates="user")


class LearningStyleProfile(Base):
    __tablename__ = "learning_style_profiles"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), unique=True, nullable=False)
    
    # VARK scores (0-1)
    visual = Column(Float, default=0.0)
    auditory = Column(Float, default=0.0)
    reading_writing = Column(Float, default=0.0)
    kinesthetic = Column(Float, default=0.0)
    
    # Cognitive preferences
    prefers_examples = Column(Boolean, default=True)
    prefers_analogies = Column(Boolean, default=True)
    prefers_step_by_step = Column(Boolean, default=True)
    prefers_big_picture_first = Column(Boolean, default=True)
    working_memory_capacity = Column(Enum("low", "medium", "high", name="memory_capacity"), default="medium")
    attention_span_minutes = Column(Integer, default=25)
    
    # Derived
    primary_modality = Column(Enum(ModalityEnum), nullable=True)
    explanation_style = Column(String(50), nullable=True)  # concrete, analogy, structured, conceptual
    
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    user = relationship("User", back_populates="learning_profile")


class SyllabusDocument(Base):
    __tablename__ = "syllabus_documents"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    filename = Column(String(255), nullable=False)
    content = Column(Text, nullable=False)
    content_hash = Column(String(64), nullable=True)  # For deduplication
    num_pages = Column(Integer, default=0)
    num_chunks = Column(Integer, default=0)
    processing_status = Column(String(50), default="pending")  # pending, processing, completed, failed
    processing_error = Column(Text, nullable=True)
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    processed_at = Column(DateTime, nullable=True)
    
    user = relationship("User", back_populates="documents")
    topics = relationship("Topic", back_populates="document")
    chunks = relationship("DocumentChunk", back_populates="document")


class DocumentChunk(Base):
    __tablename__ = "document_chunks"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("syllabus_documents.id"), nullable=False, index=True)
    content = Column(Text, nullable=False)
    chunk_index = Column(Integer, nullable=False)
    page_number = Column(Integer, nullable=True)
    topic_id = Column(String(36), ForeignKey("topics.id"), nullable=True, index=True)
    chroma_id = Column(String(100), nullable=True)  # Reference to ChromaDB
    token_count = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    document = relationship("SyllabusDocument", back_populates="chunks")
    topic = relationship("Topic", back_populates="chunks")


class Topic(Base):
    __tablename__ = "topics"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    document_id = Column(String(36), ForeignKey("syllabus_documents.id"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    difficulty = Column(Enum(DifficultyEnum), default=DifficultyEnum.THREE)
    prerequisites = Column(JSON, default=list)  # List of topic IDs
    estimated_hours = Column(Float, default=1.0)
    bloom_distribution = Column(JSON, default=dict)  # {remember: 0.2, understand: 0.3, ...}
    importance_weight = Column(Float, default=1.0)  # For exam weighting
    order_index = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    document = relationship("SyllabusDocument", back_populates="topics")
    chunks = relationship("DocumentChunk", back_populates="topic")
    planned_topics = relationship("PlannedTopic", back_populates="topic")
    questions = relationship("Question", back_populates="topic")


class StudyPlan(Base):
    __tablename__ = "study_plans"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    name = Column(String(255), default="My Study Plan")
    target_date = Column(DateTime, nullable=True)  # Exam date
    hours_per_week = Column(Float, default=10.0)
    status = Column(String(50), default="active")  # active, completed, archived
    generated_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    user = relationship("User", back_populates="study_plans")
    planned_topics = relationship("PlannedTopic", back_populates="study_plan")
    adaptations = relationship("PlanAdaptation", back_populates="study_plan")


class PlannedTopic(Base):
    __tablename__ = "planned_topics"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    study_plan_id = Column(String(36), ForeignKey("study_plans.id"), nullable=False, index=True)
    topic_id = Column(String(36), ForeignKey("topics.id"), nullable=False, index=True)
    order = Column(Integer, nullable=False)
    scheduled_date = Column(DateTime, nullable=True)
    estimated_minutes = Column(Integer, default=60)
    mastery_target = Column(Float, default=0.8)
    current_mastery = Column(Float, default=0.0)
    status = Column(String(50), default="pending")  # pending, in_progress, completed, skipped
    resources = Column(JSON, default=list)  # List of resource dicts
    practice_question_ids = Column(JSON, default=list)  # List of question IDs
    completed_at = Column(DateTime, nullable=True)
    
    study_plan = relationship("StudyPlan", back_populates="planned_topics")
    topic = relationship("Topic", back_populates="planned_topics")


class PlanAdaptation(Base):
    __tablename__ = "plan_adaptations"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    study_plan_id = Column(String(36), ForeignKey("study_plans.id"), nullable=False, index=True)
    adaptation_type = Column(String(50), nullable=False)  # difficulty_adjust, reschedule, add_review, modality_switch
    reason = Column(Text, nullable=True)
    changes = Column(JSON, default=dict)  # What changed
    created_at = Column(DateTime, default=datetime.utcnow)
    
    study_plan = relationship("StudyPlan", back_populates="adaptations")


class Question(Base):
    __tablename__ = "questions"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    topic_id = Column(String(36), ForeignKey("topics.id"), nullable=False, index=True)
    type = Column(Enum(QuestionTypeEnum), default=QuestionTypeEnum.MULTIPLE_CHOICE)
    difficulty = Column(Enum(DifficultyEnum), default=DifficultyEnum.THREE)
    bloom_level = Column(Enum(BloomLevelEnum), default=BloomLevelEnum.UNDERSTAND)
    stem = Column(Text, nullable=False)
    options = Column(JSON, default=list)  # For multiple choice
    correct_answer = Column(Text, nullable=False)
    explanation = Column(Text, nullable=False)  # Personalized explanation
    learning_style_adaptation = Column(JSON, default=dict)  # The profile used for generation
    time_estimate_seconds = Column(Integer, default=60)
    extra_metadata = Column("metadata", JSON, default=dict)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    topic = relationship("Topic", back_populates="questions")
    attempts = relationship("QuestionAttempt", back_populates="question")


class QuestionAttempt(Base):
    __tablename__ = "question_attempts"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    question_id = Column(String(36), ForeignKey("questions.id"), nullable=False, index=True)
    study_plan_id = Column(String(36), ForeignKey("study_plans.id"), nullable=True, index=True)
    user_answer = Column(Text, nullable=True)
    is_correct = Column(Boolean, nullable=False)
    time_taken_seconds = Column(Integer, default=0)
    confidence_rating = Column(Integer, nullable=True)  # 1-5 self-reported confidence
    created_at = Column(DateTime, default=datetime.utcnow)
    
    question = relationship("Question", back_populates="attempts")


class UserProgress(Base):
    __tablename__ = "user_progress"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    topic_id = Column(String(36), ForeignKey("topics.id"), nullable=False, index=True)
    mastery_level = Column(Float, default=0.0)  # 0-1
    total_questions_attempted = Column(Integer, default=0)
    correct_answers = Column(Integer, default=0)
    total_time_seconds = Column(Integer, default=0)
    last_studied_at = Column(DateTime, nullable=True)
    streak_days = Column(Integer, default=0)
    last_streak_date = Column(DateTime, nullable=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    user = relationship("User", back_populates="progress")
    topic = relationship("Topic")


# Indexes for performance
Index("ix_question_attempts_user_created", QuestionAttempt.user_id, QuestionAttempt.created_at)
Index("ix_user_progress_user_topic", UserProgress.user_id, UserProgress.topic_id, unique=True)