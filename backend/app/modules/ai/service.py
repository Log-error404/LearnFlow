import json
import re
from typing import Any

import httpx

from app.core.config import get_settings


async def call_llm_json(system_prompt: str, user_prompt: str) -> tuple[dict[str, Any], str]:
    settings = get_settings()
    if not settings.ai_api_key:
        raise RuntimeError("AI_API_KEY not configured")

    url = f"{settings.ai_api_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.ai_api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.ai_model,
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code != 200:
            raise RuntimeError(f"AI provider error ({resp.status_code}): {resp.text[:200]}")
        data = resp.json()
        content = data["choices"][0]["message"]["content"]
        return json.loads(content), settings.ai_model


async def call_llm_text(system_prompt: str, user_prompt: str) -> tuple[str, str]:
    settings = get_settings()
    if not settings.ai_api_key:
        raise RuntimeError("AI_API_KEY not configured")

    url = f"{settings.ai_api_base_url.rstrip('/')}/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.ai_api_key}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": settings.ai_model,
        "temperature": 0.3,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(url, headers=headers, json=payload)
        if resp.status_code != 200:
            raise RuntimeError(f"AI provider error ({resp.status_code}): {resp.text[:200]}")
        data = resp.json()
        return data["choices"][0]["message"]["content"].strip(), settings.ai_model


def build_grounded_context(transcript_text: str, transcript_source: str, notes: list[str]) -> tuple[str, str]:
    parts = []
    sources = []
    if transcript_text and transcript_text.strip():
        parts.append(f"[Lecture Transcript / {transcript_source}]\n{transcript_text.strip()}")
        sources.append(transcript_source or "transcript")
    if notes:
        joined_notes = "\n- ".join(n.strip() for n in notes if n.strip())
        if joined_notes:
            parts.append(f"[Learner Notes]\n- {joined_notes}")
            sources.append("learner_notes")

    return "\n\n".join(parts), " + ".join(sources) if sources else "unavailable"


def split_sentences(text: str) -> list[str]:
    clean = re.sub(r"\[.*?\]", "", text).strip()
    sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", clean) if len(s.strip()) > 20]
    return sentences


def local_grounded_summary(lecture_title: str, context: str, source_label: str) -> dict[str, Any]:
    sentences = split_sentences(context)
    bullets = sentences[:4] if sentences else [context[:240]]
    return {
        "summary": f"Grounded summary for '{lecture_title}' (extracted from {source_label}; configure AI_API_KEY for deeper synthesis):",
        "key_takeaways": bullets,
        "source_label": source_label,
        "provider_model": "local-grounded-fallback",
    }


def local_grounded_answer(question: str, context: str, source_label: str) -> dict[str, Any]:
    sentences = split_sentences(context)
    q_words = set(re.findall(r"[a-zA-Z0-9_]{3,}", question.lower()))
    scored = []
    for s in sentences:
        s_words = set(re.findall(r"[a-zA-Z0-9_]{3,}", s.lower()))
        overlap = len(q_words & s_words)
        scored.append((overlap, s))
    scored.sort(key=lambda x: x[0], reverse=True)
    top = [s for score, s in scored[:2] if score > 0]
    if not top:
        answer = (
            f"Based strictly on the available {source_label}, that specific detail isn't explicitly covered. "
            f"Here is the closest relevant excerpt: {sentences[0] if sentences else context[:220]}"
        )
    else:
        answer = " ".join(top)

    return {
        "answer": answer,
        "source_label": source_label,
        "provider_model": "local-grounded-fallback",
    }


def local_grounded_questions(
    lecture_title: str,
    context: str,
    source_label: str,
    difficulty: str,
    count: int = 3,
) -> list[dict[str, Any]]:
    sentences = split_sentences(context)
    if not sentences:
        sentences = [context.strip()]

    questions = []
    for idx in range(min(count, max(1, len(sentences)))):
        sent = sentences[idx % len(sentences)]
        if idx % 2 == 0:
            # Grounded MCQ
            questions.append(
                {
                    "topic_name": lecture_title[:60],
                    "question_type": "mcq",
                    "difficulty": difficulty,
                    "prompt": f"According to the {source_label} for '{lecture_title}', which statement is accurate?",
                    "options": [
                        sent,
                        "It always requires O(n^3) extra space regardless of input.",
                        "It cannot be applied when inputs are deterministic.",
                        "The lecture states this concept is deprecated in modern systems.",
                    ],
                    "correct_answer": sent,
                    "explanation": f"Directly supported by {source_label}: \"{sent}\"",
                }
            )
        else:
            # Grounded short-answer
            keywords = [w for w in re.findall(r"[A-Za-z0-9_-]{5,}", sent)][:3]
            questions.append(
                {
                    "topic_name": lecture_title[:60],
                    "question_type": "short_answer",
                    "difficulty": difficulty,
                    "prompt": f"In your own words, explain the key idea from '{lecture_title}' related to {', '.join(keywords) if keywords else 'this concept'}.",
                    "options": None,
                    "correct_answer": sent,
                    "explanation": f"Key reference from {source_label}: \"{sent}\"",
                }
            )
    return questions
