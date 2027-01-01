from datetime import datetime
from enum import Enum
from typing import Optional, List, Dict, Any, Literal
from pydantic import BaseModel, Field, EmailStr, ConfigDict
import uuid


# ==================== Enums ====================

class Modality(str, Enum):
    VISUAL = "visual"
    AUDITORY = "auditory"
    READING = "reading"
    KINESTHETIC = "kinesthetic"


class Difficulty(int, Enum):
    ONE = 1
    TWO = 2
    THREE = 3
    FOUR = 4
    FIVE = 5


class BloomLevel(str, Enum):
    REMEMBER = "remember"
    UNDERSTAND = "understand"
    APPLY = "apply"
    ANALYZE = "analyze"
    EVALUATE = "evaluate"
    CREATE = "create"


class QuestionType(str, Enum):
    MULTIPLE_CHOICE = "multiple_choice"
    SHORT_ANSWER = "short_answer"
    EXPLAIN = "explain"
    APPLY = "apply"


class ProcessingStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class PlanStatus(str, Enum):
    ACTIVE = "active"
    COMPLETED = "completed"
    ARCHIVED = "archived"


class TopicStatus(str, Enum):
    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    SKIPPED = "skipped"


class AdaptationType(str, Enum):
    DIFFICULTY_ADJUST = "difficulty_adjust"
    RESCHEDULE = "reschedule"
    ADD_REVIEW = "add_review"
    MODALITY_SWITCH = "modality_switch"


# ==================== Auth ====================

class DemoLoginRequest(BaseModel):
    pass  # No fields needed for demo login


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user_id: str
    is_demo: bool


# ==================== Learning Style ====================

class LearningStyleQuizResponse(BaseModel):
    
    # VARK questions (1-4 scale: 1=Not at all, 4=Very much)
    q1_visual_diagrams: int = Field(ge=1, le=4, description="I learn best from diagrams, charts, and visual aids")
    q2_auditory_lectures: int = Field(ge=1, le=4, description="I learn best from listening to lectures or discussions")
    q3_reading_textbooks: int = Field(ge=1, le=4, description="I learn best from reading textbooks and written materials")
    q4_kinesthetic_hands_on: int = Field(ge=1, le=4, description="I learn best from hands-on activities and practice")
    
    # Cognitive preferences
    q5_examples: int = Field(ge=1, le=4, description="I understand concepts better with concrete examples")
    q6_analogies: int = Field(ge=1, le=4, description="Analogies and metaphors help me grasp new ideas")
    q7_step_by_step: int = Field(ge=1, le=4, description="I prefer step-by-step instructions over big-picture overviews")
    q8_big_picture: int = Field(ge=1, le=4, description="I need to understand the 'why' before the 'how'")
    q9_working_memory: int = Field(ge=1, le=4, description="I can hold multiple concepts in mind simultaneously")
    q10_attention_span: int = Field(ge=1, le=4, description="I can focus on studying for 30+ minutes without a break")
    q11_practice_problems: int = Field(ge=1, le=4, description="Doing practice problems is how I learn best")
    q12_teaching_others: int = Field(ge=1, le=4, description="Explaining concepts to others helps me learn")


class LearningStyleProfileResponse(BaseModel):
    
    id: str
    user_id: str
    visual: float
    auditory: float
    reading_writing: float
    kinesthetic: float
    prefers_examples: bool
    prefers_analogies: bool
    prefers_step_by_step: bool
    prefers_big_picture_first: bool
    working_memory_capacity: Literal["low", "medium", "high"]
    attention_span_minutes: int
    primary_modality: Modality
    explanation_style: str
    created_at: datetime


# ==================== Documents ====================

class DocumentUploadResponse(BaseModel):
    id: str
    filename: str
    status: ProcessingStatus
    message: str


class DocumentStatusResponse(BaseModel):
    id: str
    filename: str
    status: ProcessingStatus
    num_pages: int
    num_chunks: int
    topics_extracted: int
    error: Optional[str] = None
    uploaded_at: datetime
    processed_at: Optional[datetime] = None


class TopicResponse(BaseModel):
    
    id: str
    name: str
    description: Optional[str]
    difficulty: Difficulty
    prerequisites: List[str]
    estimated_hours: float
    bloom_distribution: Dict[str, float]
    importance_weight: float
    order_index: int


# ==================== Study Plan ====================

class StudyPlanGenerateRequest(BaseModel):
    document_ids: List[str]
    target_date: Optional[datetime] = None
    hours_per_week: float = Field(default=10.0, gt=0, le=40)
    plan_name: str = "My Study Plan"


class ResourceResponse(BaseModel):
    type: Literal["reading", "video", "interactive", "summary", "diagram", "flashcards"]
    title: str
    content: str
    modality: Modality
    duration_minutes: int
    url: Optional[str] = None


class PlannedTopicResponse(BaseModel):
    
    id: str
    topic_id: str
    topic_name: str
    order: int
    scheduled_date: Optional[datetime]
    estimated_minutes: int
    mastery_target: float
    current_mastery: float
    status: TopicStatus
    resources: List[ResourceResponse]
    practice_question_ids: List[str]


class StudyPlanResponse(BaseModel):
    id: str
    name: str
    target_date: Optional[datetime]
    hours_per_week: float
    status: PlanStatus
    generated_at: datetime
    planned_topics: List[PlannedTopicResponse]
    total_estimated_hours: float


class PlanAdaptationResponse(BaseModel):
    id: str
    adaptation_type: AdaptationType
    reason: Optional[str]
    changes: Dict[str, Any]
    created_at: datetime


class PlannedTopicUpdate(BaseModel):
    status: Optional[TopicStatus] = None
    current_mastery: Optional[float] = Field(default=None, ge=0, le=1)
    scheduled_date: Optional[datetime] = None


class PlanAdaptationCreate(BaseModel):
    adaptation_type: AdaptationType
    reason: Optional[str] = None
    changes: Dict[str, Any] = {}


# ==================== Questions ====================

class QuestionGenerateRequest(BaseModel):
    topic_id: str
    num_questions: int = Field(default=5, ge=1, le=20)
    difficulty: Optional[Difficulty] = None
    bloom_level: Optional[BloomLevel] = None
    question_types: List[QuestionType] = [QuestionType.MULTIPLE_CHOICE]


class QuestionResponse(BaseModel):
    
    id: str
    topic_id: str
    topic_name: str
    type: QuestionType
    difficulty: Difficulty
    bloom_level: BloomLevel
    stem: str
    options: List[str]
    correct_answer: str
    explanation: str
    time_estimate_seconds: int
    metadata: Dict[str, Any]


class QuestionAttemptRequest(BaseModel):
    question_id: str
    user_answer: str
    time_taken_seconds: int = Field(ge=0)
    confidence_rating: Optional[int] = Field(default=None, ge=1, le=5)


class QuestionAttemptResponse(BaseModel):
    is_correct: bool
    correct_answer: str
    personalized_explanation: str
    mastery_change: float
    next_question: Optional[QuestionResponse] = None
    adaptation_suggestion: Optional[str] = None


# ==================== Study Session ====================

class StudySessionStartRequest(BaseModel):
    study_plan_id: str
    topic_id: Optional[str] = None  # If None, use next pending topic


class StudySessionResponse(BaseModel):
    planned_topic: PlannedTopicResponse
    current_resource: ResourceResponse
    current_question: Optional[QuestionResponse]
    session_progress: Dict[str, Any]  # {topic_progress, overall_progress, time_spent}


# ==================== Exam Simulator ====================

class ExamGenerateRequest(BaseModel):
    study_plan_id: str
    duration_minutes: int = Field(default=30, ge=10, le=180)
    topic_ids: Optional[List[str]] = None  # If None, use all topics in plan
    difficulty_mix: Dict[str, float] = {  # Default distribution, keys "1".."5"
        "1": 0.1,
        "2": 0.2,
        "3": 0.4,
        "4": 0.2,
        "5": 0.1,
    }


class ExamQuestionResponse(BaseModel):
    
    id: str
    question_id: str
    order: int
    stem: str
    options: List[str]
    type: QuestionType
    topic_name: str
    difficulty: int = 3
    bloom_level: str = "apply"
    time_estimate_seconds: int


class ExamResponse(BaseModel):
    id: str
    questions: List[ExamQuestionResponse]
    total_duration_minutes: int
    started_at: datetime
    expires_at: datetime


class ExamSubmitRequest(BaseModel):
    exam_id: str
    answers: Dict[str, str]  # question_id -> user_answer
    time_taken_seconds: Dict[str, int]


class ExamResultResponse(BaseModel):
    score: float  # 0-1
    total_questions: int
    correct: int
    incorrect: int
    time_taken_seconds: int
    topic_breakdown: Dict[str, Dict[str, Any]]  # topic -> {score, mastery_change}
    personalized_review: List[Dict[str, Any]]  # Wrong answers with personalized explanations
    weak_topics: List[str]
    retake_questions: List[ExamQuestionResponse]


# ==================== Concept Explainer ====================

class ExplainRequest(BaseModel):
    concept: str
    context: Optional[str] = None  # Additional context from syllabus
    target_modality: Optional[Modality] = None  # Override user's primary modality


class ExplainResponse(BaseModel):
    concept: str
    standard_explanation: str
    personalized_explanation: str
    modality_used: Modality
    key_points: List[str]
    analogy: Optional[str] = None
    visual_description: Optional[str] = None  # For visual learners


# ==================== Progress / Dashboard ====================

class ProgressResponse(BaseModel):
    user_id: str
    overall_mastery: float
    topics_studied: int
    total_questions_attempted: int
    correct_rate: float
    total_study_hours: float
    current_streak_days: int
    topic_mastery: Dict[str, float]  # topic_id -> mastery
    recent_activity: List[Dict[str, Any]]
    upcoming_sessions: List[Dict[str, Any]]


# ==================== Error Responses ====================

class ErrorResponse(BaseModel):
    detail: str
    code: Optional[str] = None
    field: Optional[str] = None