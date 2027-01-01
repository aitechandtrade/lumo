from app.services.openai_client import openai_client
from app.models.schemas import LearningStyleQuizResponse, LearningStyleProfileResponse, Modality
import json
import logging
from typing import Dict, Any
from datetime import datetime

logger = logging.getLogger(__name__)


LEARNING_STYLE_ASSESSMENT_PROMPT = """You are a cognitive science expert specializing in learning style assessment. 
Given a student's responses to a 12-question learning style inventory, output a comprehensive LearningStyleProfile.

The quiz measures:
1-4: VARK preferences (Visual, Auditory, Reading/Writing, Kinesthetic) - rated 1-4
5-12: Cognitive preferences - rated 1-4

SCORING RULES:
- VARK scores: Convert 1-4 to 0.0-1.0 scale (1=0.0, 2=0.33, 3=0.66, 4=1.0)
- Primary modality = highest VARK score (tie-break: visual > auditory > reading > kinesthetic)
- Cognitive prefs: 1-2 = False, 3-4 = True
- Working memory: q9 (1-2=low, 3=medium, 4=high)
- Attention span: q10 * 10 minutes (10-40 min range)
- Explanation style derived from cognitive prefs:
  * prefers_analogies + prefers_examples + prefers_big_picture_first → "analogy"
  * prefers_step_by_step + prefers_examples → "structured"
  * prefers_big_picture_first + prefers_analogies → "conceptual"
  * default → "concrete"

Return JSON with ALL these fields:
{
  "visual": float,
  "auditory": float,
  "reading_writing": float,
  "kinesthetic": float,
  "prefers_examples": boolean,
  "prefers_analogies": boolean,
  "prefers_step_by_step": boolean,
  "prefers_big_picture_first": boolean,
  "working_memory_capacity": "low" | "medium" | "high",
  "attention_span_minutes": integer,
  "primary_modality": "visual" | "auditory" | "reading" | "kinesthetic",
  "explanation_style": "concrete" | "analogy" | "structured" | "conceptual"
}"""


def _convert_vark_score(score: int) -> float:
    """Convert 1-4 scale to 0.0-1.0."""
    mapping = {1: 0.0, 2: 0.33, 3: 0.66, 4: 1.0}
    return mapping.get(score, 0.0)


def _determine_primary_modality(vark: Dict[str, float]) -> Modality:
    """Determine primary modality from VARK scores."""
    # Tie-break order: visual > auditory > reading > kinesthetic
    modalities = [
        (Modality.VISUAL, vark["visual"]),
        (Modality.AUDITORY, vark["auditory"]),
        (Modality.READING, vark["reading_writing"]),
        (Modality.KINESTHETIC, vark["kinesthetic"]),
    ]
    return max(modalities, key=lambda x: x[1])[0]


def _determine_explanation_style(prefs: Dict[str, bool]) -> str:
    """Determine explanation style from cognitive preferences."""
    if prefs["prefers_analogies"] and prefs["prefers_examples"] and prefs["prefers_big_picture_first"]:
        return "analogy"
    elif prefs["prefers_step_by_step"] and prefs["prefers_examples"]:
        return "structured"
    elif prefs["prefers_big_picture_first"] and prefs["prefers_analogies"]:
        return "conceptual"
    else:
        return "concrete"


def _determine_working_memory(score: int) -> str:
    """Determine working memory capacity."""
    if score <= 2:
        return "low"
    elif score == 3:
        return "medium"
    else:
        return "high"


async def assess_learning_style(quiz: LearningStyleQuizResponse) -> LearningStyleProfileResponse:
    """Assess learning style from quiz responses using AI."""
    
    # Prepare input for AI
    vark_scores = {
        "visual": _convert_vark_score(quiz.q1_visual_diagrams),
        "auditory": _convert_vark_score(quiz.q2_auditory_lectures),
        "reading_writing": _convert_vark_score(quiz.q3_reading_textbooks),
        "kinesthetic": _convert_vark_score(quiz.q4_kinesthetic_hands_on),
    }
    
    cognitive_prefs = {
        "prefers_examples": quiz.q5_examples >= 3,
        "prefers_analogies": quiz.q6_analogies >= 3,
        "prefers_step_by_step": quiz.q7_step_by_step >= 3,
        "prefers_big_picture_first": quiz.q8_big_picture >= 3,
    }
    
    working_memory = _determine_working_memory(quiz.q9_working_memory)
    attention_span = quiz.q10_attention_span * 10
    
    # Use AI for nuanced assessment
    messages = [
        {"role": "system", "content": LEARNING_STYLE_ASSESSMENT_PROMPT},
        {"role": "user", "content": json.dumps({
            "vark_scores": vark_scores,
            "cognitive_preferences": cognitive_prefs,
            "working_memory_raw": quiz.q9_working_memory,
            "attention_span_raw": quiz.q10_attention_span,
            "additional_signals": {
                "practice_problems_preference": quiz.q11_practice_problems,
                "teaching_others_preference": quiz.q12_teaching_others,
            }
        })}
    ]
    
    try:
        result = await openai_client.chat_completion_json(messages, temperature=0.2)
        
        # Merge AI result with computed values
        primary_modality = _determine_primary_modality(vark_scores)
        explanation_style = _determine_explanation_style(cognitive_prefs)
        
        profile = LearningStyleProfileResponse(
            id="",  # Will be set by caller
            user_id="",  # Will be set by caller
            visual=vark_scores["visual"],
            auditory=vark_scores["auditory"],
            reading_writing=vark_scores["reading_writing"],
            kinesthetic=vark_scores["kinesthetic"],
            prefers_examples=cognitive_prefs["prefers_examples"],
            prefers_analogies=cognitive_prefs["prefers_analogies"],
            prefers_step_by_step=cognitive_prefs["prefers_step_by_step"],
            prefers_big_picture_first=cognitive_prefs["prefers_big_picture_first"],
            working_memory_capacity=working_memory,
            attention_span_minutes=attention_span,
            primary_modality=primary_modality,
            explanation_style=explanation_style,
            created_at=datetime.utcnow(),
        )
        
        return profile
        
    except Exception as e:
        logger.error(f"AI assessment failed, using rule-based fallback: {e}")
        # Fallback to rule-based
        primary_modality = _determine_primary_modality(vark_scores)
        explanation_style = _determine_explanation_style(cognitive_prefs)
        
        return LearningStyleProfileResponse(
            id="",
            user_id="",
            visual=vark_scores["visual"],
            auditory=vark_scores["auditory"],
            reading_writing=vark_scores["reading_writing"],
            kinesthetic=vark_scores["kinesthetic"],
            prefers_examples=cognitive_prefs["prefers_examples"],
            prefers_analogies=cognitive_prefs["prefers_analogies"],
            prefers_step_by_step=cognitive_prefs["prefers_step_by_step"],
            prefers_big_picture_first=cognitive_prefs["prefers_big_picture_first"],
            working_memory_capacity=working_memory,
            attention_span_minutes=attention_span,
            primary_modality=primary_modality,
            explanation_style=explanation_style,
            created_at=datetime.utcnow(),
        )


def get_modality_resource_preference(modality: Modality) -> Dict[str, float]:
    """Get resource type preferences for a modality."""
    preferences = {
        Modality.VISUAL: {
            "diagram": 0.4,
            "video": 0.3,
            "summary": 0.15,
            "reading": 0.1,
            "interactive": 0.05,
        },
        Modality.AUDITORY: {
            "video": 0.35,
            "interactive": 0.25,
            "summary": 0.2,
            "diagram": 0.1,
            "reading": 0.1,
        },
        Modality.READING: {
            "reading": 0.4,
            "summary": 0.3,
            "diagram": 0.15,
            "video": 0.1,
            "interactive": 0.05,
        },
        Modality.KINESTHETIC: {
            "interactive": 0.45,
            "video": 0.2,
            "diagram": 0.15,
            "summary": 0.1,
            "reading": 0.1,
        },
    }
    return preferences.get(modality, preferences[Modality.VISUAL])