'use strict';

const API_BASE = 'http://localhost:8000';

// ── DOM refs ──────────────────────────────────────────────────
const form           = document.getElementById('analyzeForm');
const dropZone       = document.getElementById('dropZone');
const fileInput      = document.getElementById('resumeFile');
const browseBtn      = document.getElementById('browseBtn');
const dropContent    = document.getElementById('dropZoneContent');
const fileState      = document.getElementById('fileSelectedState');
const fileNameEl     = document.getElementById('selectedFileName');
const fileSizeEl     = document.getElementById('selectedFileSize');
const removeFileBtn  = document.getElementById('removeFileBtn');
const jdTextarea     = document.getElementById('jobDescription');
const charCount      = document.getElementById('charCount');
const analyzeBtn     = document.getElementById('analyzeBtn');
const resumeError    = document.getElementById('resumeError');
const jdError        = document.getElementById('jdError');

const inputSection   = document.getElementById('input-section');
const loadingPanel   = document.getElementById('loadingPanel');
const resultsPanel   = document.getElementById('resultsPanel');
const errorPanel     = document.getElementById('errorPanel');
const errorMessage   = document.getElementById('errorMessage');
const retryBtn       = document.getElementById('retryBtn');
const newAnalysisBtn = document.getElementById('newAnalysisBtn');

// Pipeline step elements
const pipelineStepEls = [
  document.getElementById('step-extract'),
  document.getElementById('step-job'),
  document.getElementById('step-match'),
  document.getElementById('step-feedback'),
];

// ── File Handling ─────────────────────────────────────────────
let selectedFile = null;

browseBtn.addEventListener('click', () => fileInput.click());
dropZone.addEventListener('click', (e) => {
  if (e.target !== removeFileBtn) fileInput.click();
});

fileInput.addEventListener('change', () => {
  if (fileInput.files[0]) setFile(fileInput.files[0]);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer.files[0];
  if (file) setFile(file);
});

removeFileBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  clearFile();
});

function setFile(file) {
  selectedFile = file;
  fileNameEl.textContent = file.name;
  fileSizeEl.textContent = formatBytes(file.size);
  dropContent.style.display = 'none';
  fileState.style.display = 'flex';
  resumeError.textContent = '';
}

function clearFile() {
  selectedFile = null;
  fileInput.value = '';
  dropContent.style.display = 'block';
  fileState.style.display = 'none';
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// ── Char counter ──────────────────────────────────────────────
jdTextarea.addEventListener('input', () => {
  charCount.textContent = jdTextarea.value.length + ' chars';
  jdError.textContent = '';
});

// ── Form Submit ───────────────────────────────────────────────
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validate()) return;

  showLoading();
  const formData = new FormData();
  formData.append('resume', selectedFile);
  formData.append('job_description', jdTextarea.value.trim());

  try {
    const res = await fetch(`${API_BASE}/api/analyze`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      showError(data.error || 'Server returned an error.');
      return;
    }
    renderResults(data);
  } catch (err) {
    showError('Could not reach the server. Make sure the backend is running on port 5000.');
  }
});

function validate() {
  let ok = true;
  resumeError.textContent = '';
  jdError.textContent = '';
  if (!selectedFile) {
    resumeError.textContent = 'Please upload your resume file.';
    ok = false;
  }
  const jd = jdTextarea.value.trim();
  if (!jd) {
    jdError.textContent = 'Please enter a job description.';
    ok = false;
  } else if (jd.length < 50) {
    jdError.textContent = 'Job description is too short (minimum 50 characters).';
    ok = false;
  }
  return ok;
}

// ── UI State ──────────────────────────────────────────────────
function showLoading() {
  inputSection.style.display = 'none';
  resultsPanel.style.display = 'none';
  errorPanel.style.display = 'none';
  loadingPanel.style.display = 'block';
  animatePipelineSteps();
}

function showError(msg) {
  loadingPanel.style.display = 'none';
  errorMessage.textContent = msg;
  errorPanel.style.display = 'block';
}

function showInput() {
  resultsPanel.style.display = 'none';
  errorPanel.style.display = 'none';
  loadingPanel.style.display = 'none';
  inputSection.style.display = 'block';
}

retryBtn.addEventListener('click', showInput);
newAnalysisBtn.addEventListener('click', () => { clearFile(); jdTextarea.value = ''; charCount.textContent = '0 chars'; showInput(); });

// ── Pipeline Animation ────────────────────────────────────────
function animatePipelineSteps() {
  pipelineStepEls.forEach(el => {
    el.classList.remove('active', 'done');
    el.querySelector('.step-status').textContent = '';
  });
  let current = 0;
  const interval = setInterval(() => {
    if (current > 0) {
      pipelineStepEls[current - 1].classList.remove('active');
      pipelineStepEls[current - 1].classList.add('done');
      pipelineStepEls[current - 1].querySelector('.step-status').textContent = '✓';
    }
    if (current < pipelineStepEls.length) {
      pipelineStepEls[current].classList.add('active');
      pipelineStepEls[current].querySelector('.step-status').textContent = '…';
      current++;
    } else {
      clearInterval(interval);
    }
  }, 4000);
}

// ── Render Results ────────────────────────────────────────────
function renderResults(data) {
  loadingPanel.style.display = 'none';
  resultsPanel.style.display = 'block';

  const { resume_data: rd, job_requirements: jr, analysis: an, feedback } = data;

  // Score ring
  const score = an.match_score ?? 0;
  document.getElementById('scoreNumber').textContent = score;
  const circumference = 2 * Math.PI * 68;
  const offset = circumference - (score / 100) * circumference;
  const ringFill = document.getElementById('ringFill');
  ringFill.style.strokeDasharray = circumference;
  ringFill.style.strokeDashoffset = circumference;

  // Insert gradient def
  const svg = document.getElementById('scoreRingSVG');
  if (!svg.querySelector('defs')) {
    svg.insertAdjacentHTML('afterbegin', `
      <defs>
        <linearGradient id="scoreGradient" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#6c63ff"/>
          <stop offset="100%" stop-color="#00d4aa"/>
        </linearGradient>
      </defs>`);
    ringFill.setAttribute('stroke', 'url(#scoreGradient)');
  }
  setTimeout(() => { ringFill.style.strokeDashoffset = offset; }, 100);

  document.getElementById('scoreLabel').textContent =
    score >= 75 ? 'Strong Match' : score >= 50 ? 'Good Match' : score >= 30 ? 'Partial Match' : 'Low Match';

  // Role & badges
  const role = jr.role || '';
  const company = jr.company || '';
  document.getElementById('scoreRole').textContent = role && company ? `${role} at ${company}` : role || company || 'Analyzed Role';

  const expStatus = an.experience_match?.status || 'moderate';
  const eduStatus = an.education_match?.status || 'moderate';
  const expBadge = document.getElementById('expBadge');
  const eduBadge = document.getElementById('eduBadge');
  expBadge.textContent = `Experience: ${capitalize(expStatus)}`;
  expBadge.className = `badge badge-exp ${expStatus}`;
  eduBadge.textContent = `Education: ${capitalize(eduStatus)}`;
  eduBadge.className = `badge badge-edu ${eduStatus}`;

  // Skills
  renderSkillList('matchingSkillsList', 'matchingCount', an.matching_skills || [], 'matching');
  renderSkillList('missingSkillsList',  'missingCount',  an.missing_skills  || [], 'missing');
  renderSkillList('partialSkillsList',  'partialCount',  an.partially_matching || [], 'partial');
  renderSkillList('extraSkillsList',    'extraCount',    an.extra_skills    || [], 'extra');

  // Strengths & weaknesses
  renderList('strengthsList',  an.strengths  || []);
  renderList('weaknessesList', an.weaknesses || []);

  // Profile
  renderCandidateInfo(rd);
  renderCards('educationCards',  (rd.education  || []).map(e => ({
    title: e.degree, sub: `${e.institution} · ${e.year}`, desc: e.gpa ? `GPA: ${e.gpa}` : '', tags: []
  })));
  renderCards('experienceCards', (rd.experience || []).map(e => ({
    title: e.title, sub: `${e.company} · ${e.duration}`, desc: e.description, tags: []
  })));
  renderCards('projectCards',    (rd.projects   || []).map(p => ({
    title: p.name, sub: '', desc: p.description, tags: p.tech_stack || []
  })));
  renderCerts(rd.certifications || []);

  // ATS
  renderKeywordCloud('atsFoundCloud',   an.ats_keywords_found   || [], 'found');
  renderKeywordCloud('atsMissingCloud', an.ats_keywords_missing || [], 'missing');

  // Feedback
  document.getElementById('feedbackContent').innerHTML = simpleMarkdown(feedback || '');

  // Tabs
  setupTabs();
}

function renderSkillList(listId, countId, items, cls) {
  const el = document.getElementById(listId);
  document.getElementById(countId).textContent = items.length;
  el.innerHTML = items.length
    ? items.map(s => `<span class="skill-tag ${cls}">${escHtml(s)}</span>`).join('')
    : `<span style="color:var(--muted);font-size:.82rem">None identified</span>`;
}

function renderList(id, items) {
  document.getElementById(id).innerHTML = items.map(i => `<li>${escHtml(i)}</li>`).join('');
}

function renderCandidateInfo(rd) {
  const fields = [
    ['Name', rd.name], ['Email', rd.email], ['Phone', rd.phone],
    ['Location', rd.location], ['Languages', (rd.languages || []).join(', ')],
  ];
  document.getElementById('candidateInfo').innerHTML = fields
    .filter(([, v]) => v)
    .map(([l, v]) => `<div class="info-item"><span class="info-label">${l}</span><span class="info-value">${escHtml(v)}</span></div>`)
    .join('');
}

function renderCards(id, items) {
  document.getElementById(id).innerHTML = items.length
    ? items.map(item => `
      <div class="profile-card">
        <div class="profile-card-title">${escHtml(item.title || '')}</div>
        ${item.sub  ? `<div class="profile-card-sub">${escHtml(item.sub)}</div>` : ''}
        ${item.desc ? `<div class="profile-card-desc">${escHtml(item.desc)}</div>` : ''}
        ${item.tags.length ? `<div class="tech-tags">${item.tags.map(t => `<span class="tech-tag">${escHtml(t)}</span>`).join('')}</div>` : ''}
      </div>`).join('')
    : '<p style="color:var(--muted);font-size:.88rem">No data extracted.</p>';
}

function renderCerts(certs) {
  document.getElementById('certsList').innerHTML = certs.length
    ? certs.map(c => `<div class="cert-item"><span>🏆</span><span>${escHtml(c)}</span></div>`).join('')
    : '<p style="color:var(--muted);font-size:.88rem">No certifications found.</p>';
}

function renderKeywordCloud(id, keywords, cls) {
  document.getElementById(id).innerHTML = keywords.length
    ? keywords.map(k => `<span class="kw-tag ${cls}">${escHtml(k)}</span>`).join('')
    : `<p style="color:var(--muted);font-size:.88rem">None identified.</p>`;
}

// ── Tabs ──────────────────────────────────────────────────────
function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
      btn.classList.add('active');
      document.getElementById(`tab-content-${tab}`).style.display = 'block';
    });
  });
}

// ── Helpers ───────────────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function capitalize(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : ''; }

function simpleMarkdown(md) {
  return md
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^\- (.+)$/gm, '<li>$1</li>')
    .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>')
    .replace(/<\/ul>\s*<ul>/g, '')
    .replace(/\n\n/g, '</p><p>')
    .replace(/^(?!<[hup]|$)(.+)$/gm, '<p>$1</p>');
}
