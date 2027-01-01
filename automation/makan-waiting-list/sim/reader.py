"""Word lists in place of an AI model. It answers in the same format, and the office shows its name, offline-rules."""

import re

from makan.words import CANCEL, CONDITION, LEAVE, NO, YES, plain

MEDICAL = re.compile(r"(وجع|الم |بيوجعني|سخونيه|حراره|دوا|علاج|جرعه|حساسيه|ورم|اعراض|pain|fever|medicine|dose|symptom|swelling|rash)")
QUESTION = re.compile(r"\b(بكام|فين|امتي|ايه|هل|ينفع|ممكن|how|where|when|what|could|can i)\b")


def read(text: str) -> dict:
    t = plain(text)
    words = set(t.split())
    if MEDICAL.search(t + " "):
        return {"intent": "medical", "confidence": 0.9}
    if LEAVE.search(t):
        return {"intent": "leave_list", "confidence": 0.9}
    if CANCEL.search(t):
        return {"intent": "cancel_appointment", "confidence": 0.85}
    if re.search(r"[?؟]", text) or QUESTION.search(t):
        return {"intent": "question", "confidence": 0.8}
    if words & NO:
        return {"intent": "decline", "confidence": 0.85}
    if words & YES and not words & CONDITION:
        return {"intent": "accept", "confidence": 0.9}
    return {"intent": "unclear", "confidence": 0.3}
