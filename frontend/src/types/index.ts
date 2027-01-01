// API Response Types
export interface ApiError {
  detail: string;
  code?: string;
  field?: string;
}

// Auth Types
export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  user_id: string;
  is_demo: boolean;
}

// Learning Style Types
export type Modality = 'visual' | 'auditory' | 'reading' | 'kinesthetic';

export interface LearningStyleQuizResponse {
  q1_visual_diagrams: number;
  q2_auditory_lectures: number;
  q3_reading_textbooks: number;
  q4_kinesthetic_hands_on: number;
  q5_examples: number;
  q6_analogies: number;
  q7_step_by_step: number;
  q8_big_picture: number;
  q9_working_memory: number;
  q10_attention_span: number;
  q11_practice_problems: number;
  q12_teaching_others: number;
}

export interface LearningStyleProfileResponse {
  id: string;
  user_id: string;
  visual: number;
  auditory: number;
  reading_writing: number;
  kinesthetic: number;
  prefers_examples: boolean;
  prefers_analogies: boolean;
  prefers_step_by_step: boolean;
  prefers_big_picture_first: boolean;
  working_memory_capacity: 'low' | 'medium' | 'high';
  attention_span_minutes: number;
  primary_modality: Modality;
  explanation_style: string;
  created_at: string;
}

// Document Types
export type ProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface DocumentUploadResponse {
  id: string;
  filename: string;
  status: ProcessingStatus;
  message: string;
}

export interface DocumentStatusResponse {
  id: string;
  filename: string;
  status: ProcessingStatus;
  num_pages: number;
  num_chunks: number;
  topics_extracted: number;
  error?: string;
  uploaded_at: string;
  processed_at?: string;
}

export interface TopicResponse {
  id: string;
  name: string;
  description?: string;
  difficulty: number;
  prerequisites: string[];
  estimated_hours: number;
  bloom_distribution: Record<string, number>;
  importance_weight: number;
  order_index: number;
}

// Study Plan Types
export type PlanStatus = 'active' | 'completed' | 'archived';
export type TopicStatus = 'pending' | 'in_progress' | 'completed' | 'skipped';

export interface StudyPlanGenerateRequest {
  document_ids: string[];
  target_date?: string;
  hours_per_week: number;
  plan_name: string;
}

export interface ResourceResponse {
  type: 'reading' | 'video' | 'interactive' | 'summary' | 'diagram' | 'flashcards';
  title: string;
  content: string;
  modality: Modality;
  duration_minutes: number;
  url?: string;
}

export interface PlannedTopicResponse {
  id: string;
  topic_id: string;
  topic_name: string;
  order: number;
  scheduled_date?: string;
  estimated_minutes: number;
  mastery_target: number;
  current_mastery: number;
  status: TopicStatus;
  resources: ResourceResponse[];
  practice_question_ids: string[];
}

export interface StudyPlanResponse {
  id: string;
  name: string;
  target_date?: string;
  hours_per_week: number;
  status: PlanStatus;
  generated_at: string;
  planned_topics: PlannedTopicResponse[];
  total_estimated_hours: number;
}

export interface PlanAdaptationResponse {
  id: string;
  adaptation_type: string;
  reason?: string;
  changes: Record<string, any>;
  created_at: string;
}

// Question Types
export type Difficulty = 1 | 2 | 3 | 4 | 5;
export type BloomLevel = 'remember' | 'understand' | 'apply' | 'analyze' | 'evaluate' | 'create';
export type QuestionType = 'multiple_choice' | 'short_answer' | 'explain' | 'apply';

export interface QuestionGenerateRequest {
  topic_id: string;
  num_questions: number;
  difficulty?: Difficulty;
  bloom_level?: BloomLevel;
  question_types: QuestionType[];
}

export interface QuestionResponse {
  id: string;
  topic_id: string;
  topic_name: string;
  type: QuestionType;
  difficulty: Difficulty;
  bloom_level: BloomLevel;
  stem: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  time_estimate_seconds: number;
  metadata: Record<string, any>;
}

export interface QuestionAttemptRequest {
  question_id: string;
  user_answer: string;
  time_taken_seconds: number;
  confidence_rating?: number;
}

export interface QuestionAttemptResponse {
  is_correct: boolean;
  correct_answer: string;
  personalized_explanation: string;
  mastery_change: number;
  next_question?: QuestionResponse;
  adaptation_suggestion?: string;
}

// Exam Types
export interface ExamGenerateRequest {
  study_plan_id: string;
  duration_minutes: number;
  topic_ids?: string[];
  difficulty_mix: Record<Difficulty, number>;
}

export interface ExamQuestionResponse {
  id: string;
  question_id: string;
  order: number;
  stem: string;
  options: string[];
  type: QuestionType;
  topic_name: string;
  difficulty: number;
  bloom_level: string;
  time_estimate_seconds: number;
}

export interface ExamResponse {
  id: string;
  questions: ExamQuestionResponse[];
  total_duration_minutes: number;
  started_at: string;
  expires_at: string;
}

export interface ExamSubmitRequest {
  exam_id: string;
  answers: Record<string, string>;
  time_taken_seconds: Record<string, number>;
}

export interface ExamResultResponse {
  score: number;
  total_questions: number;
  correct: number;
  incorrect: number;
  time_taken_seconds: number;
  topic_breakdown: Record<string, {
    score: number;
    questions: number;
    correct: number;
    mastery_change: number;
  }>;
  personalized_review: Array<{
    question_id: string;
    question: string;
    your_answer: string;
    correct_answer: string;
    explanation: string;
    topic: string;
  }>;
  weak_topics: string[];
  retake_questions: ExamQuestionResponse[];
}

// Explanation Types
export interface ExplainRequest {
  concept: string;
  context?: string;
  target_modality?: Modality;
}

export interface ExplainResponse {
  concept: string;
  standard_explanation: string;
  personalized_explanation: string;
  modality_used: Modality;
  key_points: string[];
  analogy?: string;
  visual_description?: string;
}

// Progress Types
export interface ProgressResponse {
  user_id: string;
  overall_mastery: number;
  topics_studied: number;
  total_questions_attempted: number;
  correct_rate: number;
  total_study_hours: number;
  current_streak_days: number;
  topic_mastery: Record<string, number>;
  recent_activity: Array<{
    type: string;
    question_id: string;
    topic_name: string;
    is_correct: boolean;
    time_taken_seconds: number;
    confidence_rating?: number;
    created_at: string;
  }>;
  upcoming_sessions: Array<{
    planned_topic_id: string;
    topic_id: string;
    topic_name: string;
    scheduled_date?: string;
    estimated_minutes: number;
    status: TopicStatus;
  }>;
}

// UI State Types
export interface User {
  id: string;
  is_demo: boolean;
  learning_profile?: LearningStyleProfileResponse;
}

export interface AppState {
  user: User | null;
  isLoading: boolean;
  currentPlan: StudyPlanResponse | null;
}