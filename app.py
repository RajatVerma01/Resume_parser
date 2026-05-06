"""
Resume Parser - Flask Backend
Main API server exposing /api/analyze endpoint.
"""

import os
from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv

from utils.parser import parse_resume_file
from agent.graph import run_analysis

load_dotenv()

app = Flask(__name__)
CORS(app)

ALLOWED_EXTENSIONS = {"pdf", "docx", "doc", "txt"}
MAX_FILE_SIZE_MB = 10


def allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


# ─── Health Check ─────────────────────────────────────────────────────────────

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "message": "Resume Parser API is running"})


# ─── Main Analysis Endpoint ───────────────────────────────────────────────────

@app.route("/api/analyze", methods=["POST"])
def analyze():
    """
    Accepts multipart/form-data with:
      - resume: file (PDF/DOCX/TXT)
      - job_description: string
    Returns full analysis JSON.
    """
    # Validate inputs
    if "resume" not in request.files:
        return jsonify({"error": "No resume file provided."}), 400

    resume_file = request.files["resume"]
    job_description = request.form.get("job_description", "").strip()

    if resume_file.filename == "":
        return jsonify({"error": "No file selected."}), 400

    if not allowed_file(resume_file.filename):
        return jsonify({"error": "Unsupported file type. Please upload PDF, DOCX, or TXT."}), 400

    if not job_description:
        return jsonify({"error": "Job description is required."}), 400

    if len(job_description) < 50:
        return jsonify({"error": "Job description is too short. Please provide more details."}), 400

    # Read file bytes
    file_bytes = resume_file.read()
    file_size_mb = len(file_bytes) / (1024 * 1024)
    if file_size_mb > MAX_FILE_SIZE_MB:
        return jsonify({"error": f"File too large. Maximum size is {MAX_FILE_SIZE_MB}MB."}), 400

    # Parse resume text
    try:
        resume_text = parse_resume_file(file_bytes, resume_file.filename)
    except ValueError as e:
        return jsonify({"error": str(e)}), 422

    if len(resume_text.strip()) < 100:
        return jsonify({"error": "Could not extract enough text from resume. Please try a different file."}), 422

    # Run LangGraph pipeline
    try:
        result = run_analysis(resume_text, job_description)
    except Exception as e:
        return jsonify({"error": f"Analysis failed: {str(e)}"}), 500

    # Check for pipeline errors
    if result.get("error"):
        return jsonify({"error": result["error"]}), 500

    # Build response
    response_data = {
        "success": True,
        "resume_data": result.get("resume_data", {}),
        "job_requirements": result.get("job_requirements", {}),
        "analysis": result.get("analysis_result", {}),
        "feedback": result.get("feedback", ""),
    }

    return jsonify(response_data), 200


# ─── Entry Point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    if not os.getenv("GEMINI_API_KEY"):
        print("⚠️  WARNING: GEMINI_API_KEY not set. Please create a .env file.")
    print("🚀 Starting Resume Parser API on http://localhost:8000")
    app.run(debug=True, host="0.0.0.0", port=8000)
