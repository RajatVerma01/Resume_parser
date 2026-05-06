"""
Resume Parser - LangGraph Workflow Agent
Orchestrates multi-step resume analysis using LangGraph state machines.
"""

import os
import json
import re
from typing import TypedDict, Annotated, Optional
from dotenv import load_dotenv

from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.graph import StateGraph, END

load_dotenv()

# ─── LLM Setup ────────────────────────────────────────────────────────────────

def get_llm():
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY not found in environment variables.")
    return ChatGoogleGenerativeAI(
        model="gemini-2.0-flash-lite",
        google_api_key=api_key,
        temperature=0.3,
    )

def extract_content(response) -> str:
    """Safely extract text from LLM response — handles str or list content."""
    content = response.content
    if isinstance(content, str):
        return content.strip()
    if isinstance(content, list):
        parts = []
        for item in content:
            if isinstance(item, str):
                parts.append(item)
            elif isinstance(item, dict):
                parts.append(item.get("text", ""))
        return "".join(parts).strip()
    return str(content).strip()

# ─── Graph State ──────────────────────────────────────────────────────────────

class ResumeState(TypedDict):
    resume_text: str
    job_description: str
    resume_data: Optional[dict]
    job_requirements: Optional[dict]
    analysis_result: Optional[dict]
    feedback: Optional[str]
    error: Optional[str]

# ─── Node: Extract Resume Data ────────────────────────────────────────────────

def extract_resume_data(state: ResumeState) -> ResumeState:
    """Node 1: Extract structured data from raw resume text."""
    llm = get_llm()
    prompt = f"""You are an expert resume parser. Extract structured information from the resume text below.

Return a valid JSON object with exactly these keys:
{{
  "name": "candidate full name or empty string",
  "email": "email or empty string",
  "phone": "phone or empty string",
  "location": "location or empty string",
  "summary": "professional summary or empty string",
  "skills": ["list", "of", "technical", "and", "soft", "skills"],
  "experience": [
    {{
      "title": "job title",
      "company": "company name",
      "duration": "duration string",
      "description": "brief description"
    }}
  ],
  "education": [
    {{
      "degree": "degree name",
      "institution": "institution name",
      "year": "graduation year or period",
      "gpa": "GPA if mentioned or empty"
    }}
  ],
  "projects": [
    {{
      "name": "project name",
      "tech_stack": ["technologies", "used"],
      "description": "brief description"
    }}
  ],
  "certifications": ["list of certifications"],
  "languages": ["programming or spoken languages"]
}}

RESUME TEXT:
{state['resume_text']}

Return ONLY the JSON object, no markdown, no code fences, no explanation."""

    try:
        response = llm.invoke([HumanMessage(content=prompt)])
        raw = extract_content(response)
        # Strip markdown code fences if present
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        resume_data = json.loads(raw)
        return {**state, "resume_data": resume_data, "error": None}
    except Exception as e:
        return {**state, "error": f"Resume extraction failed: {str(e)}"}

# ─── Node: Parse Job Requirements ─────────────────────────────────────────────

def parse_job_requirements(state: ResumeState) -> ResumeState:
    """Node 2: Extract structured job requirements from the job description."""
    if state.get("error"):
        return state

    llm = get_llm()
    prompt = f"""You are an expert job description analyst. Extract structured requirements from the job description below.

Return a valid JSON object with exactly these keys:
{{
  "role": "job title/role",
  "company": "company name if mentioned",
  "required_skills": ["mandatory technical skills"],
  "preferred_skills": ["nice-to-have skills"],
  "required_experience_years": "number or range as string",
  "required_education": "education requirement",
  "responsibilities": ["key responsibilities"],
  "keywords": ["important ATS keywords from the JD"]
}}

JOB DESCRIPTION:
{state['job_description']}

Return ONLY the JSON object, no markdown, no code fences, no explanation."""

    try:
        response = llm.invoke([HumanMessage(content=prompt)])
        raw = extract_content(response)
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        job_requirements = json.loads(raw)
        return {**state, "job_requirements": job_requirements, "error": None}
    except Exception as e:
        return {**state, "error": f"Job parsing failed: {str(e)}"}

# ─── Node: Analyze Match ──────────────────────────────────────────────────────

def analyze_match(state: ResumeState) -> ResumeState:
    """Node 3: Compare resume data with job requirements and compute match score."""
    if state.get("error"):
        return state

    llm = get_llm()
    resume_json = json.dumps(state["resume_data"], indent=2)
    job_json = json.dumps(state["job_requirements"], indent=2)

    prompt = f"""You are an expert ATS (Applicant Tracking System) and career advisor.

Analyze the candidate's resume data against the job requirements and provide a detailed match analysis.

CANDIDATE RESUME DATA:
{resume_json}

JOB REQUIREMENTS:
{job_json}

Return a valid JSON object with exactly these keys:
{{
  "match_score": <integer 0-100>,
  "matching_skills": ["skills the candidate has that the job requires"],
  "missing_skills": ["required skills the candidate lacks"],
  "partially_matching": ["skills the candidate has some experience in but needs to strengthen"],
  "extra_skills": ["skills the candidate has beyond the job requirements - bonus"],
  "experience_match": {{
    "status": "strong|moderate|weak",
    "comment": "brief comment on experience alignment"
  }},
  "education_match": {{
    "status": "strong|moderate|weak",
    "comment": "brief comment on education alignment"
  }},
  "ats_keywords_found": ["JD keywords found in resume"],
  "ats_keywords_missing": ["JD keywords NOT found in resume"],
  "strengths": ["top 3 strengths of this candidate for this role"],
  "weaknesses": ["top 3 gaps or weaknesses for this role"]
}}

Return ONLY the JSON object, no markdown, no code fences, no explanation."""

    try:
        response = llm.invoke([HumanMessage(content=prompt)])
        raw = extract_content(response)
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
        analysis_result = json.loads(raw)
        return {**state, "analysis_result": analysis_result, "error": None}
    except Exception as e:
        return {**state, "error": f"Match analysis failed: {str(e)}"}

# ─── Node: Generate Feedback ──────────────────────────────────────────────────

def generate_feedback(state: ResumeState) -> ResumeState:
    """Node 4: Generate personalized AI feedback and improvement suggestions."""
    if state.get("error"):
        return state

    llm = get_llm()
    resume_json = json.dumps(state["resume_data"], indent=2)
    job_json = json.dumps(state["job_requirements"], indent=2)
    analysis_json = json.dumps(state["analysis_result"], indent=2)

    prompt = f"""You are a professional career coach and resume expert.

Based on the analysis below, provide detailed, actionable, and encouraging feedback to help the candidate improve their resume and chances for this role.

RESUME DATA:
{resume_json}

JOB REQUIREMENTS:
{job_json}

MATCH ANALYSIS:
{analysis_json}

Write a comprehensive feedback report in Markdown format covering:

## 📊 Overall Assessment
Brief overall assessment (2-3 sentences).

## ✅ What You're Doing Well
List the strengths with bullet points.

## 🚨 Critical Gaps to Address
List the missing or weak areas with bullet points.

## 🎯 Skills to Learn (Priority Order)
List skills to learn with why they matter for this role.

## 📝 Resume Improvement Tips
Specific tips to optimize this resume for the job description and ATS systems.

## 🗺️ 30-60-90 Day Action Plan
A brief timeline to bridge the skill gaps.

Keep the tone professional, encouraging, and specific. Use emojis sparingly for readability."""

    try:
        response = llm.invoke([HumanMessage(content=prompt)])
        feedback = extract_content(response)
        return {**state, "feedback": feedback, "error": None}
    except Exception as e:
        return {**state, "error": f"Feedback generation failed: {str(e)}"}

# ─── Error Handler Node ────────────────────────────────────────────────────────

def handle_error(state: ResumeState) -> ResumeState:
    """Terminal error handler node."""
    return state

# ─── Routing Logic ─────────────────────────────────────────────────────────────

def route_after_extract(state: ResumeState) -> str:
    return "handle_error" if state.get("error") else "parse_job_requirements"

def route_after_job_parse(state: ResumeState) -> str:
    return "handle_error" if state.get("error") else "analyze_match"

def route_after_analyze(state: ResumeState) -> str:
    return "handle_error" if state.get("error") else "generate_feedback"

# ─── Build Graph ───────────────────────────────────────────────────────────────

def build_graph() -> StateGraph:
    graph = StateGraph(ResumeState)

    graph.add_node("extract_resume_data", extract_resume_data)
    graph.add_node("parse_job_requirements", parse_job_requirements)
    graph.add_node("analyze_match", analyze_match)
    graph.add_node("generate_feedback", generate_feedback)
    graph.add_node("handle_error", handle_error)

    graph.set_entry_point("extract_resume_data")

    graph.add_conditional_edges("extract_resume_data", route_after_extract)
    graph.add_conditional_edges("parse_job_requirements", route_after_job_parse)
    graph.add_conditional_edges("analyze_match", route_after_analyze)

    graph.add_edge("generate_feedback", END)
    graph.add_edge("handle_error", END)

    return graph.compile()

# ─── Public API ────────────────────────────────────────────────────────────────

def run_analysis(resume_text: str, job_description: str) -> dict:
    """
    Entry point: run the full LangGraph pipeline.
    Returns the final state dictionary.
    """
    graph = build_graph()
    initial_state: ResumeState = {
        "resume_text": resume_text,
        "job_description": job_description,
        "resume_data": None,
        "job_requirements": None,
        "analysis_result": None,
        "feedback": None,
        "error": None,
    }
    final_state = graph.invoke(initial_state)
    return final_state
