from app.services.openai_client import openai_client
from app.services.learning_style import get_modality_resource_preference
from app.models.schemas import (
    LearningStyleProfileResponse, TopicResponse, StudyPlanGenerateRequest,
    StudyPlanResponse, PlannedTopicResponse, ResourceResponse, Modality, Difficulty
)
import json
import logging
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import uuid

logger = logging.getLogger(__name__)


STUDY_PLAN_GENERATION_PROMPT = """You are a master tutor and curriculum designer. Create a personalized study plan.

INPUTS:
1. LearningStyleProfile - How THIS specific student learns best
2. Topic list with prerequisites, difficulty, estimated hours, importance
3. Target date (exam/goal deadline)
4. Available hours per week

RULES:
1. RESPECT PREREQUISITES - Topological sort required. No topic before its prerequisites.
2. MATCH MODALITY - Assign resources matching primary modality (visual→diagrams/videos, auditory→audio/interactive, reading→text/summaries, kinesthetic→interactive/practice)
3. SPACED REPETITION - Schedule review sessions at increasing intervals (1 day, 3 days, 1 week, 2 weeks)
4. COGNITIVE LOAD - Max 90 min sessions, mix difficulty, respect attention span
5. MILESTONES - Add checkpoint assessments every 2-3 topics
6. BUFFER TIME - Reserve 15% for unexpected delays
7. MASTERY TARGETS - Higher for important topics, lower for supplementary

OUTPUT JSON:
{
  "planned_topics": [
    {
      "topic_id": "uuid",
      "order": 0,
      "scheduled_date": "ISO datetime",
      "estimated_minutes": 60,
      "mastery_target": 0.8,
      "resources": [
        {"type": "reading|video|diagram|interactive|summary|flashcards", "title": "...", "content": "...", "modality": "visual|auditory|reading|kinesthetic", "duration_minutes": 30}
      ],
      "practice_questions": []  // Question IDs will be filled later
    }
  ],
  "total_estimated_hours": float,
  "milestones": [
    {"topic_ids": ["id1", "id2"], "checkpoint_date": "ISO datetime", "type": "quiz|practice_exam|concept_map"}
  ],
  "weekly_schedule": [
    {"week": 1, "topics": ["id1", "id2"], "hours": 10, "focus": "Foundation"}
  ]
}"""


async def generate_study_plan(
    profile: LearningStyleProfileResponse,
    topics: List[TopicResponse],
    request: StudyPlanGenerateRequest,
) -> StudyPlanResponse:
    """Generate personalized study plan using AI."""
    
    # Prepare topic data for AI
    topic_data = []
    for t in topics:
        topic_data.append({
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "difficulty": t.difficulty,
            "prerequisites": t.prerequisites,
            "estimated_hours": t.estimated_hours,
            "bloom_distribution": t.bloom_distribution,
            "importance_weight": t.importance_weight,
        })
    
    # Calculate weeks available
    weeks_available = 12  # Default
    if request.target_date:
        days_until = (request.target_date - datetime.utcnow()).days
        weeks_available = max(1, days_until // 7)
    
    messages = [
        {"role": "system", "content": STUDY_PLAN_GENERATION_PROMPT},
        {"role": "user", "content": json.dumps({
            "learning_profile": {
                "primary_modality": profile.primary_modality.value,
                "explanation_style": profile.explanation_style,
                "prefers_examples": profile.prefers_examples,
                "prefers_analogies": profile.prefers_analogies,
                "prefers_step_by_step": profile.prefers_step_by_step,
                "prefers_big_picture_first": profile.prefers_big_picture_first,
                "working_memory_capacity": profile.working_memory_capacity,
                "attention_span_minutes": profile.attention_span_minutes,
                "vark_scores": {
                    "visual": profile.visual,
                    "auditory": profile.auditory,
                    "reading": profile.reading_writing,
                    "kinesthetic": profile.kinesthetic,
                }
            },
            "topics": topic_data,
            "target_date": request.target_date.isoformat() if request.target_date else None,
            "hours_per_week": request.hours_per_week,
            "weeks_available": weeks_available,
        })}
    ]
    
    try:
        result = await openai_client.chat_completion_json(messages, temperature=0.3)
        
        # Convert AI result to response models
        planned_topics = []
        modality_prefs = get_modality_resource_preference(profile.primary_modality)
        
        for pt in result.get("planned_topics", []):
            # Enhance resources with modality-specific content
            resources = []
            for r in pt.get("resources", []):
                resources.append(ResourceResponse(
                    type=r["type"],
                    title=r["title"],
                    content=r.get("content", ""),
                    modality=Modality(r["modality"]),
                    duration_minutes=r["duration_minutes"],
                ))
            
            planned_topics.append(PlannedTopicResponse(
                id=str(uuid.uuid4()),
                topic_id=pt["topic_id"],
                topic_name=next((t.name for t in topics if t.id == pt["topic_id"]), "Unknown"),
                order=pt["order"],
                scheduled_date=datetime.fromisoformat(pt["scheduled_date"]) if pt.get("scheduled_date") else None,
                estimated_minutes=pt.get("estimated_minutes", 60),
                mastery_target=pt.get("mastery_target", 0.8),
                current_mastery=0.0,
                status="pending",
                resources=resources,
                practice_question_ids=pt.get("practice_questions", []),
            ))
        
        # Sort by order
        planned_topics.sort(key=lambda x: x.order)
        
        total_hours = sum(pt.estimated_minutes for pt in planned_topics) / 60
        
        return StudyPlanResponse(
            id=str(uuid.uuid4()),
            name=request.plan_name,
            target_date=request.target_date,
            hours_per_week=request.hours_per_week,
            status="active",
            generated_at=datetime.utcnow(),
            planned_topics=planned_topics,
            total_estimated_hours=total_hours,
        )
        
    except Exception as e:
        logger.error(f"Study plan generation failed: {e}")
        # Fallback: simple topological sort + equal distribution
        return _fallback_study_plan(topics, request, profile)


def _fallback_study_plan(
    topics: List[TopicResponse],
    request: StudyPlanGenerateRequest,
    profile: LearningStyleProfileResponse,
) -> StudyPlanResponse:
    """Simple fallback study plan without AI."""
    # Topological sort by prerequisites
    topic_map = {t.id: t for t in topics}
    visited = set()
    ordered = []
    
    def visit(tid: str):
        if tid in visited:
            return
        visited.add(tid)
        topic = topic_map.get(tid)
        if topic:
            for prereq in topic.prerequisites:
                visit(prereq)
            ordered.append(topic)
    
    for t in topics:
        visit(t.id)
    
    # Distribute across weeks
    planned_topics = []
    modality_prefs = get_modality_resource_preference(profile.primary_modality)
    primary_modality = max(modality_prefs, key=modality_prefs.get)
    
    for i, topic in enumerate(ordered):
        # Ground every resource in the actual syllabus text for this topic
        desc = (topic.description or "").strip().replace("\n", " ")
        import re
        facts = [s.strip() for s in re.split(r"(?<=[.!?])\s+", desc) if len(s.strip()) >= 35][:4]
        bullets = "\n".join(f"• {s}" for s in facts) or f"• Review the core ideas of {topic.name} in your syllabus."
        lead = (
            f"Why this matters: {facts[0]}" if profile.prefers_big_picture_first and facts
            else (facts[0] if facts else f"{topic.name} is a core unit of your course.")
        )
        study_tip = {
            Modality.VISUAL: "Turn these points into a labeled diagram or concept map.",
            Modality.AUDITORY: "Read each point aloud, then explain it back without looking.",
            Modality.READING: "Highlight the key terms and rewrite them as short notes.",
            Modality.KINESTHETIC: "Build or act out the process described in these points.",
        }.get(profile.primary_modality, "Summarize these points in your own words.")
        if profile.prefers_analogies:
            study_tip += " Create one concrete analogy that connects this unit to something familiar."
        if profile.prefers_step_by_step:
            study_tip += " Work through the steps in order, checking off each one."

        summary_content = (
            f"{lead}\n\n{bullets}\n\nStudy tip ({profile.primary_modality.value} learner): {study_tip}"
        )
        notes_content = (
            f"Detailed notes for {topic.name}\n\n{desc[:900] or bullets}\n\n"
            f"Focus: {', '.join(topic.bloom_distribution.keys()) if topic.bloom_distribution else 'key concepts'}"
        )
        practice_content = (
            f"Guided practice for {topic.name}\n\n"
            f"1. Recall the key terms in: {facts[0] if facts else topic.name}\n"
            f"2. Explain how these ideas connect to the previous topic.\n"
            f"3. Answer the adaptive questions that follow to tune your mastery score."
        )

        # Create modality-matched resources
        resources = [
            ResourceResponse(
                type="summary",
                title=f"{topic.name} - Key Concepts Summary",
                content=summary_content,
                modality=profile.primary_modality,
                duration_minutes=20,
            ),
            ResourceResponse(
                type="diagram" if profile.primary_modality == Modality.VISUAL else "reading",
                title=f"{topic.name} - Visual Guide" if profile.primary_modality == Modality.VISUAL else f"{topic.name} - Detailed Notes",
                content=notes_content,
                modality=profile.primary_modality,
                duration_minutes=25,
            ),
            ResourceResponse(
                type="interactive" if profile.primary_modality == Modality.KINESTHETIC else "video",
                title=f"{topic.name} - Practice Exercise" if profile.primary_modality == Modality.KINESTHETIC else f"{topic.name} - Video Explanation",
                content=practice_content,
                modality=profile.primary_modality,
                duration_minutes=30,
            ),
        ]
        
        planned_topics.append(PlannedTopicResponse(
            id=str(uuid.uuid4()),
            topic_id=topic.id,
            topic_name=topic.name,
            order=i,
            scheduled_date=None,
            estimated_minutes=int(topic.estimated_hours * 60),
            mastery_target=0.8 if topic.importance_weight >= 1.0 else 0.6,
            current_mastery=0.0,
            status="pending",
            resources=resources,
            practice_question_ids=[],
        ))
    
    total_hours = sum(t.estimated_hours for t in topics)
    
    return StudyPlanResponse(
        id=str(uuid.uuid4()),
        name=request.plan_name,
        target_date=request.target_date,
        hours_per_week=request.hours_per_week,
        status="active",
        generated_at=datetime.utcnow(),
        planned_topics=planned_topics,
        total_estimated_hours=total_hours,
    )