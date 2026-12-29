/* CGC Digital PD Credit Decisioning Engine — operator/admin console.
   Vanilla-JS SPA. All guidance text (purpose banners, tooltips) is rendered
   from the central Help Registry (/v1/help) per SDD 9.4. */

"use strict";

const API = "";
let HELP = { screens: {}, fields: {} };
let ENV = "live";  // ringfenced environment: 'live' | 'test'

const RISK_COLORS = {
  "Low": "var(--risk-low)",
  "Low-Medium": "var(--risk-low-med)",
  "Medium": "var(--risk-med)",
  "Medium-High": "var(--risk-med-high)",
  "High": "var(--risk-high)",
};

const OUTCOME_COLORS = { Accept: "var(--risk-low)", Refer: "var(--risk-med-high)", Reject: "var(--risk-high)" };

const STATES = ["johor","kedah","kelantan","melaka","negeri_sembilan","pahang","perak",
  "perlis","pulau_pinang","sabah","sarawak","selangor","terengganu","wilayah_persekutuan"];
const CONSTITUTIONS = ["sole_proprietor","individual","sdn_bhd","professional","llp","partnership"];

/* ---------- utilities ---------- */

async function api(path, opts) {
  // Append the active environment so every data call is ringfenced.
  const sep = path.includes("?") ? "&" : "?";
  const url = API + path + sep + "env=" + ENV;
  const res = await fetch(url, opts);
  if (!res.ok) {
    let detail = res.statusText;
    try { detail = (await res.json()).detail || detail; } catch (e) {}
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return res.json();
}

function el(html) {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g,
    c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}

function toast(msg) {
  const t = el(`<div class="toast">${esc(msg)}</div>`);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

function tip(fieldId) {
  const text = HELP.fields[fieldId];
  if (!text) return "";
  return `<i class="info" tabindex="0" data-tip="${esc(text)}">i</i>`;
}

/* ---- 'How to Read This' collapsible chart guides (v0.27.0) ----
   Each visualization/analytic carries a statistically grounded reading guide.
   Guides live in the HOW_TO_READ registry (bottom of this file); htr(key)
   renders the collapsible block under the chart it explains. */
function htr(key) {
  const g = HOW_TO_READ[key];
  if (!g) return "";
  return `<details class="htr"><summary>How to read this — ${esc(g.title)}</summary>
    <div class="htr-body">${g.body}</div></details>`;
}

function banner(screenId) {
  const s = HELP.screens[screenId] || { title: screenId, banner: "" };
  const anchor = s.manual || "guide-top";
  const helpLink = `<button class="help-link" data-help-anchor="${esc(anchor)}"
      data-help-title="${esc(s.title)}">📖 User guide: ${esc(s.title)}</button>`;
  return `<div class="purpose-banner">
    <h1>${esc(s.title)}</h1><p>${esc(s.banner)}</p>${helpLink}
  </div>`;
}

/* ---------- MOSAIC platform brand mark (v0.34.0) ----------
   The MOSAIC "Digital Intelligence Platform" logo, rebuilt as a self-contained
   SVG (the "O" is a mosaic ring of dots). Shown as a small static badge only on
   the About page and on screens involved in analytics / computation / credit
   decisioning — a form of platform branding. */
function mosaicBadge(px) {
  px = px || 30;
  const G = "#2E8B45";                 // MOSAIC green
  let dots = "";
  const cx = 45.5, cy = 20.5;
  for (let i = 0; i < 16; i++) {       // outer ring
    const a = i / 16 * 2 * Math.PI - Math.PI / 2;
    dots += `<circle cx="${(cx + 11 * Math.cos(a)).toFixed(2)}" cy="${(cy + 11 * Math.sin(a)).toFixed(2)}" r="1.7"/>`;
  }
  for (let j = 0; j < 9; j++) {         // inner ring
    const b = j / 9 * 2 * Math.PI - Math.PI / 2;
    dots += `<circle cx="${(cx + 6 * Math.cos(b)).toFixed(2)}" cy="${(cy + 6 * Math.sin(b)).toFixed(2)}" r="1.25"/>`;
  }
  const w = Math.round(px * 182 / 56);
  return `<svg width="${w}" height="${px}" viewBox="0 0 182 56" role="img" ` +
    `aria-label="MOSAIC Digital Intelligence Platform" fill="${G}" xmlns="http://www.w3.org/2000/svg">` +
    `<text x="2" y="31" font-family="Arial,Helvetica,sans-serif" font-size="34" font-weight="800" letter-spacing="0.5">M</text>` +
    `<g>${dots}</g>` +
    `<text x="58" y="31" font-family="Arial,Helvetica,sans-serif" font-size="34" font-weight="800" letter-spacing="0.5">SAIC</text>` +
    `<text x="3" y="50" font-family="Arial,Helvetica,sans-serif" font-size="12.5" font-weight="700" letter-spacing="0.3">Digital Intelligence Platform</text>` +
    `</svg>`;
}

// Screens that carry the MOSAIC brand mark: those involved in analytics,
// computation and/or credit decisioning (reference-only screens — the variable
// dictionary and the Learning library — are excluded). The About page carries
// the mark inline in the User Guide.
const MOSAIC_BRAND_ROUTES = new Set([
  "assess", "decisions", "decision", "reviews", "registry",
  "economics", "config", "scheme", "programmes", "demo",
]);

function applyMosaicBrand(routeName) {
  const el = document.getElementById("mosaic-brand");
  if (!el) return;
  const show = MOSAIC_BRAND_ROUTES.has(routeName);
  if (show && !el.dataset.filled) {
    el.innerHTML = '<span class="pb-label">Powered by</span>' + mosaicBadge(28);
    el.dataset.filled = "1";
  }
  el.hidden = !show;
}

/* Economic-viability gate status chip (v0.36.0). The gate is a governed switch
   that changes whether negative-economics Accepts are rejected, so the screens
   that show guarantee economics state it explicitly rather than leaving the
   reader to infer it. Scoped to the active environment via api(). */
async function renderGateChip(host) {
  if (!host) return;
  let on = null;
  try {
    const s = await api("/v1/scheme-settings");
    on = !!(s.effective || {}).economic_viability_gate;
  } catch (e) { return; }               // purely informational
  const bg = on ? "var(--risk-low)" : "var(--slate)";
  const label = on ? "ON — non-viable guarantees rejected"
                   : "OFF — economics shown, never rejected";
  host.innerHTML = `<span class="chip" style="background:${bg}">Economic-viability gate: ${label}</span>`
    + `<span class="muted" style="margin-left:8px;font-size:12px">`
    + (on ? "New Accepts with expected net value ≤ 0 (RAROC ≤ 0) are rejected. Decisions already stored are not re-judged."
          : "Governed in <a href=\"#/scheme\">Scheme settings</a>. Turning it on affects new assessments only.")
    + `</span>`;
}

function riskChip(band) {
  if (!band) return `<span class="chip outline">n/a</span>`;
  return `<span class="chip" style="background:${RISK_COLORS[band] || "var(--slate)"}">${esc(band)}</span>`;
}

function pdFmt(p) { return p == null ? "—" : Number(p).toFixed(2) + "%"; }

function field(id, label, inner) {
  return `<div class="field"><label for="${id}">${esc(label)} ${tip(id)}</label>${inner}</div>`;
}

function numInput(id, placeholder, step) {
  return field(id, labelFor(id),
    `<input id="${id}" type="number" step="${step || "any"}" placeholder="${esc(placeholder || "leave blank if unavailable")}">`);
}

function labelFor(id) {
  const labels = {
    applicant_name: "Applicant name", product: "Product / scheme",
    requested_amount: "Requested amount (RM)", tenure_months: "Tenure (months)",
    is_msme: "Within MSME scope", fraud_flag: "Fraud / integrity flag",
    data_recency_days: "Data recency (days)",
    consent_bureau_pull: "Consent: bureau pull", consent_alternative_data: "Consent: alternative data",
    consent_rescoring: "Consent: re-scoring",
    mia2_count: "MIA 2 count", state: "State",
    avg_credit_amount_percent: "Average Credit Amount %", constitution: "Constitution",
    avg_low_balance_percent: "Average Low Balance %", drc: "Debt Repayment Capacity",
    state_group: "State (FS model grouping)", number_of_directors: "Number of directors",
    avg_acid_test_ratio: "Average acid-test ratio", fixed_asset_turnover_sd: "Fixed-asset turnover SD",
    annual_sales_turnover: "Annual sales turnover (RM)", avg_retained_profit_loss: "Avg retained profit/loss (RM)",
    bureau_hit_status: "Bureau hit status", bureau_risk_band: "Bureau risk band",
    bureau_severe_adverse: "Severe adverse record", bureau_match_confidence: "Entity-match confidence",
  };
  return labels[id] || id;
}

function selectInput(id, options, allowBlank) {
  const opts = (allowBlank ? `<option value="">— not provided —</option>` : "") +
    options.map(o => `<option value="${esc(o.v != null ? o.v : o)}">${esc(o.l || o)}</option>`).join("");
  return field(id, labelFor(id), `<select id="${id}">${opts}</select>`);
}

/* ---------- router ---------- */

const view = document.getElementById("view");

const routes = {
  demo: renderDemo,
  assess: renderAssess,
  decisions: renderDecisions,
  decision: renderDecision,
  reviews: renderReviews,
  registry: renderRegistry,
  programmes: renderProgrammes,
  economics: renderGuaranteeEconomics,
  variables: renderVariables,
  config: renderConfig,
  scheme: renderSchemeSettings,
  learning: renderLearning,
};

/* ---------- context-sensitive help drawer (SDD 9.2.4) ---------- */

// Fallback map for routes whose screen does not render a purpose banner.
const ROUTE_HELP = {
  demo: { anchor: "guide-demo", title: "Demonstration mode" },
  assess: { anchor: "guide-assess", title: "New assessment" },
  decisions: { anchor: "guide-decisions", title: "Decision register" },
  decision: { anchor: "guide-decision", title: "Reading a decision" },
  reviews: { anchor: "guide-review", title: "Human review & escalation" },
  registry: { anchor: "guide-models", title: "Model registry" },
  programmes: { anchor: "guide-programmes", title: "Programmes, partners & risk controls" },
  economics: { anchor: "guide-economics", title: "Guarantee economics (approved Journey 1)" },
  variables: { anchor: "guide-variables", title: "Variable dictionary" },
  config: { anchor: "guide-config", title: "Decision & cutoff configuration" },
  scheme: { anchor: "guide-scheme", title: "Scheme settings (governed)" },
  learning: { anchor: "guide-learning", title: "Learning resources" },
};

function openHelp(anchor, title) {
  const a = anchor || "guide-top";
  const frame = document.getElementById("help-frame");
  // Re-apply the anchor once the guide has loaded so the iframe reliably
  // scrolls to the right section (initial-load hash scrolling is flaky).
  frame.onload = function () {
    try {
      const doc = frame.contentDocument;
      const target = doc && doc.getElementById(a);
      if (target) target.scrollIntoView();
    } catch (e) { /* same-origin expected; ignore if blocked */ }
  };
  frame.src = "user-guide.html#" + a;
  document.getElementById("help-open-full").href = "user-guide.html#" + a;
  document.getElementById("help-pdf").href = "imSME_MicroFlex_User_Guide_A4.pdf";
  document.getElementById("help-drawer-title").textContent = title || "User Guide";
  document.getElementById("help-drawer").hidden = false;
  document.getElementById("help-overlay").hidden = false;
}

function openQuickStart() {
  const frame = document.getElementById("help-frame");
  frame.onload = null;
  frame.src = "quickstart.html";
  document.getElementById("help-open-full").href = "quickstart.html";
  document.getElementById("help-pdf").href = "imSME_MicroFlex_Quick_Start.pdf";
  document.getElementById("help-drawer-title").textContent = "Quick Start";
  document.getElementById("help-drawer").hidden = false;
  document.getElementById("help-overlay").hidden = false;
}

function closeHelp() {
  document.getElementById("help-drawer").hidden = true;
  document.getElementById("help-overlay").hidden = true;
}

function currentRouteHelp() {
  const name = (location.hash.replace(/^#\//, "") || "assess").split("/")[0];
  return ROUTE_HELP[name] || { anchor: "guide-top", title: "User Guide" };
}

function setEnv(env, opts) {
  ENV = env === "test" ? "test" : "live";
  document.body.setAttribute("data-env", ENV);
  refreshPosture();
  if (!opts || !opts.silent) route();
}

async function refreshPosture() {
  const chip = document.getElementById("posture-chip");
  if (!chip) return;
  try {
    const p = await api("/v1/posture");
    const enforced = p.enforcement_mode === "enforced";
    chip.className = "posture-chip " + (enforced ? "enforced" : "advisory");
    chip.textContent = enforced ? "ENFORCED" : "ADVISORY · decision-support";
    chip.title = p.summary || "Go-live posture";
  } catch (e) { chip.textContent = ""; }
}

async function route() {
  const hash = location.hash.replace(/^#\//, "") || "assess";
  const [name, arg] = hash.split("/");
  // Demonstration mode is the TEST environment; entering it switches in.
  if (name === "demo" && ENV !== "test") { setEnv("test", { silent: true }); }
  document.querySelectorAll("nav a").forEach(a =>
    a.classList.toggle("active", a.dataset.route === name ||
      (name === "decision" && a.dataset.route === "decisions")));
  if (typeof syncMobNav === "function") syncMobNav();
  if (typeof applyMosaicBrand === "function") applyMosaicBrand(name);
  view.innerHTML = `<p class="muted">Loading…</p>`;
  try {
    await (routes[name] || renderAssess)(arg);
  } catch (e) {
    view.innerHTML = `<div class="warn">Error: ${esc(e.message)}</div>`;
  }
  refreshBadge();
}

async function refreshBadge() {
  try {
    const d = await api("/v1/reviews?status=pending");
    const b = document.getElementById("review-badge");
    b.hidden = d.reviews.length === 0;
    b.textContent = d.reviews.length;
  } catch (e) {}
}

/* ---------- screen: Learning resources (v0.16.0) ---------- */

let learningAdmin = false;

const LR_TYPES = ["Web", "PDF", "DOCX", "PPTX", "XLSX", "HTML", "Video", "Audio", "Markdown", "Text", "Image", "Link", "File"];

function lrSize(it) {
  return `<span class="chip">${esc(it.file_type)}</span> <span class="muted">${esc(it.size_label)}</span>`;
}

function lrItemRow(it, segIdx, itemIdx, lastIdx) {
  const adminCtl = learningAdmin ? `
    <div class="lr-admin">
      <button class="btn-mini" data-move="up" data-id="${it.id}" ${itemIdx === 0 ? "disabled" : ""} title="Move up">▲</button>
      <button class="btn-mini" data-move="down" data-id="${it.id}" ${itemIdx === lastIdx ? "disabled" : ""} title="Move down">▼</button>
      <button class="btn-mini" data-edit="${it.id}" title="Edit">✎ Edit</button>
      <button class="btn-mini danger" data-del="${it.id}" data-title="${esc(it.title)}" title="Remove">✕</button>
    </div>` : "";
  return `<div class="lr-item" id="lr-row-${it.id}">
    <div class="lr-main">
      <a href="#" class="lr-open" data-url="${esc(it.view_url || "")}" data-inline="${it.inline ? 1 : 0}"
         data-title="${esc(it.title)}">${esc(it.title)}</a>
      <div class="lr-meta">${lrSize(it)}</div>
    </div>
    <p class="lr-sum">${esc(it.summary) || "<span class='muted'>No summary.</span>"}</p>
    ${adminCtl}
    <div class="lr-edit" id="lr-edit-${it.id}" hidden></div>
  </div>`;
}

function lrEditForm(it) {
  const seg = `<input class="lr-f" data-f="segment" value="${esc(it.segment)}" list="lr-seglist">`;
  const urlRow = it.kind !== "upload" ? `<label>URL<input class="lr-f" data-f="url" value="${esc(it.view_url || "")}"></label>` : "";
  const typeOpts = LR_TYPES.map(t => `<option ${t === it.file_type ? "selected" : ""}>${t}</option>`).join("");
  return `<div class="card lr-editcard">
    <label>Title<input class="lr-f" data-f="title" value="${esc(it.title)}"></label>
    <label>Two-line summary<textarea class="lr-f" data-f="summary" maxlength="240" rows="2">${esc(it.summary)}</textarea></label>
    <div class="grid cols-2">
      <label>Segment${seg}</label>
      <label>File type<select class="lr-f" data-f="file_type">${typeOpts}</select></label>
    </div>
    ${urlRow}
    <div style="margin-top:8px"><button class="btn" data-save="${it.id}">Save</button>
      <button class="btn ghost" data-cancel="${it.id}">Cancel</button></div>
  </div>`;
}

function lrAdminPanel(data) {
  const segs = (data.segment_order || []).map(s => `<option value="${esc(s)}"></option>`).join("");
  return `<div class="card lr-addcard">
    <h2>➕ Add a resource</h2>
    <div class="grid cols-2">
      <label>Type
        <select id="lr-add-kind">
          <option value="link">Web link (e.g. NotebookLM)</option>
          <option value="upload">Upload a file</option>
        </select></label>
      <label>Segment
        <input id="lr-add-seg" list="lr-seglist" placeholder="existing or new segment"></label>
    </div>
    <label>Title<input id="lr-add-title" placeholder="Resource title"></label>
    <label>Two-line summary<textarea id="lr-add-sum" maxlength="240" rows="2" placeholder="A short, two-line description."></textarea></label>
    <div id="lr-add-link-row"><label>URL<input id="lr-add-url" placeholder="https://…"></label></div>
    <div id="lr-add-file-row" hidden><label>File<input type="file" id="lr-add-file"></label>
      <p class="muted" style="font-size:12px">Stored in the library and served for in-browser viewing. Max 25 MB. Type and size are detected automatically.</p></div>
    <div style="margin-top:8px"><button class="btn" id="lr-add-btn">Add to library</button>
      <span id="lr-add-msg" class="muted"></span></div>
    <datalist id="lr-seglist">${segs}</datalist>
  </div>`;
}

async function renderLearning() {
  const data = await api("/v1/learning");
  const segs = data.segments.map((seg, si) => `
    <div class="card">
      <h2>${esc(seg.name)}</h2>
      <div class="lr-list">
        ${seg.items.map((it, ii) => lrItemRow(it, si, ii, seg.items.length - 1)).join("")}
      </div>
    </div>`).join("") || `<div class="card muted">The library is empty.</div>`;
  view.innerHTML = `
    <div class="purpose-banner">
      <h1>Learning</h1>
      <p>A structured library of reference material for the MicroFlex app and its statistical &amp;
      credit-decisioning foundations. Click any item to view it in your browser.</p>
      <button class="help-link" id="lr-admin-toggle">${learningAdmin ? "✓ Admin mode — on" : "✎ Admin mode"}</button>
    </div>
    ${learningAdmin ? lrAdminPanel(data) : ""}
    ${segs}`;
  lrWire(data);
}

function lrWire(data) {
  document.getElementById("lr-admin-toggle").onclick = () => { learningAdmin = !learningAdmin; renderLearning(); };

  view.querySelectorAll(".lr-open").forEach(a => a.addEventListener("click", e => {
    e.preventDefault();
    lrOpen(a.dataset.url, a.dataset.inline === "1", a.dataset.title);
  }));

  if (!learningAdmin) return;

  view.querySelectorAll("[data-move]").forEach(b => b.addEventListener("click", async () => {
    await api(`/v1/learning/${b.dataset.id}/move`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ direction: b.dataset.move }) });
    renderLearning();
  }));
  view.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    if (!confirm(`Remove “${b.dataset.title}” from the library?`)) return;
    await api(`/v1/learning/${b.dataset.del}`, { method: "DELETE" });
    renderLearning();
  }));
  view.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => {
    const id = b.dataset.edit;
    const seg = data.segments.find(s => s.items.some(x => x.id === id));
    const it = seg.items.find(x => x.id === id);
    it.kind = it.kind || (it.view_url && it.view_url.startsWith("/v1/learning") ? "upload" : "external");
    const box = document.getElementById(`lr-edit-${id}`);
    box.hidden = !box.hidden;
    box.innerHTML = box.hidden ? "" : lrEditForm(it);
    if (box.hidden) return;
    box.querySelector("[data-save]").onclick = async () => {
      const payload = {};
      box.querySelectorAll(".lr-f").forEach(f => payload[f.dataset.f] = f.value);
      try {
        await api(`/v1/learning/${id}`, { method: "PUT",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        toast("Updated"); renderLearning();
      } catch (e) { alert(e.message); }
    };
    box.querySelector("[data-cancel]").onclick = () => { box.hidden = true; box.innerHTML = ""; };
  }));

  // Add panel
  const kind = document.getElementById("lr-add-kind");
  if (kind) {
    const sync = () => {
      document.getElementById("lr-add-link-row").hidden = kind.value !== "link";
      document.getElementById("lr-add-file-row").hidden = kind.value !== "upload";
    };
    kind.onchange = sync; sync();
    document.getElementById("lr-add-btn").onclick = lrAdd;
  }
}

async function lrAdd() {
  const msg = document.getElementById("lr-add-msg");
  const kind = document.getElementById("lr-add-kind").value;
  const segment = document.getElementById("lr-add-seg").value.trim() || "General";
  const title = document.getElementById("lr-add-title").value.trim();
  const summary = document.getElementById("lr-add-sum").value.trim();
  if (!title) { msg.textContent = "Title is required."; return; }
  try {
    if (kind === "link") {
      const url = document.getElementById("lr-add-url").value.trim();
      if (!url) { msg.textContent = "A URL is required."; return; }
      await api("/v1/learning", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segment, title, summary, url, file_type: "Web" }) });
    } else {
      const file = document.getElementById("lr-add-file").files[0];
      if (!file) { msg.textContent = "Choose a file."; return; }
      msg.textContent = "Uploading…";
      const content_b64 = await new Promise((res, rej) => {
        const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej;
        r.readAsDataURL(file);
      });
      await api("/v1/learning/upload", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ segment, title, summary, filename: file.name, content_b64 }) });
    }
    toast("Added to library"); renderLearning();
  } catch (e) { msg.textContent = e.message; }
}

function lrOpen(url, inline, title) {
  if (!url) return;
  const sameOrigin = url.startsWith("/");
  if (!(inline && sameOrigin)) { window.open(url, "_blank", "noopener"); return; }
  const old = document.getElementById("lr-modal"); if (old) old.remove();
  const ov = el(`<div id="lr-modal" class="lr-modal">
    <div class="lr-modal-card">
      <div class="lr-modal-bar">
        <span class="lr-modal-title">${esc(title)}</span>
        <span class="lr-modal-actions">
          <a href="${esc(url)}" target="_blank" rel="noopener">↗ open in new tab</a>
          <button id="lr-modal-x" title="Close">✕</button>
        </span>
      </div>
      <iframe src="${esc(url)}" title="${esc(title)}"></iframe>
    </div></div>`);
  document.body.appendChild(ov);
  document.getElementById("lr-modal-x").onclick = () => ov.remove();
  ov.addEventListener("click", e => { if (e.target === ov) ov.remove(); });
}

/* ---------- screen: new assessment (guided stepper) ---------- */

const SAMPLE = {
  applicant_name: "ABC Trading Sdn Bhd",
  product: "Digital Guarantee / imSME Referral",
  requested_amount: 250000, tenure_months: 60,
  mia2_count: 3, state: "wilayah_persekutuan", avg_credit_amount_percent: 55,
  constitution: "sole_proprietor", avg_low_balance_percent: 300, drc: 0.7,
  number_of_directors: 2, avg_acid_test_ratio: 1.1, fixed_asset_turnover_sd: 2.4,
  annual_sales_turnover: 2400000, avg_retained_profit_loss: 180000,
  bureau_hit_status: "hit", bureau_risk_band: "Low", bureau_match_confidence: 95,
};

let assessState = { step: 0, data: {} };

function renderAssess() {
  const steps = ["Applicant & facility", "Bank statement data", "Financial statement data",
                 "Bureau & consent", "Review & submit"];
  const s = assessState.step;
  const d = assessState.data;

  const stepInstructions = [
    "Step 1 of 5: identify the applicant and the requested facility. The fraud and eligibility gate runs on these fields before any model.",
    "Step 2 of 5: enter the six Bank Statement model variables. Leave a field blank if the source data is unavailable — the approved missing-value bin will apply.",
    "Step 3 of 5: enter the six Financial Statement model variables. If no financial statement exists, leave all blank and the engine runs on the bank model only.",
    "Step 4 of 5: record the bureau result and the consents captured. A bureau no-hit never counts against the applicant.",
    "Step 5 of 5: review what will be submitted. The engine returns a guarantee decision with full lineage.",
  ];

  const stepBody = [
    () => `
      ${field("applicant_name", labelFor("applicant_name"), `<input id="applicant_name" value="${esc(d.applicant_name || "")}">`)}
      ${field("product", labelFor("product"), `<input id="product" value="${esc(d.product || "Digital Guarantee / imSME Referral")}">`)}
      <div class="grid cols-2">
        ${numInput("requested_amount", "e.g. 250000")}
        ${numInput("tenure_months", "e.g. 60", "1")}
      </div>
      <div class="grid cols-2">
        ${selectInput("is_msme", [{v:"true",l:"Yes — within MSME scope"},{v:"false",l:"No — outside scope (hard stop)"}])}
        ${selectInput("fraud_flag", [{v:"false",l:"No fraud flag"},{v:"true",l:"Fraud / integrity flag raised (hard stop)"}])}
      </div>
      ${numInput("data_recency_days", "age of newest source data, e.g. 14", "1")}`,
    () => `
      <div class="grid cols-2">
        ${numInput("mia2_count", "count, e.g. 0", "1")}
        ${selectInput("state", STATES.map(x => ({v:x, l:x.replace(/_/g," ")})), true)}
        ${numInput("avg_credit_amount_percent", "e.g. 12.5")}
        ${selectInput("constitution", CONSTITUTIONS.map(x => ({v:x, l:x.replace(/_/g," ")})), true)}
        ${numInput("avg_low_balance_percent", "e.g. 120")}
        ${numInput("drc", "e.g. 1.8")}
      </div>`,
    () => `
      <div class="grid cols-2">
        ${selectInput("state_group", STATES.map(x => ({v:x, l:x.replace(/_/g," ")})), true)}
        ${numInput("number_of_directors", "e.g. 2", "1")}
        ${numInput("avg_acid_test_ratio", "e.g. 0.9")}
        ${numInput("fixed_asset_turnover_sd", "e.g. 2.5")}
        ${numInput("annual_sales_turnover", "e.g. 2400000")}
        ${numInput("avg_retained_profit_loss", "e.g. 180000")}
      </div>`,
    () => `
      <div class="grid cols-2">
        ${selectInput("bureau_hit_status", [{v:"",l:"— bureau not retrieved —"},{v:"hit",l:"Hit — record found"},{v:"thin_file",l:"Thin file"},{v:"no_hit",l:"No hit"}])}
        ${selectInput("bureau_risk_band", [{v:"",l:"—"},"Low","Low-Medium","Medium","Medium-High","High"])}
        ${selectInput("bureau_severe_adverse", [{v:"false",l:"No severe adverse record"},{v:"true",l:"Severe unresolved adverse record"}])}
        ${numInput("bureau_match_confidence", "0–100, e.g. 95", "1")}
      </div>
      <h3>Consent captured ${tip("consent_bureau_pull")}</h3>
      <div class="grid cols-3">
        ${selectInput("consent_bureau_pull", [{v:"",l:"not captured"},{v:"true",l:"granted"},{v:"false",l:"declined"}])}
        ${selectInput("consent_alternative_data", [{v:"",l:"not captured"},{v:"true",l:"granted"},{v:"false",l:"declined"}])}
        ${selectInput("consent_rescoring", [{v:"",l:"not captured"},{v:"true",l:"granted"},{v:"false",l:"declined"}])}
      </div>`,
    () => `
      <p class="step-instruction">This submission will run the gate, the applicable PD models, the bureau signal, the active decision model (DM_v1.0) and cutoff model (CM_v1.0), and write the full lineage to the audit store.</p>
      <pre class="payload">${esc(JSON.stringify(buildPayload(), null, 2))}</pre>
      <div class="ok-note">Submitting records the assessment permanently. Automated rejection is disabled at launch: a reject-candidate result routes to human review.</div>`,
  ];

  view.innerHTML = `
    ${banner("assess")}
    <div class="card">
      <div class="stepper">
        ${steps.map((t, i) => `<div class="step ${i === s ? "current" : i < s ? "done" : ""}" data-step="${i}">
          <span class="n">${i < s ? "✓" : i + 1}</span>${esc(t)}</div>`).join("")}
      </div>
      <p class="step-instruction">${esc(stepInstructions[s])}</p>
      <form id="step-form">${stepBody[s]()}</form>
      <div class="actions">
        <button class="btn secondary" id="btn-sample" type="button">Load worked sample (Screen A)</button>
        <span style="flex:1"></span>
        ${s > 0 ? `<button class="btn secondary" id="btn-back" type="button">Back</button>` : ""}
        ${s < 4 ? `<button class="btn" id="btn-next" type="button">Validate and continue</button>`
                : `<button class="btn" id="btn-submit" type="button">Submit for decision</button>`}
      </div>
    </div>`;

  // restore values
  Object.entries(d).forEach(([k, v]) => {
    const inp = document.getElementById(k);
    if (inp != null && v != null) inp.value = v;
  });

  document.querySelectorAll(".step").forEach(elm =>
    elm.addEventListener("click", () => { captureStep(); assessState.step = +elm.dataset.step; renderAssess(); }));
  document.getElementById("btn-sample").addEventListener("click", () => {
    assessState.data = Object.assign({}, SAMPLE, { state_group: SAMPLE.state, is_msme: "true", fraud_flag: "false" });
    toast("Worked sample loaded (Ref. A.4.1 inputs)");
    renderAssess();
  });
  const back = document.getElementById("btn-back");
  if (back) back.addEventListener("click", () => { captureStep(); assessState.step--; renderAssess(); });
  const next = document.getElementById("btn-next");
  if (next) next.addEventListener("click", () => {
    captureStep();
    if (assessState.step === 0) {
      if (!assessState.data.applicant_name) { toast("Applicant name is required"); return; }
      const amt = parseFloat(assessState.data.requested_amount);
      if (!(amt > 0)) { toast("Requested amount must be positive"); return; }
    }
    assessState.step++; renderAssess();
  });
  const submit = document.getElementById("btn-submit");
  if (submit) submit.addEventListener("click", submitAssessment);
}

function captureStep() {
  document.querySelectorAll("#step-form input, #step-form select").forEach(inp => {
    assessState.data[inp.id] = inp.value === "" ? null : inp.value;
  });
}

function buildPayload() {
  const d = assessState.data;
  const num = v => (v == null || v === "" ? null : parseFloat(v));
  const boolOrNull = v => (v == null || v === "" ? null : v === "true");
  const bankKeys = ["mia2_count","avg_credit_amount_percent","avg_low_balance_percent","drc"];
  const finKeys = ["number_of_directors","avg_acid_test_ratio","fixed_asset_turnover_sd",
                   "annual_sales_turnover","avg_retained_profit_loss"];
  const bank = { state: d.state || null, constitution: d.constitution || null };
  bankKeys.forEach(k => bank[k] = num(d[k]));
  const fin = { state_group: d.state_group || null };
  finKeys.forEach(k => fin[k] = num(d[k]));
  const bankEmpty = Object.values(bank).every(v => v == null);
  const finEmpty = Object.values(fin).every(v => v == null);
  return {
    applicant_name: d.applicant_name || "",
    product: d.product || "Digital Guarantee / imSME Referral",
    requested_amount: num(d.requested_amount),
    tenure_months: d.tenure_months ? parseInt(d.tenure_months, 10) : null,
    is_msme: d.is_msme !== "false",
    fraud_flag: d.fraud_flag === "true",
    data_recency_days: d.data_recency_days ? parseInt(d.data_recency_days, 10) : null,
    consent: {
      bureau_pull: boolOrNull(d.consent_bureau_pull),
      alternative_data: boolOrNull(d.consent_alternative_data),
      rescoring: boolOrNull(d.consent_rescoring),
    },
    bank_inputs: bankEmpty ? null : bank,
    financial_inputs: finEmpty ? null : fin,
    bureau: d.bureau_hit_status ? {
      hit_status: d.bureau_hit_status,
      risk_band: d.bureau_risk_band || null,
      severe_adverse: d.bureau_severe_adverse === "true",
      match_confidence: num(d.bureau_match_confidence) == null ? 100 : num(d.bureau_match_confidence),
    } : null,
  };
}

async function submitAssessment() {
  captureStep();
  try {
    const result = await api("/v1/assessments", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(buildPayload()),
    });
    assessState = { step: 0, data: {} };
    toast(`Decision: ${result.outcome} — ${result.application_id}`);
    location.hash = `#/decision/${result.application_id}`;
  } catch (e) {
    toast("Submission failed: " + e.message);
  }
}

/* ---------- screen: decision register ---------- */

const JOURNEY = {
  guarantee_eligible: { label: "Journey 1", color: "var(--risk-low)" },
  route_out: { label: "Journey 2", color: "#9B4DCA" },
  refer: { label: "Refer", color: "var(--cgc-orange)" },
};

async function renderDecisions() {
  const data = await api("/v1/assessments");
  const rows = data.assessments;
  let summary = null;
  try { summary = await api("/v1/routing/summary"); } catch (e) { /* optional */ }
  const counts = rows.reduce((m, r) => { m[r.outcome] = (m[r.outcome] || 0) + 1; return m; }, {});
  const parts = ["Accept", "Refer", "Reject"].filter(o => counts[o])
    .map(o => ({ label: o, value: counts[o], color: OUTCOME_COLORS[o] || "var(--slate)" }));
  const mixCard = rows.length ? `
    <div class="card"><h2>Outcome mix <span class="muted" style="font-weight:400">(${rows.length} decision${rows.length === 1 ? "" : "s"})</span></h2>
      <div style="display:flex;align-items:center;gap:16px">
        ${Charts.donut(parts, String(rows.length), "total")}
        <div style="font-size:12px;color:var(--slate);line-height:1.9">
          ${parts.map(p => `<div><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${p.color}"></span>
            ${esc(p.label)} ${p.value} (${Math.round(p.value / rows.length * 100)}%)</div>`).join("")}
        </div>
      </div>
      ${htr("outcome_donut")}
    </div>` : "";
  const routingCard = (summary && summary.total) ? `
    <div class="card"><h2>Guarantee routing <span class="muted" style="font-weight:400">(${summary.guarantee_eligible} of ${summary.total} guarantee-eligible)</span></h2>
      <div style="display:flex;gap:28px;flex-wrap:wrap;align-items:flex-start">
        ${Charts.donut([
          { label: "Journey 1", value: summary.guarantee_eligible, color: "var(--risk-low)" },
          { label: "Journey 2", value: summary.route_out, color: "#9B4DCA" },
          { label: "Refer", value: summary.refer, color: "var(--cgc-orange)" }], String(summary.total), "cases")}
        <div style="font-size:12px;line-height:1.9">
          <div><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:var(--risk-low)"></span> Journey 1 (guarantee) ${summary.guarantee_eligible}</div>
          <div><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:#9B4DCA"></span> Journey 2 (route-out) ${summary.route_out}</div>
          <div><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:var(--cgc-orange)"></span> Refer ${summary.refer}</div>
        </div>
        <div><div class="muted" style="margin-bottom:4px"><strong>By scheme (programme)</strong></div>
          ${summary.by_programme.length ? summary.by_programme.map(p => `<div style="font-size:12px">${esc(p.name)} — <strong>${p.count}</strong></div>`).join("") : '<div class="muted">—</div>'}</div>
        <div><div class="muted" style="margin-bottom:4px"><strong>By financial institution (Journey 1)</strong></div>
          ${summary.by_partner.length ? summary.by_partner.map(p => `<div style="font-size:12px">${esc(p.name)} — <strong>${p.count}</strong></div>`).join("") : '<div class="muted">—</div>'}</div>
      </div>${htr("routing_donut")}</div>` : "";
  view.innerHTML = `
    ${banner("decisions")}
    ${mixCard}
    ${routingCard}
    <div class="card">
      ${rows.length === 0 ? `<div class="empty">No assessments yet — run one from <a href="#/assess">New assessment</a>.</div>` : `
      <div style="margin-bottom:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <input id="dec-search" type="search" placeholder="🔎 Search applicant, ID, scheme or financial institution…"
          style="flex:1;min-width:260px;padding:8px 11px;border:1px solid var(--line);border-radius:7px;font:inherit">
        <select id="dec-journey" style="padding:8px 11px;border:1px solid var(--line);border-radius:7px;font:inherit">
          <option value="">All journeys</option>
          <option value="guarantee_eligible">Journey 1 — guarantee</option>
          <option value="route_out">Journey 2 — route-out</option>
          <option value="refer">Refer</option>
        </select></div>
      <table>
        <thead><tr>
          <th>Application</th><th>Applicant</th><th>Outcome ${tip("outcome")}</th>
          <th class="num">Combined PD ${tip("combined_pd")}</th>
          <th>Risk band ${tip("risk_band")}</th>
          <th>Routing → scheme · FI ${tip("guarantee_offer")}</th>
          <th>When</th><th>Report</th>
        </tr></thead>
        <tbody>
        ${rows.map(r => {
          const rt = r.routing || {};
          const j = JOURNEY[rt.status] || { label: "—", color: "var(--slate)" };
          const fis = (rt.partners && rt.partners.length ? rt.partners : (rt.route_out || []));
          const fiText = fis.length ? fis.join(", ") : "—";
          const searchKey = ((r.application_id || "") + " " + (r.applicant_name || "") + " " +
            (rt.programme || "") + " " + fis.join(" ") + " " + j.label).toLowerCase();
          return `<tr class="click" data-id="${esc(r.application_id)}" data-journey="${esc(rt.status || "")}"
              data-search="${esc(searchKey)}">
            <td class="mono">${esc(r.application_id)}</td>
            <td>${esc(r.applicant_name)}</td>
            <td><span class="chip" style="background:${OUTCOME_COLORS[r.outcome] || "var(--slate)"}">${esc(r.outcome)}</span></td>
            <td class="num">${pdFmt(r.combined_pd_percent)}</td>
            <td>${riskChip(r.risk_band)}</td>
            <td><span class="chip" style="background:${j.color}">${j.label}</span>
              <div class="muted" style="font-size:11px;margin-top:2px">${esc(rt.programme || "—")}${fis.length ? " → " + esc(fiText) : ""}</div></td>
            <td class="muted">${esc((r.calculation_timestamp || "").slice(0, 19).replace("T", " "))}</td>
            <td><a class="lr-report" href="/v1/assessments/${encodeURIComponent(r.application_id)}/credit-report.docx?env=${ENV}"
               download title="Download the Word credit report">⬇ Word</a></td>
          </tr>`;
        }).join("")}
        </tbody>
      </table>`}
    </div>`;
  document.querySelectorAll("tr.click").forEach(tr =>
    tr.addEventListener("click", () => location.hash = `#/decision/${tr.dataset.id}`));
  document.querySelectorAll("a.lr-report").forEach(a =>
    a.addEventListener("click", e => e.stopPropagation()));
  const search = document.getElementById("dec-search");
  const journeySel = document.getElementById("dec-journey");
  const applyFilter = () => {
    const q = (search ? search.value : "").trim().toLowerCase();
    const j = journeySel ? journeySel.value : "";
    document.querySelectorAll("tr.click").forEach(tr => {
      const okText = !q || tr.dataset.search.includes(q);
      const okJourney = !j || tr.dataset.journey === j;
      tr.hidden = !(okText && okJourney);
    });
  };
  if (search) search.addEventListener("input", applyFilter);
  if (journeySel) journeySel.addEventListener("change", applyFilter);
}

/* ---------- screen: decision view ---------- */

/* Build a log-odds waterfall for one model (v0.15.0). With opts.top, keeps the
   k largest-magnitude drivers and buckets the rest as "Other" (endpoint is
   unchanged — addition commutes). baseline = logit − Σ contributions. */
function _modelWaterfall(m, opts) {
  opts = opts || {};
  const contribs = (m.variables || []).filter(v => v.contribution != null);
  if (!contribs.length || m.logit_score == null) return "";
  const sum = contribs.reduce((s, v) => s + v.contribution, 0);
  const baseline = m.logit_score - sum;
  let steps = contribs.map(v => ({ label: v.name, value: v.contribution }));
  if (opts.top && steps.length > opts.top + 1) {
    const sorted = [...steps].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));
    const rest = sorted.slice(opts.top);
    steps = sorted.slice(0, opts.top);
    steps.push({ label: "Other " + rest.length + " factors", value: rest.reduce((s, v) => s + v.value, 0) });
  }
  const startPct = 100 / (1 + Math.exp(-baseline));
  const endPct = m.raw_pd_percent != null ? m.raw_pd_percent : m.pd_percent;
  return Charts.waterfall(baseline, steps, {
    startPct, endPct, totalLabel: "Score → raw PD",
    title: m.model_name + " — score contributions",
    aria: m.model_name + " score contributions in log-odds, baseline PD " + startPct.toFixed(1) +
          " percent to model raw PD " + Number(endPct).toFixed(1) + " percent.",
  });
}

/* EC status-board items + the dial markers/verdict from the guarantee block. */
function _ecBoardItems(elig) {
  return (elig.checks || []).map(c => ({
    label: c.criterion, status: c.result, detail: c.detail,
    binding: c.result === "FAIL" && c.critical !== false,
  }));
}
function _dialFor(g) {
  const dt = g.decision_thresholds || {};
  const basePd = g.base_pd_percent;
  const edges = (dt.risk_band_edges_pd || []).map(e => e * 100);
  const nearestEdge = (edges.length && basePd != null)
    ? edges.reduce((a, b) => Math.abs(b - basePd) < Math.abs(a - basePd) ? b : a) : null;
  const markers = [];
  if (g.eligible_pd_ceiling != null) markers.push({ label: "ceiling", value: g.eligible_pd_ceiling * 100, color: "var(--ink-navy)" });
  if (dt.accept_refer_cutoff_pd != null) markers.push({ label: "accept/refer", value: dt.accept_refer_cutoff_pd * 100, color: "var(--cgc-blue)" });
  if (nearestEdge != null) markers.push({ label: "band edge", value: nearestEdge, color: "var(--slate)" });
  let verdict = "";
  if (basePd != null) {
    const parts = [];
    if (g.eligible_pd_ceiling != null) {
      const d = g.eligible_pd_ceiling * 100 - basePd;
      parts.push(d >= 0 ? d.toFixed(1) + " pp below ceiling" : Math.abs(d).toFixed(1) + " pp above ceiling");
    }
    if (nearestEdge != null) parts.push(Math.abs(nearestEdge - basePd).toFixed(1) + " pp from nearest band edge");
    const dists = [
      g.eligible_pd_ceiling != null ? Math.abs(g.eligible_pd_ceiling * 100 - basePd) : Infinity,
      nearestEdge != null ? Math.abs(nearestEdge - basePd) : Infinity,
      dt.accept_refer_cutoff_pd != null ? Math.abs(dt.accept_refer_cutoff_pd * 100 - basePd) : Infinity,
    ];
    const margin = Math.min(...dists);
    const call = margin <= 1.5 ? "marginal — worth a manual look"
      : margin <= 3 ? "near a threshold" : "comfortably clear of thresholds";
    verdict = parts.join(" · ") + " → <strong>" + call + "</strong>";
  }
  // Verdict rendered as an HTML caption (wraps) rather than baked into the SVG.
  return Charts.thresholdDial(basePd, markers, { aria: "Base PD against ceiling, accept/refer cutoff and nearest band edge." +
      (verdict ? " " + verdict.replace(/<[^>]+>/g, "") : "") }) +
    (verdict ? `<div class="muted" style="margin-top:2px;font-size:12px">${verdict}</div>` : "");
}

function guaranteeSection(r) {
  const g = r.guarantee;
  if (!g) return "";
  const colors = { guarantee_eligible: "#0F7A4F", refer: "#B7791F", route_out: "#9B4DCA" };
  const badge = { guarantee_eligible: "GUARANTEE-ELIGIBLE", refer: "REFER", route_out: "ROUTE OUT (non-guarantee)" };
  const partners = (g.routed_partners || []).map(p =>
    `<span class="chip">${esc(p.name)} <span class="muted">(PD ≤ ${Math.round(p.pd_max * 100)}%)</span></span>`).join(" ");
  const routeOut = (g.route_out_options || []).map(p => `<span class="chip">${esc(p.name)}</span>`).join(" ");
  const elig = r.eligibility;
  const ecChips = elig ? (elig.checks || []).map(c => {
    const col = c.result === "PASS" ? "#0F7A4F" : c.result === "FAIL" ? "#C0392B" : "#94A3B8";
    return `<span class="chip" title="${esc(c.detail || "")}" style="border-color:${col};color:${col}">${esc(c.criterion)}: ${c.result === "NOT_ASSESSED" ? "n/a" : c.result}</span>`;
  }).join(" ") : "";
  return `
  <div class="card" style="border-left:6px solid ${colors[g.status] || "var(--slate)"}">
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <h2 style="margin:0">Guarantee &amp; routing</h2>
      <span class="env-badge" style="background:${colors[g.status] || "var(--slate)"}">${badge[g.status] || esc(g.status)}</span>
      <span class="muted">${esc(g.journey || "")}</span>
    </div>
    <div style="margin-top:12px">${Charts.bandGauge(g.base_pd_percent, g.eligible_pd_ceiling == null ? null : g.eligible_pd_ceiling * 100)}</div>
    ${htr("band_gauge")}
    <div style="margin-top:6px"><div class="muted" style="margin-bottom:2px">Distance to thresholds ${tip ? "" : ""}</div>${_dialFor(g)}</div>
    ${htr("threshold_dial")}
    <div class="grid cols-2" style="margin-top:10px">
      <table>
        <tr><td>Base PD ${tip ? "" : ""}</td><td><strong>${g.base_pd_percent == null ? "—" : g.base_pd_percent + "%"}</strong>
          <span class="muted">(${esc(g.base_pd_source || "")})</span></td></tr>
        <tr><td>Shadow PD</td><td>${g.shadow_pd_percent == null ? "—" : g.shadow_pd_percent + "%"}
          <span class="muted">(${esc(g.shadow_pd_source || "")})</span></td></tr>
        <tr><td>Eligible-PD ceiling</td><td>${g.eligible_pd_ceiling == null ? "—" : Math.round(g.eligible_pd_ceiling * 100) + "%"}
          ${g.within_pd_ceiling ? '<span style="color:#0F7A4F">✔ within</span>' : '<span style="color:#C0392B">✘ above</span>'}</td></tr>
      </table>
      <table>
        <tr><td>Programme</td><td>${g.programme ? esc(g.programme.name) : "—"}</td></tr>
        <tr><td>Coverage</td><td>${g.coverage_percent == null ? "—" : g.coverage_percent + "%"}</td></tr>
        <tr><td>Breakeven guarantee fee</td><td>${g.breakeven_fee_percent == null ? "—" : "≈ " + g.breakeven_fee_percent + "% of exposure"}</td></tr>
      </table>
    </div>
    ${g.status === "guarantee_eligible" && partners ? `<p style="margin-top:8px"><strong>Routed to:</strong> ${partners}</p>` : ""}
    ${g.status === "route_out" && routeOut ? `<p style="margin-top:8px"><strong>Non-guarantee options:</strong> ${routeOut}</p>` : ""}
    ${(g.reasons || []).length ? `<p class="muted" style="margin-top:6px">${g.reasons.map(esc).join(" · ")}</p>` : ""}
    ${elig ? `<div style="margin-top:10px"><div class="muted" style="margin-bottom:4px">Standardised eligibility criteria
      (${esc(elig.ec_outcome)}${elig.enforced ? ", enforced" : ""})${(elig.failed || []).length ? ` · <strong style="color:#C0392B">binding: ${elig.failed.map(esc).join(", ")}</strong>` : ""}:</div>
      ${Charts.statusBoard(_ecBoardItems(elig), { title: "Eligibility criteria", aria: "Eligibility: " + ((elig.checks || []).filter(c => c.result === "PASS").length) + " pass, " + (elig.failed || []).length + " fail, " + (elig.not_assessed || []).length + " not assessed." })}
      <div style="margin-top:8px">${ecChips}</div>${htr("status_board")}</div>` : ""}
  </div>`;
}

async function renderDecision(id) {
  const r = await api(`/v1/assessments/${id}`);
  const c = r.combined;
  view.innerHTML = `
    ${banner("decision")}
    <div class="outcome-banner" style="background:${OUTCOME_COLORS[r.outcome] || "var(--slate)"}">
      <div><div class="label">Outcome ${tip("outcome")}</div><div class="value">${esc(r.outcome)}</div></div>
      <div><div class="label">Combined PD ${tip("combined_pd")}</div>
        <div class="value num">${pdFmt(c.pd_percent)}</div></div>
      <div><div class="label">Risk band</div><div class="value">${esc(c.risk_band || "—")}</div></div>
      <div><div class="label">Confidence ${tip("confidence_score")}</div>
        <div class="value num">${c.confidence_score == null ? "—" : c.confidence_score + " (" + esc(c.confidence_level) + ")"}</div></div>
      <div style="flex:1"></div>
      <div><div class="label">${esc(r.application_id)}</div>
        <div class="label">${esc(r.application.applicant_name || "")}</div></div>
    </div>
    <div style="margin:10px 0">
      <a class="btn secondary" href="/v1/assessments/${encodeURIComponent(r.application_id)}/credit-report.docx?env=${ENV}"
         download title="Generate a one-page A4 Word credit-decision report">⬇ Credit report (Word)</a>
    </div>
    ${guaranteeSection(r)}

    <div class="tabs">
      <button class="tab active" data-tab="front">Front screen</button>
      <button class="tab" data-tab="technical">Technical view</button>
      <button class="tab" data-tab="explain">Explain this decision</button>
      <button class="tab" data-tab="trace">Audit trace</button>
    </div>
    <div id="tab-content"></div>`;

  const tabs = { front: frontTab, technical: technicalTab, explain: explainTab, trace: traceTab };
  async function show(name) {
    document.querySelectorAll(".tab").forEach(t => t.classList.toggle("active", t.dataset.tab === name));
    document.getElementById("tab-content").innerHTML = `<p class="muted">Loading…</p>`;
    document.getElementById("tab-content").innerHTML = await tabs[name](r);
  }
  document.querySelectorAll(".tab").forEach(t =>
    t.addEventListener("click", () => show(t.dataset.tab)));
  await show("front");
}

function frontTab(r) {
  const offer = r.guarantee_offer;
  const dispPoints = [
    ...r.models.map(m => ({ label: m.model_name, pd: m.pd_percent, role: "production" })),
    ...(r.challenger_models || []).map(m => ({ label: m.model_name, pd: m.pd_percent, role: "shadow" })),
    ...(r.bureau_opinions || []).map(o => ({ label: o.model_name, pd: o.pd_percent, role: "external" })),
  ].filter(p => p.pd != null);
  const dispMax = Charts.pdAxisMax(dispPoints, r.combined.pd_percent);
  return Promise.resolve(`
    <div class="grid cols-2">
      <div class="card">
        <h2>Per-model risk view ${tip("model_disagreement")}</h2>
        <div class="model-strip">
          ${r.models.map(m => `<div class="model-card">
            <div class="muted">${esc(m.model_name)}</div>
            <div class="pd">${pdFmt(m.pd_percent)}</div>
            ${riskChip(m.risk_band)}
            <div class="muted" style="margin-top:6px">Confidence ${m.confidence_score} (${esc(m.confidence_level)})</div>
            <div class="bar"><div style="width:${m.confidence_score}%"></div></div>
            ${m.use_limits ? `<div class="warn" style="margin-top:8px">${esc(m.use_limits)}</div>` : ""}
          </div>`).join("")}
          <div class="model-card">
            <div class="muted">Bureau signal</div>
            <div style="margin-top:6px">${esc(r.bureau_signal.narrative)}</div>
          </div>
        </div>
        ${dispPoints.length ? `<div style="margin-top:10px">
          <div class="muted" style="margin-bottom:2px">Model-opinion dispersion${
            (r.dispersion_full_panel || r.dispersion || {}).level
              ? ` — <strong>${esc((r.dispersion_full_panel || r.dispersion).level)}</strong> <span style="font-weight:400">across ${
                  (r.dispersion_full_panel || r.dispersion).panel_size} plotted view(s)</span>` : ""}</div>
          ${Charts.dotPlot(dispPoints, r.combined.pd_percent, dispMax)}
          <div class="muted" style="font-size:11px;margin-top:2px">${
            dispPoints.map(p => `${esc(p.label)} <strong>${pdFmt(p.pd)}</strong>`).join(" · ")
          } · <strong>combined ${pdFmt(r.combined.pd_percent)}</strong></div>
          ${(r.dispersion_full_panel || r.dispersion || {}).summary ? `<div class="muted" style="font-size:11px;margin-top:4px">${
            esc((r.dispersion_full_panel || r.dispersion).summary)}${
            r.dispersion_full_panel && (r.dispersion || {}).level
              ? ` Decision-weighted: ${esc(r.dispersion.level)}.` : ""}</div>` : ""}
          ${htr("dispersion_dotplot")}</div>` : ""}
        ${r.models && r.models[0] ? `<div style="margin-top:10px">
          <div class="muted" style="margin-bottom:2px">What moved this score — ${esc(r.models[0].model_name)} (top drivers)</div>
          ${_modelWaterfall(r.models[0], { top: 4 })}${htr("waterfall")}</div>` : ""}
        <div style="margin-top:10px">
          <div class="muted" style="margin-bottom:2px">Combined confidence:
            <strong>${r.combined.confidence_score == null ? "—" : r.combined.confidence_score} (${esc(r.combined.confidence_level || "")})</strong></div>
          ${Charts.confidenceBar(r.combined.confidence_score, r.combined.confidence_level)}
          ${htr("confidence_bar")}
        </div>
        <p class="muted" style="margin-top:10px">Model disagreement: <strong>${esc(r.disagreement.level)}</strong>
          ${r.disagreement.difference_pp != null ? `· absolute ${r.disagreement.difference_pp} pp` : ""}
          ${r.disagreement.relative_ratio != null ? `· relative ×${r.disagreement.relative_ratio}` : ""}
          ${r.disagreement.band_gap != null ? `· ${r.disagreement.band_gap} band(s) apart` : ""}
          ${r.disagreement.band_aware_flag ? `<span class="tag boundary">band-aware flag</span>` : ""}</p>
        ${r.representativeness && (r.representativeness.out_of_distribution || r.representativeness.near_cutoff_boundary) ? `
          <div class="warn" style="margin-top:6px">
            ${r.representativeness.out_of_distribution ? "<strong>Out-of-distribution</strong> (low population fit) — treat PD as directional. " : ""}
            ${r.representativeness.near_cutoff_boundary ? `<strong>Near a cutoff boundary</strong> (${r.representativeness.nearest_boundary_distance_pp} pp). ` : ""}
            Retained for reject-inference follow-up.</div>` : ""}
      </div>
      <div class="card">
        ${r.economics ? `<h2>Expected guarantee economics</h2>
          <dl class="kv">
            <dt>Exposure (EAD)</dt><dd>RM ${Number(r.economics.ead||0).toLocaleString()}</dd>
            <dt>Coverage</dt><dd>${r.economics.coverage_percent ?? "—"}%</dd>
            <dt>Expected guarantee loss</dt><dd>RM ${Number(r.economics.expected_guarantee_loss).toLocaleString()} <span class="muted">(PD×EAD×coverage×LGD ${r.economics.lgd_net})</span></dd>
            <dt>Expected fee income</dt><dd>${r.economics.expected_fee_income == null ? "—" : `RM ${Number(r.economics.expected_fee_income).toLocaleString()}`}${r.economics.quoted_fee_percent != null ? ` <span class="muted">(quoted fee ${r.economics.quoted_fee_percent}% p.a. × EAD)</span>` : ""}</dd>
            <dt>Expected net value</dt><dd>${r.economics.expected_net_value == null ? "—" : `<strong style="color:${r.economics.expected_net_value>=0?"var(--risk-low)":"var(--risk-high)"}">RM ${Number(r.economics.expected_net_value).toLocaleString()}</strong>`}</dd>
            ${r.economics.raroc ? `<dt>RAROC ${tip("raroc")}</dt><dd>
              <strong style="color:${r.economics.raroc.passes_hurdle?"var(--risk-low)":"var(--risk-high)"}">${r.economics.raroc.raroc_binding_percent == null ? "—" : r.economics.raroc.raroc_binding_percent + "%"}</strong>
              vs ${r.economics.raroc.min_raroc_percent}% hurdle ${r.economics.raroc.passes_hurdle ? "✔" : "✘ below"}
              <div class="muted" style="font-size:11px">regulatory ${r.economics.raroc.raroc_regulatory_percent}% · stress ${r.economics.raroc.raroc_stress_percent}% (binding = lower) · needs ${r.economics.raroc.required_fee_for_hurdle_percent}% fee p.a. to clear</div></dd>` : ""}
          </dl>
          <div class="warn" style="font-size:12px">${esc(r.economics.assumption_note)}</div>
          ${htr("raroc_panel")}` : ""}
        <h2>Decision detail</h2>
        <dl class="kv">
          <dt>Lane</dt><dd>${esc(r.lane_label)}</dd>
          <dt>Policy rule ${tip("policy_rule_triggered")}</dt><dd class="mono">${esc(r.policy_rule_triggered)}</dd>
          ${r.referral_reason ? `<dt>Referral reason ${tip("referral_reason")}</dt><dd>${esc(r.referral_reason)}</dd>` : ""}
          ${r.ground ? `<dt>Ground</dt><dd>${esc(r.ground)}</dd>` : ""}
          <dt>Top reason codes ${tip("reason_codes")}</dt>
          <dd>${r.explanation.reason_codes.credit_officer.slice(0, 3).map(esc).join("<br>") || "—"}</dd>
          <dt>Guarantee offer ${tip("guarantee_offer")}</dt>
          <dd>${offer ? `Coverage ${offer.coverage_percent}% · Pricing band ${esc(offer.pricing_band)}
               ${offer.conditions.length ? "<br>" + offer.conditions.map(esc).join("<br>") : ""}`
             : (r.outcome === "Refer" ? "Pending review" : "—")}</dd>
          ${r.review ? `<dt>Human review</dt><dd>${esc(r.review.outcome)} by ${esc(r.review.reviewer)}
            (${esc(r.review.override_type)})<br>${esc(r.review.rationale)}</dd>` : ""}
        </dl>
        ${r.launch_rule_note ? `<div class="warn">${esc(r.launch_rule_note)}</div>` : ""}
      </div>
    </div>`);
}

/* Ensemble transparency (v0.28.0): the confidence-weighted blend formula,
   worked with this decision's actual numbers. */
function _blendWorking(r) {
  const w = (r.combined || {}).weights || {};
  const models = (r.models || []).filter(m => m.pd_percent != null && w[m.model_id] != null);
  if (models.length < 1 || (r.combined || {}).pd_percent == null) return "";
  const hasFixed = models.some(m => m.governed_weight_basis === "fixed");
  const rows = models.map(m => {
    const wi = w[m.model_id];
    return `<tr><td>${esc(m.model_name)}</td>
      <td class="num">${m.confidence_score ?? "—"}</td>
      <td class="num">${(wi * 100).toFixed(2)}%</td>
      <td class="num">${pdFmt(m.pd_percent)}</td>
      <td class="num mono">${(wi * m.pd_percent).toFixed(3)} pp</td></tr>`;
  }).join("");
  return `
    <h3 style="margin-top:12px">How the combined PD is formed (worked)</h3>
    <p class="muted" style="font-size:12px">The production blend is <b>confidence-weighted</b>:
      <span class="mono">combined PD = Σ wᵢ × PDᵢ</span> with
      <span class="mono">wᵢ = confidenceᵢ / Σ confidenceⱼ</span> over the production models that scored.
      ${hasFixed ? "A governed <b>fixed</b> weight overrides the confidence share for its model; the remainder is split by confidence (Phase 4 weighting policy)." : ""}
      Zero-weight opinions (shadow challengers, ML/EBM, bureau-implied) never enter this sum.</p>
    <table><thead><tr><th>Model</th><th class="num">Confidence</th><th class="num">Weight wᵢ</th>
      <th class="num">PDᵢ</th><th class="num">wᵢ × PDᵢ</th></tr></thead>
    <tbody>${rows}
      <tr style="background:#EFF6FF;font-weight:600"><td colspan="4">Combined PD (sum)</td>
        <td class="num mono">${pdFmt(r.combined.pd_percent)}</td></tr></tbody></table>
    ${htr("ensemble_blend")}`;
}

function technicalTab(r) {
  return Promise.resolve(`
    ${r.models.map(m => `<div class="card">
      <h2>${esc(m.model_name)} — ${esc(m.model_version)} ${tip("logit_score")}</h2>
      <p class="muted">Logit score <span class="num">${m.logit_score}</span> →
        raw PD <span class="num">${m.raw_pd_percent != null ? pdFmt(m.raw_pd_percent) : pdFmt(m.pd_percent)}</span>
        ${m.calibration_method && m.calibration_method !== "none"
          ? `→ <strong>calibrated ${pdFmt(m.pd_percent)}</strong> <span class="tag">${esc(m.calibration_status)}</span>`
          : `<span class="tag boundary">uncalibrated (raw)</span>`} ·
        Data quality ${tip("data_quality_score")} <span class="num">${m.data_quality_score}</span> ·
        WOE tables ${esc(m.woe_table_version)}</p>
      <div style="margin:4px 0 10px">${_modelWaterfall(m)}</div>
      <table>
        <thead><tr><th>Variable</th><th>Raw value</th><th>WOE bin</th>
          <th class="num">WOE</th><th class="num">Coefficient</th><th class="num">Contribution</th><th>Flags</th></tr></thead>
        <tbody>${m.variables.map(v => `<tr>
          <td>${esc(v.name)}</td>
          <td class="num">${v.raw_value == null ? "<span class='muted'>missing</span>" : esc(v.raw_value)}</td>
          <td>${esc(v.bin || "unresolved")}</td>
          <td class="num">${v.woe == null ? "—" : v.woe}</td>
          <td class="num">${v.coefficient}</td>
          <td class="num" style="color:${v.contribution > 0 ? "var(--risk-high)" : "var(--risk-low)"}">${v.contribution == null ? "—" : v.contribution.toFixed(4)}</td>
          <td class="muted">${esc((v.flags || []).join(", "))}</td>
        </tr>`).join("")}</tbody>
      </table>
      ${m.validity_issues.length ? `<div class="warn">Validity issues: ${m.validity_issues.map(esc).join("; ")}</div>` : ""}
      ${htr("waterfall")}
      ${htr("woe_table")}
    </div>`).join("")}
    <div class="card">
      <h2>Versions used (audit minimum) ${tip("ensemble_weights")}</h2>
      <dl class="kv">
        ${Object.entries(r.versions).map(([k, v]) => `<dt>${esc(k)}</dt><dd class="mono">${esc(v)}</dd>`).join("")}
        <dt>Ensemble weights</dt><dd class="mono">${esc(JSON.stringify(r.combined.weights))}</dd>
      </dl>
      ${_blendWorking(r)}
    </div>`);
}

async function explainTab(r) {
  const ex = await api(`/v1/assessments/${r.application_id}/explanation`);
  return `
    <div class="card"><h2>Why this outcome</h2><p>${esc(ex.headline)}</p></div>
    <div class="card">
      <h2>Decision-path narrative</h2>
      <ul class="timeline">${ex.decision_path_narrative.map(s =>
        `<li><strong>${esc(s.step)}</strong><div class="muted">${esc(s.detail)}</div></li>`).join("")}</ul>
    </div>
    <div class="grid cols-2">
      <div class="card">
        <h2>Ranked drivers ${tip("reason_codes")}</h2>
        <table><thead><tr><th>Factor</th><th>Direction</th><th class="num">Influence</th></tr></thead>
        <tbody>${ex.ranked_drivers.map(d => `<tr>
          <td>${esc(d.variable)}<div class="muted">${esc(d.model)} · bin: ${esc(d.bin)}</div></td>
          <td style="color:${d.direction.includes("increases") ? "var(--risk-high)" : "var(--risk-low)"}">${esc(d.direction)}</td>
          <td class="num">${d.weighted_influence.toFixed(4)}</td></tr>`).join("")}</tbody></table>
      </div>
      <div class="card">
        <h2>Reason codes by audience</h2>
        <h3>Credit officer</h3>
        <p>${ex.reason_codes.credit_officer.map(esc).join("<br>") || "—"}</p>
        <h3>Technical (validators)</h3>
        <p class="mono">${ex.reason_codes.technical.map(esc).join("<br>") || "—"}</p>
        <h3>Applicant-facing (approved wording)</h3>
        <p>${ex.reason_codes.applicant_facing.map(esc).join("<br>") || "—"}</p>
        <div class="ok-note">${esc(ex.note)}</div>
      </div>
    </div>
    ${htr("explain_tab")}`;
}

async function traceTab(r) {
  const t = await api(`/v1/assessments/${r.application_id}/trace`);
  const chain = t.chain_verification;
  return `
    ${banner("trace")}
    <div class="${chain.valid ? "ok-note" : "warn"}">
      Hash-chain verification: ${chain.valid ? `VALID — ${chain.events} events re-derived end to end` : `BROKEN at seq ${chain.broken_at_seq}: ${esc(chain.reason)}`}
    </div>
    <div class="card">
      <ul class="timeline">
        ${t.events.map(e => `<li>
          <strong>${esc(e.stage)}</strong> — ${esc(e.event_type.replace(/_/g, " "))}
          <div class="meta">${esc(e.timestamp.slice(0, 19).replace("T", " "))} · actor: ${esc(e.actor)} · seq ${e.seq}</div>
          <details><summary>inputs / transformation / outputs</summary>
            <pre class="payload">${esc(JSON.stringify(e.payload, null, 2))}</pre>
            <div class="mono muted">hash ${esc(e.hash.slice(0, 24))}… ← prev ${esc(e.prev_hash.slice(0, 24))}…</div>
          </details>
        </li>`).join("")}
      </ul>
    </div>`;
}

/* ---------- screen: review queue ---------- */

async function renderReviews() {
  const data = await api("/v1/reviews");
  const pending = data.reviews.filter(r => r.status === "pending");
  const done = data.reviews.filter(r => r.status === "completed");
  view.innerHTML = `
    ${banner("reviews")}
    ${pending.length === 0 ? `<div class="card"><div class="empty">No cases awaiting review.</div></div>` : ""}
    ${pending.length ? htr("review_pack") : ""}
    ${pending.map(r => reviewCard(r)).join("")}
    ${done.length ? `<div class="card"><h2>Completed reviews</h2>
      <table><thead><tr><th>Application</th><th>Outcome</th><th>Override type ${tip("review_outcome")}</th><th>Reviewer</th></tr></thead>
      <tbody>${done.map(r => `<tr class="click" data-id="${esc(r.application_id)}">
        <td class="mono">${esc(r.application_id)}</td>
        <td>${esc(r.outcome.outcome)}</td><td>${esc(r.outcome.override_type)}</td>
        <td>${esc(r.outcome.reviewer)}</td></tr>`).join("")}</tbody></table></div>` : ""}`;

  document.querySelectorAll("tr.click").forEach(tr =>
    tr.addEventListener("click", () => location.hash = `#/decision/${tr.dataset.id}`));

  pending.forEach(r => {
    const form = document.getElementById(`review-form-${r.application_id}`);
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const outcome = form.querySelector("select").value;
      const rationale = form.querySelector("textarea").value;
      try {
        const res = await api(`/v1/reviews/${r.application_id}/outcome`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ outcome, rationale, reviewer: "credit-expert" }),
        });
        toast(`Recorded: final outcome ${res.final_outcome} (${res.override_type})`);
        renderReviews();
      } catch (e) { toast("Failed: " + e.message); }
    });
  });
}

function reviewCard(r) {
  const p = r.review_pack;
  return `<div class="card">
    <h2>${esc(p.application_summary.application_id)} — ${esc(p.application_summary.applicant_name)}
      <a class="btn ghost" href="#/decision/${esc(p.application_summary.application_id)}">open decision →</a></h2>
    <div class="grid cols-2">
      <div>
        <h3>Review pack</h3>
        <dl class="kv">
          <dt>Referral reason</dt><dd>${esc(p.referral_reason || "—")}</dd>
          <dt>Recommended action</dt><dd>${esc(p.recommended_action)}</dd>
          <dt>Models</dt><dd>${p.model_outputs.map(m =>
            `${esc(m.model)}: ${pdFmt(m.pd_percent)} (${esc(m.risk_band)}), conf ${m.confidence}`).join("<br>")}</dd>
          <dt>Combined</dt><dd>${pdFmt(p.combined.pd_percent)} · ${esc(p.combined.risk_band || "—")} · conf ${p.combined.confidence_score}</dd>
          <dt>Bureau</dt><dd>${esc(p.bureau)}</dd>
          <dt>Primary risk drivers</dt><dd>${p.primary_risk_drivers.map(esc).join("<br>") || "—"}</dd>
          ${p.data_quality_warnings.length ? `<dt>Data-quality warnings</dt><dd>${p.data_quality_warnings.map(esc).join("<br>")}</dd>` : ""}
        </dl>
        <h3>Reviewer checklist</h3>
        <ul class="muted">${p.reviewer_checklist.map(c => `<li>${esc(c)}</li>`).join("")}</ul>
      </div>
      <div>
        <h3>Structured outcome ${tip("review_outcome")}</h3>
        <form id="review-form-${esc(p.application_summary.application_id)}">
          <div class="field"><label>Outcome (approved menu)</label>
            <select required>${p.permitted_outcomes.map(o =>
              `<option value="${esc(o)}">${esc(o.replace(/_/g, " "))}</option>`).join("")}</select></div>
          <div class="field"><label>Rationale ${tip("review_rationale")}</label>
            <textarea rows="5" required minlength="10"
              placeholder="Evidence-based rationale addressing the model's main drivers…"></textarea></div>
          <button class="btn" type="submit">Record outcome</button>
        </form>
      </div>
    </div>
  </div>`;
}

/* ---------- screen: model registry ---------- */

/* Evaluation depth (v0.28.0): the declared dev metric suite beyond AUC, the
   dev calibration curve, live metrics when labelled outcomes exist, PSI by
   segment, and the base-rate note. */
function _evaluationSection(ev) {
  if (!ev) return "";
  const d = ev.declared, live = ev.live;
  const chip = (label, v, hint) => v == null ? "" :
    `<span class="chip outline" title="${esc(hint || "")}" style="font-size:12px">${label} <strong>${v}</strong></span>`;
  const devCurve = (d.calibration_curve || []).map(c => ({ x: c.predicted_pd_percent, y: c.observed_default_percent }));
  const cMax = devCurve.length ? Math.min(100, Math.ceil(Math.max(...devCurve.flatMap(p => [p.x, p.y])) / 10) * 10) : 100;
  const psiRows = (ev.psi_by_segment || []).filter(r => r.dimension !== "product");
  return `
    <h3 style="margin-top:14px">Evaluation depth — beyond AUC <span class="muted" style="font-weight:400">(${esc(d.basis)})</span></h3>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px">
      ${chip("AUC", d.auc, "Discrimination: probability a random defaulter outranks a random non-defaulter")}
      ${chip("Gini", d.gini, "2·AUC − 1")}
      ${chip("PR-AUC", d.pr_auc, "Average precision — discrimination under class imbalance; baseline = the sample bad rate")}
      ${chip("KS", d.ks, "Max gap between the bads' and goods' cumulative score distributions (gate floor for new challengers: 0.30)")}
      ${chip("Brier", d.brier, "Mean squared error of the probability forecasts on the development sample")}
      ${chip("Precision", d.precision, "Default-class precision on the hold-out")}
      ${chip("Recall", d.recall, "Default-class recall on the hold-out")}
    </div>
    <div class="grid cols-2">
      <div>
        ${devCurve.length ? `<div class="muted" style="font-size:11px;margin-bottom:2px">Development calibration curve (dashed = perfect)</div>
          ${Charts.lineChart([{ label: "dev calibration", color: "var(--cgc-blue)", points: devCurve }],
            { xMax: cMax, yMax: cMax, yUnit: "%", refLine: true, xLabel: "predicted PD %", title: "Dev calibration",
              aria: "Development-sample predicted PD versus observed default rate." })}` : ""}
      </div>
      <div>
        <div class="muted" style="font-size:11px;margin-bottom:2px">PSI vs development score deciles — by segment (alert &gt; ${ev.psi_alert_threshold})</div>
        <table><thead><tr><th>Segment</th><th class="num">Scored</th><th class="num">PSI</th></tr></thead>
        <tbody>${psiRows.length ? psiRows.map(r => `<tr>
          <td>${esc(r.dimension === "all" ? "All applications" : r.dimension + ": " + r.segment)}</td>
          <td class="num">${r.scored_records}</td>
          <td class="num">${r.status === "ok"
            ? `<strong style="color:${r.alert ? "var(--risk-high)" : "var(--risk-low)"}">${r.psi}</strong>${r.alert ? " ⚠ shifted" : ""}`
            : `<span class="muted">${esc(r.note || "insufficient data")}</span>`}</td></tr>`).join("")
          : `<tr><td colspan="3" class="muted">no scored applications yet in this environment</td></tr>`}</tbody></table>
        <div style="margin-top:8px">
          <div class="muted" style="font-size:11px;margin-bottom:2px">Live metrics (matured outcomes)</div>
          ${live.status === "ok"
            ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${chip("AUC", live.auc)}${chip("PR-AUC", live.pr_auc)}${chip("KS", live.ks)}${chip("Brier", live.brier)}${chip("Cal. dev", live.calibration_deviation)}</div>
               <div class="muted" style="font-size:11px">${live.labelled_records} labelled · observed default ${(live.observed_default_rate * 100).toFixed(1)}%</div>`
            : `<div class="muted" style="font-size:12px">Insufficient data — ${live.labelled_records} labelled outcome(s); metrics are computed, never extrapolated, once ≥ 10 exist (Monitoring tab).</div>`}
        </div>
      </div>
    </div>
    ${ev.base_rate_note ? `<div class="warn" style="margin-top:8px;font-size:12px"><strong>Base rate:</strong> ${esc(ev.base_rate_note)}</div>` : ""}`;
}

async function renderRegistry() {
  const data = await api("/v1/models");
  const evals = {};
  await Promise.all(data.models.map(async m => {
    try { evals[m.id] = await api(`/v1/models/${m.id}/evaluation`); } catch (e) { /* optional */ }
  }));
  view.innerHTML = `
    ${banner("registry")}
    ${data.models.map(m => `<div class="card">
      <h2>${esc(m.name)} <span class="chip" style="background:var(--cgc-green)">${esc(m.status)}</span></h2>
      <div class="grid cols-2">
        <dl class="kv">
          <dt>Version</dt><dd class="mono">${esc(m.version)}</dd>
          <dt>Type</dt><dd>${esc(m.model_type)}</dd>
          <dt>Owner</dt><dd>${esc(m.owner)}</dd>
          <dt>Purpose</dt><dd>${esc(m.purpose)}</dd>
          <dt>Risk tier</dt><dd>${esc(m.tier)}</dd>
          <dt>Test AUC</dt><dd class="num">${m.auc_test}</dd>
          <dt>Baseline default rate</dt><dd class="num">${(m.baseline_default_rate * 100).toFixed(0)}%</dd>
          <dt>Development records</dt><dd class="num">${m.development_records.toLocaleString()}</dd>
          <dt>Precision / recall (test)</dt><dd class="num">${(m.precision_test*100).toFixed(0)}% / ${(m.recall_test*100).toFixed(0)}%</dd>
          <dt>PD horizon</dt><dd>${esc(m.pd_horizon)}</dd>
        </dl>
        <div>
          <h3>Equation (formula preview)</h3>
          <pre class="payload">${esc(m.equation)}</pre>
          ${m.use_limits ? `<div class="warn">${esc(m.use_limits)}</div>` : ""}
        </div>
      </div>
      ${_evaluationSection(evals[m.id])}
    </div>`).join("")}
    ${htr("model_performance")}
    <div class="card muted">New PD and ML models are added through the equation editor's governed workflow
      (author → validate → simulate → approve → shadow → production) — never by code release. This console
      ships with the read surface; authoring endpoints follow the configuration API (SDD 8.2).</div>`;
}

/* ---------- screen: guarantee economics (approved Journey 1) (v0.30.0) ---------- */

function _rm(v) { return "RM " + Math.round(Number(v) || 0).toLocaleString(); }

async function renderGuaranteeEconomics() {
  const rep = await api("/v1/portfolio/guarantee-economics");
  const envTag = `<span class="env-badge ${ENV === "test" ? "test" : "live"}">${ENV.toUpperCase()}</span>`;

  if (rep.status === "empty") {
    view.innerHTML = `
      ${banner("economics")}
      <div class="card">
        <h2>Approved Journey 1 guarantee economics ${envTag}</h2>
        <div class="empty" style="line-height:1.7">
          <p style="font-size:15px"><strong>No approved Journey 1 guarantees in the ${ENV.toUpperCase()} environment yet.</strong></p>
          <p class="muted">${esc(rep.note)}</p>
          <p class="muted">Of ${rep.records_total} assessment(s) here, ${rep.approved_total} reached an <strong>Accept</strong>
            outcome${rep.approved_total ? " but routed out to a non-guarantee journey" : ""}.
            ${ENV === "live" ? "Switch to <strong>▲ TEST</strong> (top bar) to see the demonstration book, or run assessments that clear the guarantee criteria." : "Run guarantee-eligible assessments from <a href=\"#/assess\">New assessment</a> or the Demonstration samples."}</p>
        </div>
        <div id="econ-gate-chip" style="margin-top:10px"></div>
      </div>
      ${htr("guarantee_economics")}`;
    renderGateChip(document.getElementById("econ-gate-chip"));
    return;
  }

  const s = rep.summary;
  const raroc = s.portfolio_raroc_binding_percent;
  const rarocColor = raroc == null ? "var(--slate)" : raroc >= s.min_raroc_hurdle_percent ? "var(--risk-low)" : "var(--risk-high)";
  const netColor = s.expected_net_return >= 0 ? "var(--risk-low)" : "var(--risk-high)";

  // KPI tiles
  const kpi = (label, value, sub, color) => `
    <div class="card" style="margin:0;padding:14px 16px">
      <div class="muted" style="font-size:12px">${label}</div>
      <div style="font-size:22px;font-weight:800;color:${color || "var(--ink-navy)"}">${value}</div>
      ${sub ? `<div class="muted" style="font-size:11px;margin-top:2px">${sub}</div>` : ""}
    </div>`;

  // exposure-by-band donut
  const bandParts = rep.by_band.map(b => ({
    label: b.key, value: b.covered_exposure,
    color: RISK_COLORS[b.key] || "var(--slate)" }));

  const bandTable = `
    <table><thead><tr><th>Risk band</th><th class="num">Cases</th><th class="num">Covered exposure</th>
      <th class="num">Exp. fee</th><th class="num">Exp. loss</th><th class="num">Net return</th><th class="num">RAROC</th></tr></thead>
    <tbody>${rep.by_band.map(b => `<tr>
      <td>${riskChip(b.key)}</td><td class="num">${b.n}</td>
      <td class="num">${_rm(b.covered_exposure)}</td>
      <td class="num">${_rm(b.expected_fee)}</td>
      <td class="num">${_rm(b.expected_loss)}</td>
      <td class="num" style="color:${b.net_return >= 0 ? "var(--risk-low)" : "var(--risk-high)"}">${b.net_return < 0 ? "−" : ""}${_rm(Math.abs(b.net_return))}</td>
      <td class="num">${b.raroc_binding_percent == null ? "—" : b.raroc_binding_percent + "%"}</td></tr>`).join("")}</tbody></table>`;

  const maxProgExp = Math.max(1, ...rep.by_programme.map(p => p.covered_exposure));
  const progRows = rep.by_programme.map(p => `
    <div style="margin-bottom:10px">
      <div style="display:flex;justify-content:space-between;font-size:13px">
        <span><strong>${esc(p.key)}</strong> <span class="muted">· ${p.n} case${p.n === 1 ? "" : "s"}</span></span>
        <span class="num">${_rm(p.covered_exposure)} covered · net <span style="color:${p.net_return >= 0 ? "var(--risk-low)" : "var(--risk-high)"}">${p.net_return < 0 ? "−" : ""}${_rm(Math.abs(p.net_return))}</span></span>
      </div>
      ${Charts.exposureBar(p.covered_exposure, maxProgExp)}
    </div>`).join("");

  const stateRows = rep.by_state.map(st => `<tr>
    <td>${esc(st.key)}</td><td class="num">${st.n}</td>
    <td class="num">${_rm(st.covered_exposure)}</td>
    <td class="num" style="color:${st.net_return >= 0 ? "var(--risk-low)" : "var(--risk-high)"}">${st.net_return < 0 ? "−" : ""}${_rm(Math.abs(st.net_return))}</td></tr>`).join("");

  view.innerHTML = `
    ${banner("economics")}
    <div class="card">
      <h2>Portfolio summary ${envTag} <span class="muted" style="font-weight:400">— ${s.count} approved Journey 1 guarantee${s.count === 1 ? "" : "s"}</span></h2>
      <div id="econ-gate-chip" style="margin:6px 0 2px"></div>
      <div class="grid cols-3" style="margin-top:8px">
        ${kpi("Financing facilitated", _rm(s.financing_facilitated), "total facility amount (EAD)")}
        ${kpi("Covered exposure", _rm(s.covered_exposure), `guarantee CGC stands behind · ${s.weighted_avg_coverage_percent}% avg coverage`)}
        ${kpi("Expected fee income", _rm(s.expected_fee_income), `quoted guarantee fee · ${s.weighted_avg_fee_percent}% p.a. avg`)}
        ${kpi("Expected loss", _rm(s.expected_loss), `${s.expected_loss_rate_on_covered_percent}% of covered · ${s.weighted_avg_pd_percent}% avg PD`)}
        ${kpi("Expected net return", (s.expected_net_return < 0 ? "−" : "") + _rm(Math.abs(s.expected_net_return)), `${s.net_margin_on_financing_percent}% of financing`, netColor)}
        ${kpi("Portfolio RAROC (binding)", raroc == null ? "—" : raroc + "%", `vs ${s.min_raroc_hurdle_percent}% hurdle · ${s.passes_hurdle ? "✔ clears" : "✘ below"} · ${s.cases_passing_hurdle}/${s.count} cases pass`, rarocColor)}
      </div>
      <div class="${rep.underwater ? "warn" : "ok-note"}" style="margin-top:12px;font-size:13px">
        <strong>${rep.underwater ? "⚠ Governed-pricing signal:" : "✔"}</strong> ${esc(rep.headline_note)}</div>
    </div>

    <div class="grid cols-2">
      <div class="card">
        <h2>Economics waterfall</h2>
        <p class="muted" style="font-size:12px;margin-bottom:6px">How expected fee income is consumed by expected loss to reach the net return — the guarantee book, at a glance.</p>
        ${Charts.moneyWaterfall(rep.waterfall, { title: "Portfolio guarantee economics", aria: "Expected fee income minus expected loss equals expected net return" })}
        <div class="muted" style="font-size:11px;margin-top:6px">Portfolio RAROC pools returns and capital across all cases (not an average of ratios). Regulatory ${s.portfolio_raroc_regulatory_percent}% · stress ${s.portfolio_raroc_stress_percent}% · binding = lower.</div>
      </div>
      <div class="card">
        <h2>Covered exposure by risk band</h2>
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
          ${Charts.donut(bandParts, _rm(s.covered_exposure).replace("RM ", "RM"), "covered")}
          <div style="font-size:12px;line-height:1.9">
            ${rep.by_band.map(b => `<div><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${RISK_COLORS[b.key] || "var(--slate)"}"></span>
              ${esc(b.key)} — ${_rm(b.covered_exposure)} (${Math.round(b.covered_exposure / s.covered_exposure * 100)}%)</div>`).join("")}
          </div>
        </div>
        <div class="muted" style="font-size:11px;margin-top:8px">Higher bands price above their expected loss less often — see the per-band RAROC below.</div>
      </div>
    </div>

    <div class="card">
      <h2>By risk band</h2>
      ${bandTable}
    </div>

    <div class="grid cols-2">
      <div class="card">
        <h2>By programme</h2>
        ${progRows || '<div class="muted">—</div>'}
      </div>
      <div class="card">
        <h2>By state</h2>
        <table><thead><tr><th>State</th><th class="num">Cases</th><th class="num">Covered exposure</th><th class="num">Net return</th></tr></thead>
        <tbody>${stateRows || '<tr><td colspan="4" class="muted">—</td></tr>'}</tbody></table>
      </div>
    </div>

    <div class="card">
      <p class="muted" style="font-size:12px;margin:0"><strong>Basis.</strong> ${esc(rep.basis)}</p>
    </div>
    ${htr("guarantee_economics")}`;
  renderGateChip(document.getElementById("econ-gate-chip"));
}

/* ---------- screen: variable dictionary ---------- */

async function renderVariables() {
  const data = await api("/v1/variables");
  view.innerHTML = `
    ${banner("variables")}
    <p class="muted">Dictionary ${esc(data.dictionary_version)} · WOE tables ${esc(data.woe_table_version)} ·
      capacity ${data.capacity_per_model} variables per model · ${data.variables.length} registered</p>
    ${data.variables.map(v => `<div class="card">
      <h2>${esc(v.name)} <span class="chip outline">${esc(v.model)} model</span>
        <span class="chip outline mono">${esc(v.id)}</span></h2>
      <div class="grid cols-2">
        <dl class="kv">
          <dt>Business definition</dt><dd>${esc(v.business_definition)}</dd>
          <dt>Technical definition</dt><dd>${esc(v.technical_definition)}</dd>
          <dt>Source</dt><dd>${esc(v.source)}</dd>
          <dt>Type / unit</dt><dd>${esc(v.data_type)}${v.unit ? " · " + esc(v.unit) : ""}</dd>
          <dt>Expected direction</dt><dd>${esc(v.expected_direction)}</dd>
          <dt>Status</dt><dd>${esc(v.status)}</dd>
          ${v.open_item ? `<dt>Open item</dt><dd><span class="warn" style="display:block">${esc(v.open_item)}</span></dd>` : ""}
        </dl>
        <div>
          <h3>WOE bin table</h3>
          <table><thead><tr><th>Bin</th><th class="num">WOE</th></tr></thead>
          <tbody>
            ${v.bins.map(b => `<tr><td>${esc(b.label)}</td><td class="num">${b.woe}</td></tr>`).join("")}
            ${v.missing_woe != null ? `<tr><td>${esc(v.missing_label || "Missing")}</td><td class="num">${v.missing_woe}</td></tr>` : ""}
          </tbody></table>
        </div>
      </div>
    </div>`).join("")}`;
}

/* ---------- screen: configuration ---------- */

async function renderConfig() {
  const data = await api("/v1/config");
  const dm = data.decision_model, cm = data.cutoff_model;
  view.innerHTML = `
    ${banner("config")}
    <div class="grid cols-2">
      <div class="card">
        <h2>Active ensemble decision model <span class="chip" style="background:var(--cgc-green)">${esc(dm.id)}</span></h2>
        <dl class="kv">
          <dt>Routing</dt><dd>Two-dimensional matrix on Bank PD × Financial PD
            (low &lt; ${(dm.routing_bands.low_below*100).toFixed(0)}%, high ≥ ${(dm.routing_bands.high_at_or_above*100).toFixed(0)}%)</dd>
          <dt>Pricing combination</dt><dd>${esc(dm.blend_method.replace(/_/g, " "))}</dd>
          <dt>Bureau role</dt><dd>${esc(dm.bureau_role.replace(/_/g, " "))}</dd>
          <dt>No-hit rule</dt><dd>${esc(dm.bureau_no_hit_rule.replace(/_/g, " "))}</dd>
          <dt>ML challengers</dt><dd>${esc(dm.ml_challenger_mode)} (zero decision weight)</dd>
          <dt>Disagreement</dt><dd>moderate ≥ ${dm.disagreement_thresholds_pp.moderate} pp,
            high &gt; ${dm.disagreement_thresholds_pp.high} pp → Refer</dd>
        </dl>
        <h3>Policy hierarchy</h3>
        <ol class="muted">${dm.policy_hierarchy.map(p => `<li>${esc(p.replace(/_/g, " "))}</li>`).join("")}</ol>
      </div>
      <div class="card">
        <h2>Active cutoff model <span class="chip" style="background:var(--cgc-green)">${esc(cm.id)}</span></h2>
        <p class="muted">${esc(cm.description)} · Posture: <strong>${esc(cm.posture)}</strong></p>
        <table><thead><tr><th>PD band</th><th>Default lane</th></tr></thead>
        <tbody>${cm.ladder.map(l => `<tr>
          <td class="num">${(l.lo*100).toFixed(0)}% – ${l.hi > 1 ? "" : "<" + (l.hi*100).toFixed(0) + "%"}</td>
          <td>${esc(l.label)}</td></tr>`).join("")}</tbody></table>
        <div class="warn">${esc(cm.launch_rules.note)}</div>
      </div>
    </div>
    <div class="card">
      <h2>Overlays & guarantee terms</h2>
      <div class="grid cols-2">
        <dl class="kv">
          <dt>Low confidence below</dt><dd>${cm.overlays.low_confidence_below} → one lane more conservative</dd>
          <dt>Auto-accept min confidence</dt><dd>${cm.overlays.auto_accept_min_confidence}</dd>
          <dt>Conditional min confidence</dt><dd>${cm.overlays.conditional_min_confidence}</dd>
          <dt>DQ blocks auto-accept below</dt><dd>${cm.overlays.data_quality_block_auto_accept_below}</dd>
          <dt>Material disagreement</dt><dd>→ ${esc(cm.overlays.material_disagreement_action)}</dd>
          <dt>Bureau adverse</dt><dd>→ ${esc(cm.overlays.bureau_adverse_action)}</dd>
        </dl>
        <div>
          <table><thead><tr><th>Risk band</th><th>Pricing band</th><th class="num">Coverage</th></tr></thead>
          <tbody>${cm.pricing_bands.map(p => `<tr><td>${riskChip(p.band)}</td>
            <td>${esc(p.pricing_band)}</td>
            <td class="num">${cm.coverage_by_band[p.band]}%</td></tr>`).join("")}</tbody></table>
        </div>
      </div>
      <p class="muted">Alternative combination methods (conservative max, performance-weighted, stacked meta-model…)
        and cutoff methods (ROC point, F-beta, KS, fixed thresholds) plus the cautious/neutral/inclusive postures are
        selectable per Ref. F.5 / I.4 through the governed configuration workflow; exactly one decision model and one
        cutoff model are active at any time.</p>
      ${htr("cutoff_config")}
    </div>
    <div class="card">
      <h2>Cost-sensitive policy simulator — false negative vs false positive
        <span class="env-badge ${ENV === "test" ? "test" : "live"}">${ENV.toUpperCase()}</span></h2>
      <p class="muted">Decision-support (what-if): the Youden Index sets a statistical baseline cutoff;
        the relative cost of the two errors and the economic posture move it. A false negative
        (guaranteeing a future default) is costly to the fund; a false positive (declining a viable MSME)
        is costly to the developmental mandate. The lane mix is simulated across the
        <strong>${ENV.toUpperCase()}</strong> decision population. Available in both environments; this
        does not change the governed cutoff ladder above.</p>
      <p class="warn" style="font-size:12px">This is a <strong>cost-sensitive policy simulator</strong>, not an
        optimiser: the cutoff starts from a fixed Youden baseline (0.27) and is shifted by a closed-form
        log-linear rule. It is not fitted to an observed ROC curve, realised outcomes or measured
        false-positive / false-negative costs, so its output is a structured what-if, not an optimum.</p>
      <div class="grid cols-3">
        <div class="field"><label>Cost of a false negative (relative)</label><input id="co-fn" type="number" step="0.5" value="5"></div>
        <div class="field"><label>Cost of a false positive (relative)</label><input id="co-fp" type="number" step="0.5" value="1"></div>
        <div class="field"><label>Economic posture</label><select id="co-posture">
          <option value="cautious">Cautious (fund preservation)</option>
          <option value="neutral" selected>Neutral (cost-optimised baseline)</option>
          <option value="inclusive">Inclusive (mandate / growth)</option></select></div>
      </div>
      <button class="btn" id="co-run">Compute cutoff &amp; simulate</button>
      <div id="co-result"></div>
      <h3 style="margin-top:18px">Cost curve — lane mix vs cost ratio</h3>
      <p class="muted">As the cost of a missed default rises relative to a wrongful rejection, the optimised
        cutoff falls and approvals tighten. Tracks the <strong id="co-cc-posture">neutral</strong> posture.</p>
      <div id="co-curve"></div>
    </div>
    <div id="bureau-host"></div>
    <div id="gov-panel"></div>`;
  await renderGovernancePanel(data);
  renderBureauConfig(document.getElementById("bureau-host"));
  mountConfigCostOptimiser();
}

/* ---- Configuration: cost-sensitive policy (FN:FP) simulator, both environments.
   Reuses the /v1/lab endpoints, which api() auto-scopes to the active ENV. ---- */
async function mountConfigCostOptimiser() {
  if (!document.getElementById("co-run")) return;
  const drawCurve = async () => {
    const posture = document.getElementById("co-posture").value;
    document.getElementById("co-cc-posture").textContent = posture;
    const d = await api("/v1/lab/cost-curve?posture=" + encodeURIComponent(posture));
    const ser = [
      { label: "Accept", color: "var(--risk-low)", points: d.points.map(p => ({ x: p.cost_ratio, y: p.accept_rate })) },
      { label: "Refer", color: "var(--risk-med-high)", points: d.points.map(p => ({ x: p.cost_ratio, y: p.refer_rate })) },
      { label: "Decline", color: "var(--risk-high)", points: d.points.map(p => ({ x: p.cost_ratio, y: p.decline_rate })) },
    ];
    document.getElementById("co-curve").innerHTML = `
      <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--slate);margin-bottom:4px">
        ${ser.map(s => `<span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${s.color}"></span> ${s.label}</span>`).join("")}
      </div>
      ${Charts.lineChart(ser, { xMax: 12, yMax: 100, yUnit: "%", xTicks: [1, 2, 4, 6, 8, 10, 12],
        xLabel: "cost ratio (FN : FP)", title: "Lane mix vs cost ratio",
        aria: "Accept, refer and decline rates as the cost ratio rises from 1 to 12." })}`;
  };
  const run = async () => {
    const payload = { cost_fn: parseFloat(document.getElementById("co-fn").value),
      cost_fp: parseFloat(document.getElementById("co-fp").value),
      posture: document.getElementById("co-posture").value };
    const r = await api("/v1/lab/cost-simulate", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const c = r.cutoff, s = r.simulation;
    const src = r.population_source === "reference"
      ? `reference population (no ${(r.environment || ENV).toUpperCase()} decisions yet)`
      : `${r.population} ${(r.environment || ENV).toUpperCase()} decision(s)`;
    document.getElementById("co-result").innerHTML = `
      <div class="grid cols-2" style="margin-top:14px">
        <div>
          <h3>Resulting cutoff</h3>
          <dl class="kv">
            <dt>Cost ratio (FN:FP)</dt><dd>${c.ratio} : 1</dd>
            <dt>Youden baseline</dt><dd>${(c.youden_baseline*100).toFixed(0)}%</dd>
            <dt>Cost shift</dt><dd>${(c.cost_shift*100).toFixed(1)} pp</dd>
            <dt>Approval cutoff</dt><dd><strong>${(c.approval_cutoff*100).toFixed(1)}%</strong></dd>
            <dt>Grey-zone band</dt><dd>${(c.grey_zone_low*100).toFixed(1)}% – ${(c.grey_zone_high*100).toFixed(1)}%</dd>
          </dl>
          <p class="muted">${esc(c.interpretation)}</p>
        </div>
        <div>
          <h3>Lane mix across ${src}</h3>
          <table><tbody>
            <tr><td>Auto-accept</td><td class="num">${s.accept}</td><td class="num">${s.accept_rate}%</td></tr>
            <tr><td>Refer (grey zone)</td><td class="num">${s.refer}</td><td class="num">${s.refer_rate}%</td></tr>
            <tr><td>Decline / escalate</td><td class="num">${s.decline}</td><td class="num">${s.decline_rate}%</td></tr>
          </tbody></table>
          <dl class="kv">
            <dt>Expected loss</dt><dd>RM ${Number(s.expected_loss).toLocaleString()}</dd>
            <dt>Expected fee income</dt><dd>RM ${Number(s.expected_fee_income).toLocaleString()}</dd>
            <dt>Net financial value</dt><dd>RM ${Number(s.net_financial_value).toLocaleString()}</dd>
          </dl>
        </div>
      </div>`;
  };
  document.getElementById("co-run").addEventListener("click", run);
  document.getElementById("co-posture").addEventListener("change", drawCurve);
  run();
  drawCurve();
}

/* ---- Governed bureau score→PD mapping + on/off (v0.23.0) ---- */
let bureauWork = {};

async function renderBureauConfig(host) {
  if (!host) return;
  const snap = await api("/v1/bureau/config");
  const isLive = ENV === "live";
  bureauWork = {};
  snap.sources.forEach(s => { bureauWork[s.id] = { calibration: s.calibration.map(r => ({ ...r })) }; });
  const pending = snap.pending || [];
  host.innerHTML = `<div class="card">
    <h2>Bureau score → PD mapping (governed)</h2>
    <p class="muted">Set how each external bureau score maps to an <b>implied PD</b>, and turn each source's
    <b>shadow-challenger</b> participation on/off. Bureau-implied PDs carry <b>zero decision weight</b> — they feed
    model-opinion dispersion and the confidence signal, not the priced PD. ${isLive
      ? "<b>LIVE</b>: each change queues for dual-control activation (author ≠ approver)."
      : "<b>TEST</b>: changes apply immediately in this sandbox."} The code registry stays the safe baseline.</p>
    ${snap.sources.map(s => bureauSourceCard(s, isLive)).join("")}
    ${pending.length ? `<div class="warn"><strong>Pending LIVE changes (dual control):</strong><br>
      ${pending.map(p => `${esc(p.id)}: ${esc(p.action)} <span class="mono">${esc(p.source_id)}</span> by ${esc(p.author)}
        <button class="btn-mini" data-bch="${esc(p.id)}">Activate</button>`).join("<br>")}</div>` : ""}
    <div style="margin-top:8px"><button class="btn ghost" id="bureau-reset">Reset bureau overrides</button>
      <span class="muted">store v${snap.version}</span></div>${htr("bureau_mapping")}</div>`;

  const inp = "padding:4px 6px;border:1px solid var(--line);border-radius:5px";
  host.querySelectorAll(".bcal").forEach(i => i.onchange = () => {
    const w = bureauWork[i.dataset.s].calibration[+i.dataset.i];
    w[i.dataset.k] = i.dataset.k === "pd" ? (parseFloat(i.value) / 100) :
      i.dataset.k === "band" ? i.value : parseFloat(i.value);
  });
  host.querySelectorAll("[data-btoggle]").forEach(b => b.onclick = async () => {
    try { await api(`/v1/bureau/${b.dataset.btoggle}/toggle`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: b.dataset.on === "1" }) });
      toast("Updated"); renderBureauConfig(host); } catch (e) { alert(e.message); } });
  host.querySelectorAll("[data-bprev]").forEach(b => b.onclick = () => {
    const sid = b.dataset.bprev, score = parseFloat(document.getElementById("bprev-" + sid).value);
    const row = bureauWork[sid].calibration.find(r => r.lo <= score && score < r.hi);
    document.getElementById("bprev-out-" + sid).textContent = isNaN(score) ? "" :
      (row ? `→ implied PD ${(row.pd * 100).toFixed(1)}% (${row.band || ""})` : "→ out of range / no-hit");
  });
  host.querySelectorAll("[data-bapply]").forEach(b => b.onclick = async () => {
    try {
      const res = await api(`/v1/bureau/${b.dataset.bapply}/calibration`, { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calibration: bureauWork[b.dataset.bapply].calibration }) });
      toast(res.queued ? "LIVE change queued for activation" : "Applied in TEST"); renderBureauConfig(host);
    } catch (e) { alert(e.message); } });
  host.querySelectorAll("[data-bch]").forEach(b => b.onclick = async () => {
    const approver = prompt("Approver name (must differ from the author):"); if (!approver) return;
    try { await api("/v1/bureau/changes/activate", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ change_id: b.dataset.bch, approver }) }); toast("Activated"); renderBureauConfig(host);
    } catch (e) { alert(e.message); } });
  const reset = host.querySelector("#bureau-reset");
  if (reset) reset.onclick = async () => {
    if (!confirm("Reset all bureau-mapping overrides in this environment to the code defaults?")) return;
    await api("/v1/bureau/reset", { method: "POST" }); toast("Reset to defaults"); renderBureauConfig(host); };
}

function bureauSourceCard(s, isLive) {
  const inp = "padding:4px 6px;border:1px solid var(--line);border-radius:5px";
  return `<div class="card lr-editcard" style="margin-bottom:12px">
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      <h3 style="margin:0">${esc(s.name)} ${s.edited ? '<span class="tag boundary">edited</span>' : ""}</h3>
      <span class="muted">${esc(s.provider || "")} · ${esc(s.direction || "")}${s.range ? " · range " + s.range.join("–") : ""}</span>
      <span style="margin-left:auto">${s.enabled
        ? '<span style="color:var(--risk-low);font-weight:700">● shadow-challenger ON</span>'
        : '<span style="color:var(--risk-high);font-weight:700">○ OFF</span>'}
        <button class="btn-mini" data-btoggle="${s.id}" data-on="${s.enabled ? 0 : 1}">${s.enabled ? "Turn off" : "Turn on"}</button></span>
    </div>
    <table style="margin-top:8px"><thead><tr><th>Score from</th><th>to (excl.)</th><th class="num">Implied PD %</th><th>Band</th></tr></thead>
      <tbody>${s.calibration.map((r, i) => `<tr>
        <td><input class="bcal" data-s="${s.id}" data-i="${i}" data-k="lo" type="number" value="${r.lo}" style="width:74px;${inp}"></td>
        <td><input class="bcal" data-s="${s.id}" data-i="${i}" data-k="hi" type="number" value="${r.hi}" style="width:74px;${inp}"></td>
        <td class="num"><input class="bcal" data-s="${s.id}" data-i="${i}" data-k="pd" type="number" step="0.01" value="${(r.pd * 100).toFixed(2)}" style="width:82px;${inp}"></td>
        <td><input class="bcal" data-s="${s.id}" data-i="${i}" data-k="band" value="${esc(r.band || "")}" style="width:120px;${inp}"></td>
      </tr>`).join("")}</tbody></table>
    <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">
      <input id="bprev-${s.id}" type="number" placeholder="score" style="width:90px;${inp}">
      <button class="btn-mini" data-bprev="${s.id}">Preview PD</button>
      <span id="bprev-out-${s.id}" class="muted"></span>
      <button class="btn" data-bapply="${s.id}" style="margin-left:auto">${isLive ? "Propose change (dual control)" : "Apply (TEST)"}</button>
    </div></div>`;
}

/* ---------- governed change control: automated-reject switch ---------- */

async function renderGovernancePanel(cfg) {
  const box = document.getElementById("gov-panel");
  const enabled = cfg.automated_reject_disabled_effective === false;
  const stateChip = enabled
    ? `<span class="chip" style="background:var(--risk-high)">ENABLED — engine may auto-reject</span>`
    : `<span class="chip" style="background:var(--cgc-green)">DISABLED — reject candidates go to human review</span>`;

  if (ENV !== "live") {
    box.innerHTML = `<div class="card">
      <h2>Automated reject — governed change control</h2>
      <div class="warn">You are in the <strong>TEST</strong> environment. This switch is governed in
      <strong>LIVE only</strong>; the test sandbox is permanently pinned to the safe default
      (automated reject disabled) and cannot flip live behaviour. Switch to LIVE to manage it.</div>
      <p>Effective in TEST: ${`<span class="chip" style="background:var(--cgc-green)">DISABLED (pinned)</span>`}</p>
    </div>`;
    return;
  }

  const g = await api("/v1/governance/config");
  const pending = g.pending_requests || [];
  const history = (g.history || []).slice().reverse();

  box.innerHTML = `<div class="card">
    <h2>Automated reject — governed change control
      <span class="info" tabindex="0" data-tip="Enabling automated adverse (reject) decisioning is a hard-gated go-live decision. It requires every safety-case gate acknowledged, a documented reason, and dual-control approval by a second person (SDD 13.1, Ref. E.6).">i</span></h2>
    <p>Current LIVE state: ${stateChip}</p>
    <div class="ok-note">${esc(g.note)}</div>

    ${enabled ? `<div class="actions">
      <button class="btn" style="background:var(--risk-high)" id="gov-suspend">⚠ Emergency suspend (re-disable now)</button>
    </div>` : ""}

    ${pending.length ? `<h3>Pending change requests (awaiting a second approver)</h3>
      ${pending.map(r => `<div class="card" style="background:#FBF7EE">
        <strong>${esc(r.id)}</strong> — ${r.proposed_value === false ? "ENABLE automated reject" : "DISABLE automated reject"}
        ${r.high_risk ? `<span class="tag boundary">high-risk · gated</span>` : ""}
        <dl class="kv">
          <dt>Author</dt><dd>${esc(r.author)}</dd>
          <dt>Reason</dt><dd>${esc(r.reason)}</dd>
          <dt>Evidence</dt><dd>${esc(r.evidence || "—")}</dd>
          <dt>Gates acknowledged</dt><dd>${(r.gate_acknowledgements || []).length} / ${g.go_live_gates.length}</dd>
        </dl>
        <div class="field"><label>Approver (must differ from author) ${tip("review_outcome")}</label>
          <input data-approver="${esc(r.id)}" placeholder="your name"></div>
        <div class="field"><label>Decision note</label><input data-note="${esc(r.id)}" placeholder="optional"></div>
        <div class="actions">
          <button class="btn" data-approve="${esc(r.id)}">Approve & activate</button>
          <button class="btn secondary" data-reject="${esc(r.id)}">Reject</button>
        </div>
      </div>`).join("")}` : ""}

    <h3>Submit a change request</h3>
    <p class="muted">Action: <strong>${enabled ? "Disable automated reject (safe direction — no gates required)"
      : "Enable automated reject (requires all go-live gates acknowledged)"}</strong></p>
    <div class="grid cols-2">
      <div class="field"><label>Author (you)</label><input id="gov-author" placeholder="your name"></div>
      <div class="field"><label>Evidence reference</label><input id="gov-evidence" placeholder="e.g. GoLivePack-2026-06.pdf"></div>
    </div>
    <div class="field"><label>Reason (≥ 10 chars)</label>
      <textarea id="gov-reason" rows="2" placeholder="Why this change is being made…"></textarea></div>
    ${!enabled ? `<h3>Go-live safety-case gates — acknowledge all to enable</h3>
      <div class="grid cols-2" id="gov-gates">
        ${g.go_live_gates.map((gate, i) => `<label style="font-weight:400;font-size:13px">
          <input type="checkbox" class="gov-gate" value="${esc(gate)}"> ${esc(gate)}</label>`).join("")}
      </div>
      <div class="actions"><button class="btn secondary" id="gov-checkall" type="button">Acknowledge all</button></div>` : ""}
    <div class="actions">
      <button class="btn" id="gov-submit">Submit ${enabled ? "disable" : "enable"} request</button>
    </div>

    ${history.length ? `<h3>Change history</h3>
      <table><thead><tr><th>When</th><th>Change</th><th>Author</th><th>Approver</th><th>Reason</th></tr></thead>
      <tbody>${history.map(h => `<tr>
        <td class="muted">${esc((h.activated_at || "").slice(0,19).replace("T"," "))}</td>
        <td>auto-reject ${h.from ? "disabled" : "enabled"} → ${h.to ? "disabled" : "enabled"}</td>
        <td>${esc(h.author)}</td><td>${esc(h.approver)}</td><td class="muted">${esc(h.reason)}</td>
      </tr>`).join("")}</tbody></table>` : ""}
  </div>`;

  const suspend = document.getElementById("gov-suspend");
  if (suspend) suspend.addEventListener("click", async () => {
    const actor = prompt("Your name (emergency suspend is audited):");
    if (!actor) return;
    await api("/v1/governance/emergency-suspend", { method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ actor, reason: "Emergency suspension from configuration screen" }) });
    toast("Automated reject re-disabled (emergency, audited)"); renderConfig();
  });
  const checkall = document.getElementById("gov-checkall");
  if (checkall) checkall.addEventListener("click", () =>
    document.querySelectorAll(".gov-gate").forEach(c => { c.checked = true; }));
  document.getElementById("gov-submit").addEventListener("click", async () => {
    const author = document.getElementById("gov-author").value.trim();
    const reason = document.getElementById("gov-reason").value.trim();
    const evidence = document.getElementById("gov-evidence").value.trim();
    const gates = [...document.querySelectorAll(".gov-gate:checked")].map(c => c.value);
    try {
      await api("/v1/governance/change-requests", { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: "automated_reject_disabled",
          proposed_value: enabled ? true : false, author, reason, evidence,
          gate_acknowledgements: gates }) });
      toast("Change request submitted — awaiting a second approver"); renderConfig();
    } catch (e) { toast("Submit failed: " + e.message); }
  });
  document.querySelectorAll("[data-approve]").forEach(b =>
    b.addEventListener("click", async () => {
      const id = b.dataset.approve;
      const approver = document.querySelector(`[data-approver="${id}"]`).value.trim();
      const note = document.querySelector(`[data-note="${id}"]`).value.trim();
      try {
        await api(`/v1/governance/change-requests/${id}/approve`, { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ approver, note }) });
        toast("Approved & activated"); renderConfig();
      } catch (e) { toast(e.message); }
    }));
  document.querySelectorAll("[data-reject]").forEach(b =>
    b.addEventListener("click", async () => {
      const id = b.dataset.reject;
      const approver = document.querySelector(`[data-approver="${id}"]`).value.trim();
      const note = document.querySelector(`[data-note="${id}"]`).value.trim();
      try {
        await api(`/v1/governance/change-requests/${id}/reject`, { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ approver, note }) });
        toast("Request rejected"); renderConfig();
      } catch (e) { toast(e.message); }
    }));
}

/* ---------- screen: demonstration mode ---------- */

let demoPlayer = { steps: [], idx: 0, appId: null, sample: null, timer: null, result: null };
let demoTab = "samples";

const DEMO_TABS = [
  { id: "samples", label: "Samples & coverage" },
  { id: "showcase", label: "★ Visual showcase" },
  { id: "dispersion", label: "Model opinion & dispersion" },
  { id: "backtest", label: "Ensemble backtest" },
  { id: "maintenance", label: "Model maintenance" },
  { id: "cost", label: "Cost-sensitive policy" },
  { id: "escalation", label: "Review escalation" },
  { id: "monitoring", label: "Monitoring & evidence" },
  { id: "calibration", label: "Calibration" },
  { id: "rejectinf", label: "Reject inference" },
];

async function renderDemo(arg) {
  if (arg) return renderDemoPlayer(arg);
  stopAutoplay();
  view.innerHTML = `
    <div class="demo-hero">
      <h1>★ Demonstration mode <span class="env-badge test">TEST ENVIRONMENT</span></h1>
      <p>A ringfenced sandbox: everything here runs in the TEST environment with its own database and
      audit chain, so the live environment stays clean. It pre-populates two extra (shadow) PD models,
      two ML challengers (GBM, Random Forest), and CTOS &amp; CBM bureau scores — to demonstrate model
      opinion dispersion and contradictions, cost-sensitive policy simulation, model maintenance (add / recalibrate),
      high- vs low-confidence evaluations, and the human-review escalation chain.</p>
      <p style="margin-top:8px"><strong>Data you generate here persists.</strong> Decisions from
      <em>Run all</em> and individual runs are saved to the durable TEST store and stay put as you move
      between screens, switch LIVE/TEST, or after a restart — until you erase them here.</p>
      <div class="actions" style="margin-top:10px">
        <button class="btn danger" id="demo-erase">🗑 Erase all demonstration data</button>
        <button class="btn ghost" id="demo-reset-all" title="Also revert governed TEST settings (scheme, calibration, programmes) to defaults">↺ Reset sandbox to defaults</button>
        <span class="muted" id="demo-erase-count"></span>
      </div>
      <p class="muted" style="margin-top:6px">Erasing data keeps your governed TEST settings
        (scheme thresholds, calibration, programme caps &amp; status, the reject-inference gate and
        controlled pilot) — only decisions, reviews, the audit chain, the reject-inference register,
        the lab models and the exposure they booked are removed. Use <em>Reset sandbox to
        defaults</em> to revert the governed settings too.</p>
      <div id="demo-gate-chip" style="margin-top:8px"></div>
    </div>
    <div class="tabs" id="demo-tabs">
      ${DEMO_TABS.map(t => `<button class="tab ${t.id === demoTab ? "active" : ""}" data-tab="${t.id}">${esc(t.label)}</button>`).join("")}
    </div>
    <div id="demo-tab-body"></div>`;
  document.querySelectorAll("#demo-tabs .tab").forEach(t =>
    t.addEventListener("click", () => { demoTab = t.dataset.tab; renderDemo(); }));
  // Persistence + Erase (v0.33.0): show how much stored TEST data exists and let
  // the user erase it deliberately — nothing here clears on its own.
  (async () => {
    const el = document.getElementById("demo-erase-count");
    try {
      const d = await api("/v1/assessments");   // scoped to the active (TEST) env
      const n = (d.assessments || []).length;
      if (el) el.textContent = n ? `${n} stored TEST decision${n === 1 ? "" : "s"} · persisted until erased`
                                 : "no stored TEST decisions yet — run the samples to populate";
    } catch (e) { /* count is cosmetic */ }
  })();
  // Economic-viability gate status (v0.36.0) — so an enabled governed switch is
  // never ambiguous while reading the demonstration book.
  renderGateChip(document.getElementById("demo-gate-chip"));

  // Data-only erase (v0.36.0): governed TEST settings are PRESERVED.
  document.getElementById("demo-erase").addEventListener("click", async () => {
    if (!confirm("Erase ALL demonstration data — every decision, review and audit record generated in "
      + "the TEST environment, the reject-inference register and pilot enrolment, the TEST lab "
      + "models, and the programme exposure those decisions booked.\n\n"
      + "Your governed TEST settings are KEPT: scheme thresholds, calibration, programme caps and "
      + "status, and the reject-inference gate / controlled pilot.\n\n"
      + "The LIVE environment is never touched. This cannot be undone.")) return;
    try {
      await api("/v1/test/reset", { method: "POST" });
      toast("Demonstration data erased — governed settings kept, LIVE untouched");
      demoTab = "samples"; renderDemo();
    } catch (e) { toast(e.message); }
  });

  // Full sandbox reset (v0.36.0): explicitly warns which governed settings revert.
  document.getElementById("demo-reset-all").addEventListener("click", async () => {
    // Values may be numbers, lists or dicts (e.g. the per-band fee multipliers),
    // so render them explicitly — string concatenation would print [object Object].
    const fmtVal = v => (v !== null && typeof v === "object") ? JSON.stringify(v) : String(v);
    let drift = null;
    try { drift = await api("/v1/test/governed-drift"); } catch (e) { /* warn generically */ }
    let warn = "Reset the TEST sandbox to defaults — erase all demonstration data AND revert every "
      + "governed TEST setting (scheme thresholds, calibration, programme registry).\n\n";
    if (!drift) {
      warn += "Could not read the current governed state — assume everything reverts.\n\n";
    } else {
      const also = drift.also_reset || {};
      const lines = [];
      if (drift.count) {
        lines.push(drift.count + " scheme setting(s):");
        drift.settings.forEach(s => lines.push("  • " + s.label + ": " + fmtVal(s.value)
          + " → " + fmtVal(s.default) + (s.high_risk ? "  (high-risk)" : "")));
      }
      if (also.calibration_active_overrides)
        lines.push("  • " + also.calibration_active_overrides + " approved calibration override(s)");
      if (also.calibration_pending_candidates)
        lines.push("  • " + also.calibration_pending_candidates + " pending calibration candidate(s)");
      (also.programmes_changed || []).forEach(p =>
        lines.push("  • programme " + (p.name || p.id) + ": " + (p.changes || []).join(", ")));
      if (also.programme_history_entries)
        lines.push("  • " + also.programme_history_entries + " programme governance history entr(y/ies)");
      if (also.reject_inference_gate_open)
        lines.push("  • the approved reject-inference deployment gate (evidence pack + approver)");
      if (also.reject_inference_pilot_active)
        lines.push("  • the active controlled pilot");
      warn += lines.length
        ? "The following will be REVERTED / DESTROYED:\n" + lines.join("\n") + "\n\n"
        : "Nothing governed currently differs from defaults.\n\n";
    }
    warn += "The LIVE environment is never touched. This cannot be undone.";
    if (!confirm(warn)) return;
    try {
      const r = await api("/v1/test/reset?reset_governed=true", { method: "POST" });
      const n = (r.governed_settings_reverted || []).length;
      toast("Sandbox reset to defaults" + (n ? ` — ${n} governed setting(s) reverted` : ""));
      demoTab = "samples"; renderDemo();
    } catch (e) { toast(e.message); }
  });
  const body = document.getElementById("demo-tab-body");
  if (demoTab === "samples") return renderDemoSamples(body);
  if (demoTab === "showcase") return renderDemoShowcase(body);
  if (demoTab === "dispersion") return renderDemoDispersion(body);
  if (demoTab === "backtest") return renderDemoBacktest(body);
  if (demoTab === "maintenance") return renderDemoMaintenance(body);
  if (demoTab === "cost") return renderDemoCost(body);
  if (demoTab === "escalation") return renderDemoEscalation(body);
  if (demoTab === "monitoring") return renderDemoMonitoring(body);
  if (demoTab === "calibration") return renderDemoCalibration(body);
  if (demoTab === "rejectinf") return renderDemoRejectInference(body);
}

async function renderDemoSamples(body) {
  const data = await api("/v1/demo/samples");
  const samples = data.samples;
  body.innerHTML = `
    <div class="demo-toolbar">
      <button class="btn" id="btn-runall">Run all → coverage matrix</button>
      <button class="btn secondary" id="btn-add">+ Add sample</button>
      <button class="btn secondary" id="btn-reset">Reset to defaults</button>
      <button class="btn ghost" id="btn-test-reset">Reset test data</button>
      <span class="muted">${samples.length} samples · click <strong>Run</strong> for the narrated walkthrough.</span>
    </div>
    <div id="demo-matrix"></div>
    <div id="demo-editor"></div>
    <div class="card">
      <table>
        <thead><tr><th>#</th><th>Sample</th><th>Tests</th><th>Expected</th><th></th></tr></thead>
        <tbody>
        ${samples.map(s => `<tr>
          <td class="mono">${esc(s.id)}</td>
          <td><strong>${esc(s.name)}</strong><div class="muted">${esc(s.scenario)}</div></td>
          <td>${(s.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join("")}
            ${s.boundary ? `<span class="tag boundary">boundary</span>` : ""}</td>
          <td><span class="outcome-pill" style="background:${OUTCOME_COLORS[s.expected_outcome] || "var(--slate)"}">${esc(s.expected_outcome)}</span>
            <div class="muted">${esc(s.expected_path || "")}</div></td>
          <td>
            <button class="btn" data-run="${esc(s.id)}">Run ▶</button>
            <button class="btn ghost" data-edit="${esc(s.id)}">edit</button>
            <button class="btn ghost" data-del="${esc(s.id)}">✕</button>
          </td>
        </tr>`).join("")}
        </tbody>
      </table>
    </div>`;

  document.getElementById("btn-runall").addEventListener("click", runAllMatrix);
  document.getElementById("btn-add").addEventListener("click", () => openSampleEditor(null));
  document.getElementById("btn-reset").addEventListener("click", async () => {
    await api("/v1/demo/samples/reset", { method: "POST" });
    toast("Sample library reset to defaults"); renderDemo();
  });
  document.getElementById("btn-test-reset").addEventListener("click", async () => {
    if (!confirm("Wipe ALL test-environment data (assessments, reviews, audit, added models)? The live environment is untouched.")) return;
    await api("/v1/test/reset", { method: "POST" });
    toast("Test environment reset — live data untouched");
  });
  document.querySelectorAll("[data-run]").forEach(b =>
    b.addEventListener("click", () => location.hash = `#/demo/${b.dataset.run}`));
  document.querySelectorAll("[data-edit]").forEach(b =>
    b.addEventListener("click", () => openSampleEditor(b.dataset.edit)));
  document.querySelectorAll("[data-del]").forEach(b =>
    b.addEventListener("click", async () => {
      if (!confirm(`Delete sample ${b.dataset.del}?`)) return;
      await api(`/v1/demo/samples/${b.dataset.del}`, { method: "DELETE" });
      toast("Sample deleted"); renderDemoSamples(document.getElementById("demo-tab-body"));
    }));
}

async function runAllMatrix() {
  const box = document.getElementById("demo-matrix");
  box.innerHTML = `<div class="card"><p class="muted">Running all samples through the engine…</p></div>`;
  const data = await api("/v1/demo/run-all", { method: "POST" });
  const oc = data.results.reduce((m, r) => { m[r.actual_outcome] = (m[r.actual_outcome] || 0) + 1; return m; }, {});
  const ocParts = ["Accept", "Refer", "Reject"].filter(o => oc[o])
    .map(o => ({ label: o, value: oc[o], color: OUTCOME_COLORS[o] || "var(--slate)" }));
  box.innerHTML = `<div class="card">
    <h2>Coverage matrix — ${data.matched}/${data.total} samples matched their expected outcome</h2>
    <div style="display:flex;align-items:center;gap:16px;margin-bottom:8px">
      ${Charts.donut(ocParts, String(data.total), "samples")}
      <div style="font-size:12px;color:var(--slate);line-height:1.9">
        ${ocParts.map(p => `<div><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${p.color}"></span>
          ${esc(p.label)} ${p.value} (${Math.round(p.value / data.total * 100)}%)</div>`).join("")}</div>
    </div>
    <table><thead><tr><th>#</th><th>Sample</th><th>Expected</th><th>Actual</th>
      <th class="num">Combined PD</th><th>Lane</th><th>Match</th></tr></thead>
    <tbody>${data.results.map(r => `<tr class="click" data-id="${esc(r.application_id)}">
      <td class="mono">${esc(r.id)}</td>
      <td>${esc(r.name)}</td>
      <td><span class="outcome-pill" style="background:${OUTCOME_COLORS[r.expected_outcome] || "var(--slate)"}">${esc(r.expected_outcome)}</span></td>
      <td><span class="outcome-pill" style="background:${OUTCOME_COLORS[r.actual_outcome] || "var(--slate)"}">${esc(r.actual_outcome)}</span></td>
      <td class="num">${pdFmt(r.combined_pd_percent)}</td>
      <td class="muted">${esc((r.actual_lane || "").slice(0, 42))}</td>
      <td class="${r.match ? "match-yes" : "match-no"}">${r.match ? "✓" : "✗"}</td>
    </tr>`).join("")}</tbody></table>
    <p class="muted">Each run is a real assessment — click any row to open its decision record.</p>
    ${htr("coverage_matrix")}
  </div>`;
  box.querySelectorAll("tr.click").forEach(tr =>
    tr.addEventListener("click", () => location.hash = `#/decision/${tr.dataset.id}`));
  box.scrollIntoView({ behavior: "smooth" });
}

/* ---- Demo tab: model opinion & dispersion ---- */
async function renderDemoDispersion(body) {
  const samples = (await api("/v1/demo/samples")).samples;
  const dispSamples = samples.filter(s => (s.tags || []).some(
    t => ["dispersion", "contradiction", "ml-challenger", "consensus"].includes(t)));
  body.innerHTML = `
    <div class="card">
      <h2>Model opinion & dispersion</h2>
      <p class="muted">Pick a sample to score the full panel — the two production champions, the shadow PD
      challengers, the GBM and Random Forest ML challengers, and the CTOS/CBM bureau-implied PDs — all at
      <strong>zero decision weight</strong>. The engine measures dispersion and flags contradictions.</p>
      <div class="field"><label>Sample</label>
        <select id="disp-sample">
          ${(dispSamples.length ? dispSamples : samples).map(s =>
            `<option value="${esc(s.id)}">${esc(s.id)} — ${esc(s.name)}</option>`).join("")}
        </select></div>
      <button class="btn" id="disp-run">Score the panel ▶</button>
    </div>
    <div id="disp-result"></div>`;
  document.getElementById("disp-run").addEventListener("click", async () => {
    const sid = document.getElementById("disp-sample").value;
    const out = document.getElementById("disp-result");
    out.innerHTML = `<div class="card"><p class="muted">Scoring the panel…</p></div>`;
    const r = (await api(`/v1/demo/run/${sid}`, { method: "POST" })).record;
    const rows = [];
    r.models.forEach(m => rows.push({ ...m, _role: "production" }));
    (r.challenger_models || []).forEach(m => rows.push({ ...m, _role: m.ensemble_role || "shadow" }));
    (r.bureau_opinions || []).forEach(o => rows.push({
      model_name: o.model_name, model_type: o.model_type, pd_percent: o.pd_percent,
      risk_band: o.risk_band, confidence_score: null, _role: "external" }));
    // This card's table and dot-plot ARE the full zero-weight panel, so it
    // must quote the panel-scoped analysis; the decision-weighted headline is
    // shown alongside it rather than standing in for it.
    const disp = r.dispersion_full_panel || r.dispersion || {};
    const dispDecision = r.dispersion || {};
    const dPts = rows.filter(m => m.pd_percent != null).map(m => ({ label: m.model_name, pd: m.pd_percent, role: m._role }));
    const dMax = Charts.pdAxisMax(dPts, (r.combined || {}).pd_percent);
    out.innerHTML = `
      <div class="card">
        <h2>${esc(r.application_id)} — decision outcome: ${esc(r.outcome)} (production models only)</h2>
        <table><thead><tr><th>Model</th><th>Type</th><th>Role</th><th class="num">PD</th>
          <th>Band</th><th class="num">Confidence</th></tr></thead>
        <tbody>${rows.map(m => `<tr>
          <td>${esc(m.model_name)}</td>
          <td class="muted">${esc(m.model_type || "")}</td>
          <td><span class="tag ${m._role === "production" ? "" : "boundary"}">${esc(m._role)}</span></td>
          <td class="num">${pdFmt(m.pd_percent)}</td>
          <td>${riskChip(m.risk_band)}</td>
          <td class="num">${m.confidence_score == null ? "—" : m.confidence_score}</td></tr>`).join("")}
        </tbody></table>
      </div>
      <div class="card">
        <h2>Dispersion: <span class="${(disp.level || "").includes("High") ? "match-no" : ""}">${esc(disp.level)}</span>
          <span class="muted" style="font-size:12px;font-weight:400">· ${esc(disp.panel_scope || "panel")} panel, ${disp.panel_size || 0} opinions</span></h2>
        <p>${esc(disp.summary || "")}</p>
        <p class="muted" style="font-size:12px">Decision-weighted view (the models the combined PD is blended from):
          <strong>${esc(dispDecision.level || "n/a")}</strong>${dispDecision.spread_pp == null ? ""
            : ` — ${dispDecision.spread_pp} pp across ${dispDecision.panel_size} model(s)`}.</p>
        <div style="margin:4px 0 10px">${Charts.dotPlot(dPts, (r.combined || {}).pd_percent, dMax)}</div>
        <dl class="kv">
          <dt>Spread</dt><dd>${disp.spread_pp == null ? "—" : disp.spread_pp + " pp (from " + disp.min + "% to " + disp.max + "%)"}</dd>
          <dt>Std deviation</dt><dd>${disp.stdev_pp == null ? "—" : disp.stdev_pp + " pp"}</dd>
        </dl>
        ${(disp.contradictions || []).length ? `<h3>Contradictions (≥3 risk bands apart)</h3>
          <table><thead><tr><th>Model A</th><th>Model B</th><th>Gap</th></tr></thead>
          <tbody>${disp.contradictions.map(c => `<tr>
            <td>${esc(c.a)} <span class="muted">(${esc(c.a_band)}, ${c.a_pd}%)</span></td>
            <td>${esc(c.b)} <span class="muted">(${esc(c.b_band)}, ${c.b_pd}%)</span></td>
            <td class="num">${c.band_gap}</td></tr>`).join("")}</tbody></table>` : ""}
        <div class="ok-note">Challengers and bureau opinions carry zero decision weight (shadow). Material
          dispersion is the correct trigger for human review — never an averaged-away single number.</div>
        ${htr("dispersion_dotplot")}
      </div>`;
  });
}

/* ---- Demo tab: Visual showcase (all charts, one teaching surface) ---- */
const SHOWCASE_APPLICANT = {
  applicant_name: "Showcase Co", requested_amount: 80000, tenure_months: 24,
  sector: "manufacturing", constitution: "sdn_bhd", bureau_scores: { ctos: 690, cbm: 5 },
  bank_inputs: { mia2_count: 1, state: "selangor", avg_credit_amount_percent: 70,
    constitution: "sdn_bhd", avg_low_balance_percent: 130, drc: 0.45 },
  financial_inputs: { state_group: "klang_valley", number_of_directors: 2, avg_acid_test_ratio: 1.1,
    fixed_asset_turnover_sd: 0.35, annual_sales_turnover: 600000, avg_retained_profit_loss: 60000 },
};

function _plattCurve(alpha, beta) {
  const grid = [0.02, 0.05, 0.08, 0.12, 0.18, 0.25, 0.30, 0.36, 0.45, 0.55, 0.65];
  return grid.map(p => {
    const logit = Math.log(p / (1 - p));
    const cal = 1 / (1 + Math.exp(-(alpha + beta * logit)));
    return { x: +(p * 100).toFixed(1), y: +(cal * 100).toFixed(1) };
  });
}

function _showcaseCard(title, chart, teaches, guideKey) {
  return `<div class="card"><h3 style="margin-top:0">${title}</h3>${chart || `<p class="muted">data unavailable</p>`}
    <p class="muted" style="margin-top:6px"><strong>Key Point:</strong> ${teaches}</p>
    ${guideKey ? htr(guideKey) : ""}</div>`;
}

async function renderDemoShowcase(body) {
  body.innerHTML = `<div class="card"><p class="muted">Building the showcase from live TEST data…</p></div>`;
  let rec = null, prog = null, risk = null, fee = null, curve = null, conf = null;
  try { const sub = await api("/v1/assessments", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(SHOWCASE_APPLICANT) });
    rec = await api(`/v1/assessments/${sub.application_id}`); } catch (e) {}
  try { const ps = await api("/v1/programmes"); prog = (ps.programmes || [])[0];
    if (prog) risk = await api(`/v1/programmes/${prog.id}/risk`); } catch (e) {}
  try { fee = await api("/v1/fee-schedule"); } catch (e) {}
  try { curve = await api("/v1/lab/cost-curve?posture=neutral"); } catch (e) {}
  try { conf = await api("/v1/monitoring/confidence"); } catch (e) {}

  const g = (rec && rec.guarantee) || {}, c = (rec && rec.combined) || {};
  const cards = [];

  if (rec) {
    cards.push(_showcaseCard("Risk band &amp; PD position",
      Charts.bandGauge(g.base_pd_percent, g.eligible_pd_ceiling == null ? null : g.eligible_pd_ceiling * 100),
      "where a case's PD sits across the risk bands, and whether it is within the governed eligible-PD ceiling.", "band_gauge"));
    cards.push(_showcaseCard("Confidence vs thresholds",
      Charts.confidenceBar(c.confidence_score, c.confidence_level),
      "trust in the estimate (independent of PD): below 55 shifts one lane more conservative; 70 is needed to auto-accept.", "confidence_bar"));
    const dp = [
      ...(rec.models || []).map(m => ({ label: m.model_name, pd: m.pd_percent, role: "production" })),
      ...(rec.challenger_models || []).map(m => ({ label: m.model_name, pd: m.pd_percent, role: "shadow" })),
      ...(rec.bureau_opinions || []).map(o => ({ label: o.model_name, pd: o.pd_percent, role: "external" })),
    ].filter(p => p.pd != null);
    const dm = Charts.pdAxisMax(dp, c.pd_percent);
    cards.push(_showcaseCard("Model-opinion dispersion — fixed sample: Showcase Co",
      Charts.dotPlot(dp, c.pd_percent, dm),
      "how far the model and bureau views spread — disagreement is surfaced and routes to review, never averaged away.", "dispersion_dotplot"));
    if (rec.models && rec.models[0])
      cards.push(_showcaseCard("Score contributions (waterfall)",
        _modelWaterfall(rec.models[0], { top: 4 }),
        "how each WOE×coefficient term pushes the score from the baseline to the final PD — drawn in log-odds (where the terms add up), with PD shown at the ends.", "waterfall"));
    if (rec.eligibility)
      cards.push(_showcaseCard("Eligibility status board",
        Charts.statusBoard(_ecBoardItems(rec.eligibility), { title: "Eligibility criteria" }),
        "the standardised criteria as a pass / fail / not-assessed strip — any binding constraint (a critical fail) is marked, making “why not Journey 1” instant.", "status_board"));
    if (g.base_pd_percent != null)
      cards.push(_showcaseCard("Distance to thresholds",
        _dialFor(g),
        "how marginal a case is — its PD against the eligible-PD ceiling, the accept/refer cutoff and the nearest band edge at once, with a one-line marginality call.", "threshold_dial"));
  }
  if (curve && curve.points && curve.points.length) {
    const mid = curve.points[Math.floor(curve.points.length / 2)];
    cards.push(_showcaseCard("Lane mix (cost ratio " + mid.cost_ratio + ":1)",
      Charts.donut([
        { label: "Accept", value: mid.accept_rate, color: "var(--risk-low)" },
        { label: "Refer", value: mid.refer_rate, color: "var(--risk-med-high)" },
        { label: "Decline", value: mid.decline_rate, color: "var(--risk-high)" }], "lanes"),
      "the accept / refer / decline split across the demo population at a representative cost setting.", "outcome_donut"));
    cards.push(_showcaseCard("Cost-sensitive policy curve",
      Charts.lineChart([
        { label: "Accept", color: "var(--risk-low)", points: curve.points.map(p => ({ x: p.cost_ratio, y: p.accept_rate })) },
        { label: "Decline", color: "var(--risk-high)", points: curve.points.map(p => ({ x: p.cost_ratio, y: p.decline_rate })) }],
        { xMax: 12, yMax: 100, yUnit: "%", xTicks: [1, 4, 8, 12], xLabel: "cost ratio (FN:FP)", title: "Cost curve", aria: "accept and decline vs cost ratio" }),
      "as a missed default is priced higher relative to a wrongful rejection, the cutoff tightens and approvals fall.", "cost_curve"));
  }
  if (prog && risk) {
    cards.push(_showcaseCard(esc(prog.name) + " — exposure",
      Charts.exposureBar(prog.exposure_used || 0, prog.guarantee_cap || 0),
      "used guarantee exposure against the programme cap; when exhausted, new cases route out (never dropped).", "exposure_bar"));
    cards.push(_showcaseCard("NPF tripwire",
      Charts.tripwireZone(risk.observed_npf_pct || 0, (risk.tripwire_config || {}).review_at, (risk.tripwire_config || {}).halt_at),
      "portfolio NPF against the review / halt tripwires — breaching the upper one auto-halts new onboarding.", "tripwire_zone"));
  }
  if (fee) {
    cards.push(_showcaseCard("Guarantee-fee schedule",
      Charts.heatmap(fee.bands, fee.tenure_grid.cols, fee.tenure_grid.cells, { title: "Fee % by band and tenure", aria: "fee percent by band and tenure" }),
      "the governed fee quote (% p.a.) rising with risk band and tenure — coverage and fee are separate things.", "fee_heatmap"));
  }
  cards.push(_showcaseCard("Calibration transfer curve <span class=\"muted\" style=\"font-weight:400\">(illustrative Platt)</span>",
    Charts.lineChart([{ label: "calibrated", color: "var(--cgc-blue)", points: _plattCurve(-1.41, 1.0) }],
      { xMax: 70, yMax: 70, yUnit: "%", xTicks: [0, 20, 40, 60], refLine: true, xLabel: "raw PD %", title: "Calibration", aria: "calibrated vs raw PD below the diagonal" }),
    "the calibration correction maps over-stated raw PD down toward the portfolio rate (below the no-change diagonal). Governed flow: Calibration tab.", "calibration_curve"));
  let relPts = null;
  if (conf && conf.status === "ok" && conf.buckets.length)
    relPts = [...conf.buckets].sort((a, b) => a.predicted_pd_percent - b.predicted_pd_percent).map(b => ({ x: b.predicted_pd_percent, y: b.observed_default_percent }));
  else relPts = [{ x: 3, y: 4 }, { x: 8, y: 7 }, { x: 14, y: 16 }, { x: 22, y: 20 }, { x: 30, y: 33 }];
  const relMax = Math.min(100, Math.max(10, Math.ceil(Math.max(...relPts.flatMap(p => [p.x, p.y])) / 5) * 5));
  cards.push(_showcaseCard("Reliability plot" + (conf && conf.status === "ok" ? "" : " <span class=\"muted\" style=\"font-weight:400\">(illustrative)</span>"),
    Charts.lineChart([{ label: "reliability", color: "var(--cgc-blue)", points: relPts }],
      { xMax: relMax, yMax: relMax, yUnit: "%", refLine: true, xLabel: "predicted PD %", title: "Reliability", aria: "predicted vs observed default" }),
    "does predicted PD match realised default? Points on the diagonal are well-calibrated. Governed flow: Monitoring tab (label outcomes first).", "reliability_plot"));

  body.innerHTML = `
    <div class="card"><h2>★ Visual showcase</h2>
      <p class="muted">Every operator chart in one place, drawn from <strong>live TEST data</strong> (a representative
      applicant is scored, plus the active programme, fee schedule and cost sweep). Each chart augments — never
      replaces — the data tables on its home screen. Two charts that need a governed setup (calibration, reliability)
      show an illustrative example here and the governed flow on their own tabs.</p></div>
    <div class="grid cols-2">${cards.join("")}</div>`;
}

/* ---- Demo tab: ensemble blend backtest (v0.28.0) ---- */
async function renderDemoBacktest(body) {
  body.innerHTML = `
    <div class="card">
      <h2>Ensemble backtest — blend vs single models</h2>
      <p class="muted">A <b>seeded synthetic population</b> is scored through the <b>real production scoring
      path</b> (binning, WOE, confidence — everything) and the real <code>blend_confidence_weighted</code>
      code. Outcomes are simulated from a latent risk factor both models observe only through their registered
      variables, so <b>only relative comparisons between strategies are meaningful</b>. Results are averaged
      over several replications with the spread shown — a single run's edge is mostly sampling noise.</p>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
        <label style="font-size:12px;color:var(--slate)">Applicants / replication<br>
          <input id="bt-n" type="number" value="400" min="100" max="1000" step="100" style="width:90px;padding:5px 7px;border:1px solid var(--line);border-radius:6px"></label>
        <label style="font-size:12px;color:var(--slate)">Seed<br>
          <input id="bt-seed" type="number" value="42" style="width:80px;padding:5px 7px;border:1px solid var(--line);border-radius:6px"></label>
        <label style="font-size:12px;color:var(--slate)">Replications<br>
          <input id="bt-reps" type="number" value="5" min="1" max="10" style="width:70px;padding:5px 7px;border:1px solid var(--line);border-radius:6px"></label>
        <button class="btn" id="bt-run">Run backtest ▶</button>
      </div>
    </div>
    <div id="bt-result"></div>`;
  document.getElementById("bt-run").addEventListener("click", async () => {
    const out = document.getElementById("bt-result");
    out.innerHTML = `<div class="card"><p class="muted">Scoring the synthetic population through both champions and the blend…</p></div>`;
    const num = (id, dflt) => { const v = parseInt(document.getElementById(id).value, 10); return Number.isFinite(v) ? v : dflt; };
    const n = num("bt-n", 400), seed = num("bt-seed", 42), reps = num("bt-reps", 5);
    let r;
    try {
      r = await api(`/v1/lab/blend-backtest?n=${n}&seed=${seed}&replications=${reps}`);
    } catch (e) {
      out.innerHTML = `<div class="card"><div class="warn">Backtest failed: ${esc(e.message)}</div></div>`;
      return;
    }
    const adv = r.blend_advantage;
    const best = Math.max(...r.results.map(x => x.auc));
    out.innerHTML = `
      <div class="card">
        <h2>Strategy comparison <span class="muted" style="font-weight:400">(mean over ${r.replications} × ${r.n_per_replication} applicants · simulated portfolio rate ${r.observed_default_rate_percent}%)</span></h2>
        <table><thead><tr><th>Strategy</th><th class="num">AUC</th><th class="num">PR-AUC</th>
          <th class="num">KS</th><th class="num">Brier (raw)</th><th class="num">Brier (calibrated)</th><th class="num">Mean raw PD</th></tr></thead>
        <tbody>${r.results.map(x => `
          <tr${x.strategy === "calibrated_confidence_blend" ? ' style="background:#E6F4EC;font-weight:600"' : x.strategy === "confidence_blend" ? ' style="background:#EFF6FF"' : ""}>
            <td>${esc(x.label)}</td>
            <td class="num"${x.auc === best ? ' style="color:var(--risk-low);font-weight:700"' : ""}>${x.auc.toFixed(3)}</td>
            <td class="num">${x.pr_auc.toFixed(3)}</td><td class="num">${x.ks.toFixed(3)}</td>
            <td class="num">${x.brier_raw.toFixed(4)}</td><td class="num">${x.brier_calibrated.toFixed(4)}</td>
            <td class="num">${x.mean_raw_pd_percent}%</td></tr>`).join("")}</tbody></table>
        <div class="ok-note" style="margin-top:10px"><strong>Blend advantage:</strong> the calibrated
          confidence-weighted blend beats the best single model by
          <strong>${adv.mean_pp > 0 ? "+" : ""}${adv.mean_pp} pp AUC</strong> on average
          (per replication: ${adv.per_replication_pp.map(v => (v > 0 ? "+" : "") + v).join(", ")} —
          ${adv.wins}/${r.replications} wins). Mean production weights:
          ${Object.entries(r.mean_blend_weights).map(([k, v]) => `${esc(k)} ${(v * 100).toFixed(1)}%`).join(" · ")}.</div>
        <div class="warn" style="margin-top:8px;font-size:12px"><strong>Base rates & calibration:</strong> ${esc(r.base_rate_note)}</div>
        <p class="muted" style="font-size:12px;margin-top:8px">${esc(r.note)}</p>
        ${r.blend_calibration_curve && r.blend_calibration_curve.length ? `
          <div style="margin-top:10px"><div class="muted" style="margin-bottom:2px">Calibrated blend — reliability (pooled across replications; dashed = perfect)</div>
          ${(() => { const pts = r.blend_calibration_curve.map(c => ({ x: c.predicted_pd_percent, y: c.observed_default_percent }));
            const m = Math.min(100, Math.max(10, Math.ceil(Math.max(...pts.flatMap(p => [p.x, p.y])) / 5) * 5));
            return Charts.lineChart([{ label: "reliability", color: "var(--cgc-blue)", points: pts }],
              { xMax: m, yMax: m, yUnit: "%", refLine: true, xLabel: "predicted PD %", title: "Blend reliability",
                aria: "Calibrated blend predicted PD versus simulated observed default." }); })()}</div>` : ""}
        ${htr("blend_backtest")}
      </div>`;
  });
}

/* ---- Demo tab: model maintenance (inventory, recalibrate, add) ---- */
async function renderDemoMaintenance(body) {
  const models = (await api("/v1/lab/models")).models;
  const samples = (await api("/v1/demo/samples")).samples;
  const mlIds = models.filter(m => m.kind && m.kind.startsWith("ml") && !m.added).map(m => m.id);
  body.innerHTML = `
    <div id="gm-host"></div>
    <div id="mlp-host"></div>
    <div id="ebm-host"></div>
    <div class="card">
      <h2>Model inventory (Ref. J.15)</h2>
      <p class="muted">Production champions carry decision weight; challengers run in shadow at zero weight
      until validated and promoted. Adding or recalibrating a model is a governed change — here it runs as a
      ringfenced TEST sandbox.</p>
      <table><thead><tr><th>Model</th><th>Kind</th><th>Version</th><th>Role</th><th>Status</th><th>AUC</th><th></th></tr></thead>
      <tbody>${models.map(m => `<tr>
        <td>${esc(m.name)}</td><td class="muted">${esc(m.kind)}</td>
        <td class="mono">${esc(m.version)}</td>
        <td><span class="tag ${m.role === "production" ? "" : "boundary"}">${esc(m.role)}</span></td>
        <td>${esc(m.status)}</td><td class="num">${m.auc_test || "—"}</td>
        <td>${m.added ? `<button class="btn ghost" data-delmodel="${esc(m.id)}">✕</button>` : ""}</td>
      </tr>`).join("")}</tbody></table>
    </div>
    <div class="grid cols-2">
      <div class="card">
        <h2>Recalibrate an ML challenger (sandbox)</h2>
        <p class="muted">Adjust the Platt calibration (α, β) and see the PD shift on a sample — a simulation,
        not an activation (Ref. M.4 / E.7).</p>
        <div class="grid cols-2">
          <div class="field"><label>ML model</label><select id="rc-model">
            ${mlIds.map(id => `<option value="${id}">${esc(models.find(m => m.id === id).name)}</option>`).join("")}</select></div>
          <div class="field"><label>Sample</label><select id="rc-sample">
            ${samples.map(s => `<option value="${esc(s.id)}">${esc(s.id)} — ${esc(s.name)}</option>`).join("")}</select></div>
          <div class="field"><label>α (alpha)</label><input id="rc-alpha" type="number" step="0.01" value="-0.20"></div>
          <div class="field"><label>β (beta)</label><input id="rc-beta" type="number" step="0.01" value="0.70"></div>
        </div>
        <button class="btn" id="rc-run">Simulate recalibration</button>
        <div id="rc-result"></div>
        ${htr("model_edit_sim")}
      </div>
      <div class="card">
        <h2>Add a challenger model (test)</h2>
        <p class="muted">Register a new shadow ML challenger in the test environment (Ref. E.8). It enters as a
        Draft at zero decision weight.</p>
        <div class="field"><label>Model ID</label><input id="am-id" value="liquidity_ml"></div>
        <div class="field"><label>Name</label><input id="am-name" value="Liquidity Stress ML (test)"></div>
        <div class="field"><label>Feature weights (JSON)</label>
          <textarea id="am-weights" rows="4" class="mono">{ "drc": 1.4, "avg_low_balance_percent": 1.1, "mia2_count": 0.8 }</textarea></div>
        <button class="btn" id="am-run">Register test challenger</button>
      </div>
    </div>`;

  document.querySelectorAll("[data-delmodel]").forEach(b =>
    b.addEventListener("click", async () => {
      await api(`/v1/lab/models/${b.dataset.delmodel}`, { method: "DELETE" });
      toast("Test challenger removed"); renderDemoMaintenance(document.getElementById("demo-tab-body"));
    }));
  document.getElementById("rc-run").addEventListener("click", async () => {
    const payload = { model_id: document.getElementById("rc-model").value,
      sample_id: document.getElementById("rc-sample").value,
      alpha: parseFloat(document.getElementById("rc-alpha").value),
      beta: parseFloat(document.getElementById("rc-beta").value) };
    const r = await api(`/v1/lab/recalibrate/${payload.model_id}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload) });
    document.getElementById("rc-result").innerHTML = `<div class="ok-note" style="margin-top:12px">
      <strong>${esc(r.model)}</strong> on ${esc(r.sample)}: PD
      <span class="num">${r.pd_before_percent}%</span> → <span class="num">${r.pd_after_percent}%</span>
      (<strong>${r.delta_pp > 0 ? "+" : ""}${r.delta_pp} pp</strong>).<br>${esc(r.note)}</div>`;
  });
  document.getElementById("am-run").addEventListener("click", async () => {
    let weights;
    try { weights = JSON.parse(document.getElementById("am-weights").value); }
    catch (e) { toast("Feature weights JSON invalid"); return; }
    await api("/v1/lab/models", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: document.getElementById("am-id").value.trim(),
        name: document.getElementById("am-name").value.trim(), feature_weights: weights }) });
    toast("Test challenger registered (shadow, zero weight)");
    renderDemoMaintenance(document.getElementById("demo-tab-body"));
  });
  renderGovernedModels(document.getElementById("gm-host"));
  renderMlPromotion(document.getElementById("mlp-host"));
  renderEbmModels(document.getElementById("ebm-host"));
}

/* ---- ML/EBM promotion (Phase 4, v0.26.0): the enforced gate + governed
   promotion of a GBM/RF/EBM challenger to production decision weight. ---- */
function _gateBadge(g) {
  if (g.promoted) return '<span class="tag" style="background:var(--risk-low);color:#fff">● promoted</span>';
  if (g.passed) return g.cautions.length
    ? '<span class="tag boundary">gate: pass (caution)</span>'
    : '<span class="tag" style="background:#1f8a4c;color:#fff">gate: pass</span>';
  return '<span class="tag" style="background:var(--risk-high);color:#fff">gate: blocked</span>';
}

async function renderMlPromotion(host) {
  if (!host) return;
  const snap = await api("/v1/ml-promotion");
  const isLive = ENV === "live";
  const gates = snap.gate_evaluations || [];
  const pending = (snap.pending || []).filter(p => p.status === "pending");

  const cards = gates.map(g => {
    const crit = (g.criteria || []).map(c => {
      const col = c.status === "pass" ? "var(--risk-low)"
        : c.status === "caution" ? "#c77d00" : "var(--risk-high)";
      const mark = c.status === "pass" ? "✓" : c.status === "caution" ? "⚠" : "✗";
      return `<li><span style="color:${col};font-weight:700">${mark}</span> <b>${esc(c.criterion)}</b> — ${esc(c.detail)}</li>`;
    }).join("");
    let action;
    if (g.promoted) {
      action = `<button class="btn-mini" data-mlp-demote="${esc(g.model_id)}">Demote to shadow</button>`;
    } else if (g.passed) {
      action = `<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px">
        <select class="mlp-basis" data-m="${esc(g.model_id)}" style="padding:5px;border:1px solid var(--line);border-radius:6px">
          <option value="confidence">weight: confidence-blended</option>
          <option value="fixed">weight: fixed cap</option></select>
        <input class="mlp-wval" data-m="${esc(g.model_id)}" type="number" step="0.05" min="0.01" max="${snap.max_fixed_weight}"
          placeholder="≤ ${snap.max_fixed_weight}" style="width:90px;padding:5px;border:1px solid var(--line);border-radius:6px" disabled>
        <input class="mlp-author" data-m="${esc(g.model_id)}" placeholder="author" style="width:100px;padding:5px;border:1px solid var(--line);border-radius:6px">
        <button class="btn-mini" data-mlp-promote="${esc(g.model_id)}" data-kind="${esc(g.kind)}">Promote${isLive ? " (dual control)" : ""}</button>
      </div>`;
    } else {
      action = `<div class="muted" style="margin-top:6px">Blocked: ${g.blocking.map(esc).join("; ")}.
        ${g.blocking.includes("Calibration (mandatory)")
          ? "Submit &amp; activate a governed calibration for this model first (Calibration screen)." : ""}</div>`;
    }
    return `<div style="border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin-bottom:10px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <b>${esc(g.model_name)}</b> <span class="mono muted">${esc(g.model_id)} · ${esc(g.kind).toUpperCase()}</span>
        ${_gateBadge(g)}</div>
      <ul style="margin:6px 0 0;padding-left:18px;font-size:12.5px;line-height:1.5">${crit}</ul>
      ${action}</div>`;
  }).join("");

  host.innerHTML = `<div class="card">
    <h2>ML / EBM promotion — enforced gate (Phase 4)</h2>
    <p class="muted">Promoting a GBM / RF / EBM challenger from shadow (zero weight) to <b>production decision weight</b>
    is a hard, governed change. Every criterion below must pass <b>and a governed calibration must be active</b>
    (mandatory) before promotion is allowed. ${isLive
      ? "<strong>LIVE</strong>: a promotion queues for dual-control activation (author ≠ approver), and the gate is re-checked at activation."
      : "<strong>TEST</strong>: a passing promotion applies immediately in this sandbox."}
    A promoted, calibrated model then blends into the combined PD like a champion. EBM satisfies explainability natively;
    GBM/RF pass on SHAP with a caution.</p>
    ${cards || '<p class="muted">No promotable challengers.</p>'}
    ${pending.length ? `<div class="warn" style="margin-top:8px"><strong>Pending LIVE promotions (dual control):</strong><br>
      ${pending.map(p => `${esc(p.id)}: promote <span class="mono">${esc(p.model_id)}</span> by ${esc(p.author)}
        <button class="btn-mini" data-mlp-activate="${esc(p.id)}">Activate</button>`).join("<br>")}</div>` : ""}
    <div class="muted" style="margin-top:8px;font-size:11px">store v${snap.version} · fixed-weight cap ${snap.max_fixed_weight}</div>
    ${htr("promotion_gate")}
  </div>`;

  host.querySelectorAll(".mlp-basis").forEach(sel => sel.onchange = () => {
    const wv = host.querySelector(`.mlp-wval[data-m="${sel.dataset.m}"]`);
    if (wv) wv.disabled = sel.value !== "fixed";
  });
  host.querySelectorAll("[data-mlp-promote]").forEach(b => b.onclick = async () => {
    const mid = b.dataset.mlpPromote;
    const basis = host.querySelector(`.mlp-basis[data-m="${mid}"]`).value;
    const wval = host.querySelector(`.mlp-wval[data-m="${mid}"]`).value;
    const author = (host.querySelector(`.mlp-author[data-m="${mid}"]`).value || "").trim();
    if (!author) { toast("Author is required"); return; }
    const body = { kind: b.dataset.kind, weight_basis: basis, author };
    if (basis === "fixed") body.weight_value = parseFloat(wval);
    try {
      const r = await api(`/v1/ml-promotion/${mid}/promote`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      toast(r.queued ? "Queued — awaiting a second approver" : "Promoted to production");
      renderMlPromotion(host);
    } catch (e) { toast(e.message); }
  });
  host.querySelectorAll("[data-mlp-demote]").forEach(b => b.onclick = async () => {
    if (!confirm("Demote this model back to shadow (zero decision weight)?")) return;
    try { await api(`/v1/ml-promotion/${b.dataset.mlpDemote}/demote`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ actor: "risk-user" }) });
      toast("Demoted"); renderMlPromotion(host); } catch (e) { toast(e.message); }
  });
  host.querySelectorAll("[data-mlp-activate]").forEach(b => b.onclick = async () => {
    const approver = prompt("Approver name (must differ from the author):"); if (!approver) return;
    try { await api("/v1/ml-promotion/changes/activate", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ change_id: b.dataset.mlpActivate, approver }) });
      toast("Activated"); renderMlPromotion(host); } catch (e) { toast(e.message); }
  });
}

/* ---- EBM glassbox models (v0.21.0): list / score / ingest ---- */
const EBM_EXAMPLE = JSON.stringify({
  id: "ebm_custom", name: "My EBM (test)", intercept: -1.2,
  shape_functions: [
    { variable: "drc", bins: [{ lo: null, hi: 0.5, score: -0.3 }, { lo: 0.5, hi: null, score: 0.6 }] },
    { variable: "mia2_count", bins: [{ lo: null, hi: 2, score: -0.2 }, { lo: 2, hi: null, score: 0.7 }] }
  ],
  interactions: [{ vars: ["mia2_count", "drc"], a_lo: 2, b_lo: 0.6, score: 0.4, note: "compounding risk" }]
}, null, 2);

function ebmCurve(sf) {
  // shape function as a compact coloured bin strip (green lowers PD, red raises PD)
  return `<div style="margin:2px 0 8px"><div class="muted" style="font-size:12px">${esc(sf.variable)}</div>
    <div style="display:flex;gap:3px;flex-wrap:wrap">${sf.points.map(p => {
      const pos = p.score > 0;
      return `<span title="${esc(p.label)}: ${p.score}" style="font-size:11px;padding:3px 7px;border-radius:5px;
        background:${pos ? "var(--risk-high)" : "var(--risk-low)"};color:#fff">${esc(p.label)} ${p.score > 0 ? "+" : ""}${p.score}</span>`;
    }).join("")}</div></div>`;
}

async function renderEbmModels(host) {
  if (!host) return;
  if (ENV !== "test") { host.innerHTML = ""; return; }   // EBM challengers are a TEST/demo surface
  const data = await api("/v1/lab/ebm");
  const rows = data.models.map(m => `<div class="card" style="background:#F7FAFF;margin-bottom:10px">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap">
        <h3 style="margin:0">${esc(m.name)} <span class="muted mono" style="font-weight:400">${esc(m.version)}</span>
          ${m.ingested ? '<span class="tag boundary">ingested</span>' : '<span class="tag">predefined</span>'}
          <span class="tag boundary">shadow · 0 weight</span></h3>
        <span><button class="btn-mini" data-ebm-score="${esc(m.id)}">Score</button>
          ${m.ingested ? `<button class="btn-mini danger" data-ebm-del="${esc(m.id)}">✕</button>` : ""}</span>
      </div>
      <p class="muted" style="font-size:12px;margin:4px 0">${esc(m.note)}</p>
      <div style="margin-top:4px"><strong style="font-size:12px">Shape functions (contribution curves):</strong>
        ${m.shape_curves.map(ebmCurve).join("")}</div>
      ${(m.interactions || []).length ? `<div class="muted" style="font-size:12px">Interactions: ${m.interactions.map(v => esc(v.join(" × "))).join(", ")}</div>` : ""}
      <div id="ebm-score-${esc(m.id)}"></div>
    </div>`).join("");
  host.innerHTML = `<div class="card">
    <h2>EBM models — glassbox ML (v0.21.0)</h2>
    <p class="muted">Explainable Boosting Machines run as <b>shadow challengers</b> at zero decision weight (like GBM / Random Forest),
    and appear on the model-opinion dispersion panel. An EBM is an additive GAM — intercept + per-feature shape functions
    (+ selected interactions) — so every term's contribution is visible. The engine <b>ingests a pre-trained EBM's structure</b>
    (interpret.ml export); it does not train one.</p>
    ${rows}
    ${htr("ebm_shape_strips")}
    <div class="card lr-editcard" style="margin-top:6px">
      <h3 style="margin-top:0">Ingest an EBM (JSON)</h3>
      <p class="muted" style="font-size:12px">Paste a pre-trained EBM structure: intercept + shape_functions[{variable, bins[{lo,hi,score}]}] (+ optional interactions).</p>
      <textarea id="ebm-json" rows="8" class="mono" style="width:100%;padding:8px;border:1px solid var(--line);border-radius:6px">${esc(EBM_EXAMPLE)}</textarea>
      <div style="margin-top:8px"><button class="btn" id="ebm-ingest">Ingest EBM (shadow)</button>
        <span id="ebm-ingest-msg" class="muted"></span></div>
    </div></div>`;

  host.querySelectorAll("[data-ebm-score]").forEach(b => b.onclick = async () => {
    const id = b.dataset.ebmScore;
    const r = await api(`/v1/lab/ebm/${id}/score`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    document.getElementById("ebm-score-" + id).innerHTML = `<div class="ok-note" style="margin-top:8px">
      <strong>Representative score:</strong> logit ${r.logit_score} → PD <span class="num">${r.pd_percent}%</span> (${esc(r.risk_band)}).
      <table style="margin-top:6px"><thead><tr><th>Term</th><th>Bin / rule</th><th class="num">Contribution</th></tr></thead>
        <tbody>${r.term_contributions.map(t => `<tr><td>${esc(t.feature)}${t.kind === "interaction" ? ' <span class="tag boundary">×</span>' : ""}</td>
          <td class="muted">${esc(t.bin)}</td>
          <td class="num" style="color:${t.contribution > 0 ? "var(--risk-high)" : "var(--risk-low)"}">${t.contribution > 0 ? "+" : ""}${t.contribution}</td></tr>`).join("")}
          <tr><td colspan="2"><strong>Intercept</strong></td><td class="num">${r.intercept}</td></tr></tbody></table>
      <div class="muted" style="font-size:11px;margin-top:4px">Glassbox: PD is the sum of these additive terms through the logit. Shadow — zero decision weight.</div></div>`;
  });
  host.querySelectorAll("[data-ebm-del]").forEach(b => b.onclick = async () => {
    if (!confirm("Remove this ingested EBM?")) return;
    await api(`/v1/lab/ebm/${b.dataset.ebmDel}`, { method: "DELETE" }); toast("Removed"); renderEbmModels(host);
  });
  const ing = document.getElementById("ebm-ingest");
  if (ing) ing.onclick = async () => {
    const msg = document.getElementById("ebm-ingest-msg");
    let ebm; try { ebm = JSON.parse(document.getElementById("ebm-json").value); }
    catch (e) { msg.textContent = "Invalid JSON."; return; }
    try {
      await api("/v1/lab/ebm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ebm }) });
      toast("EBM ingested (shadow)"); renderEbmModels(host);
    } catch (e) { msg.textContent = e.message; }
  };
}

/* ---- Governed model management (v0.20.0): edit / on-off / promote ---- */
let gmEditing = null;
const gmVarName = (vars, id) => (vars.find(x => x.id === id) || {}).name || id;

async function renderGovernedModels(host) {
  if (!host) return;
  const snap = await api("/v1/models/store");
  const vars = (await api("/v1/variables")).variables || [];
  const isLive = ENV === "live";
  const rows = snap.models.map(m => `<tr>
      <td>${esc(m.name)} ${m.edited ? '<span class="tag boundary">edited</span>' : ""}</td>
      <td class="mono">${esc(m.version)}</td>
      <td><span class="tag ${m.role === "production" ? "" : "boundary"}">${esc(m.role)}</span></td>
      <td>${m.enabled ? '<span style="color:var(--risk-low);font-weight:700">● on</span>' : '<span style="color:var(--risk-high);font-weight:700">○ off</span>'}</td>
      <td>
        <button class="btn-mini" data-gm-toggle="${m.id}" data-on="${m.enabled ? 0 : 1}">${m.enabled ? "Turn off" : "Turn on"}</button>
        <button class="btn-mini" data-gm-role="${m.id}" data-role="${m.role === "production" ? "shadow" : "production"}">${m.role === "production" ? "Demote" : "Promote"}</button>
        <button class="btn-mini" data-gm-edit="${m.id}">✎ Edit</button>
      </td></tr>`).join("");
  const pending = (snap.pending || []).filter(p => p.status === "pending");
  host.innerHTML = `<div class="card">
    <h2>Governed model management ${tip ? "" : ""}</h2>
    <p class="muted">Edit a model's intercept, coefficients and explanatory variables, turn models on/off, and
    promote a shadow challenger to production. ${isLive
      ? "<strong>LIVE</strong>: each change queues for dual-control activation (author ≠ approver)."
      : "<strong>TEST</strong>: changes apply immediately in this sandbox."} The code registry remains the safe baseline.</p>
    <table><thead><tr><th>Model</th><th>Version</th><th>Role</th><th>On/off</th><th>Actions</th></tr></thead>
      <tbody>${rows}</tbody></table>
    ${pending.length ? `<div class="warn" style="margin-top:8px"><strong>Pending LIVE changes (dual control):</strong><br>
      ${pending.map(p => `${esc(p.id)}: ${esc(p.action)} <span class="mono">${esc(p.model_id)}</span> by ${esc(p.author)}
        <button class="btn-mini" data-gm-activate="${esc(p.id)}">Activate</button>`).join("<br>")}</div>` : ""}
    <div style="margin-top:8px"><button class="btn ghost" id="gm-reset">Reset overrides</button>
      <span class="muted">store v${snap.version}</span></div>
    <div id="gm-editor"></div></div>`;

  host.querySelectorAll("[data-gm-toggle]").forEach(b => b.onclick = async () => {
    try { await api(`/v1/models/${b.dataset.gmToggle}/toggle`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled: b.dataset.on === "1" }) });
      toast("Updated"); renderGovernedModels(host); } catch (e) { alert(e.message); } });
  host.querySelectorAll("[data-gm-role]").forEach(b => b.onclick = async () => {
    try { await api(`/v1/models/${b.dataset.gmRole}/role`, { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: b.dataset.role }) });
      toast("Updated"); renderGovernedModels(host); } catch (e) { alert(e.message); } });
  host.querySelectorAll("[data-gm-activate]").forEach(b => b.onclick = async () => {
    const approver = prompt("Approver name (must differ from the author):"); if (!approver) return;
    try { await api("/v1/models/changes/activate", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ change_id: b.dataset.gmActivate, approver }) });
      toast("Activated"); renderGovernedModels(host); } catch (e) { alert(e.message); } });
  const reset = host.querySelector("#gm-reset");
  if (reset) reset.onclick = async () => {
    if (!confirm("Reset all model overrides in this environment to the code defaults?")) return;
    await api("/v1/models/reset", { method: "POST" }); toast("Reset to defaults"); renderGovernedModels(host); };
  host.querySelectorAll("[data-gm-edit]").forEach(b => b.onclick = () => {
    const m = snap.models.find(x => x.id === b.dataset.gmEdit);
    gmEditing = { id: m.id, name: m.name, intercept: m.intercept, coefficients: { ...m.coefficients }, removed: [] };
    renderGmEditor(host, vars, isLive);
  });
}

function renderGmEditor(host, vars, isLive) {
  const ed = host.querySelector("#gm-editor"); if (!ed) return;
  const e = gmEditing;
  const coefRows = Object.entries(e.coefficients).map(([v, c]) => `
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
      <span style="flex:1">${esc(gmVarName(vars, v))} <span class="muted mono">${esc(v)}</span></span>
      <input class="gm-coef" data-v="${esc(v)}" type="number" step="0.001" value="${c}" style="width:120px;padding:5px 7px;border:1px solid var(--line);border-radius:6px">
      <button class="btn-mini danger" data-gm-rmvar="${esc(v)}" title="Remove variable">✕</button></div>`).join("");
  const avail = vars.filter(x => !(x.id in e.coefficients));
  ed.innerHTML = `<div class="card lr-editcard" style="margin-top:12px">
    <h3 style="margin-top:0">Edit model: ${esc(e.name)} <span class="muted" style="font-weight:400">— ${isLive ? "proposes a LIVE change" : "applies in TEST"}</span></h3>
    <label>Intercept</label>
    <input id="gm-intercept" type="number" step="0.001" value="${e.intercept}" style="width:160px;padding:6px 8px;border:1px solid var(--line);border-radius:6px">
    <h3>Coefficients (β on WOE‑transformed variables)</h3>
    ${coefRows || '<p class="muted">No coefficients.</p>'}
    <div style="margin-top:8px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <select id="gm-addvar" style="padding:6px 8px;border:1px solid var(--line);border-radius:6px">
        <option value="">+ add explanatory variable…</option>
        ${avail.map(x => `<option value="${esc(x.id)}">${esc(x.name)} (${esc(x.id)})</option>`).join("")}</select>
      <input id="gm-addcoef" type="number" step="0.001" placeholder="β" style="width:90px;padding:6px 8px;border:1px solid var(--line);border-radius:6px">
      <button class="btn-mini" id="gm-addbtn">Add</button></div>
    <div style="margin-top:12px">
      <button class="btn secondary" id="gm-sim">Simulate impact</button>
      <button class="btn" id="gm-apply">${isLive ? "Propose change (dual control)" : "Apply (TEST)"}</button>
      <button class="btn ghost" id="gm-cancel">Cancel</button></div>
    <div id="gm-sim-result"></div></div>`;

  ed.querySelectorAll(".gm-coef").forEach(i => i.onchange = () => { e.coefficients[i.dataset.v] = parseFloat(i.value); });
  ed.querySelector("#gm-intercept").onchange = function () { e.intercept = parseFloat(this.value); };
  ed.querySelectorAll("[data-gm-rmvar]").forEach(b => b.onclick = () => {
    const v = b.dataset.gmRmvar; delete e.coefficients[v]; if (!e.removed.includes(v)) e.removed.push(v);
    renderGmEditor(host, vars, isLive); });
  ed.querySelector("#gm-addbtn").onclick = () => {
    const v = ed.querySelector("#gm-addvar").value, c = parseFloat(ed.querySelector("#gm-addcoef").value);
    if (!v || isNaN(c)) { toast("Pick a variable and a β"); return; }
    e.coefficients[v] = c; e.removed = e.removed.filter(x => x !== v); renderGmEditor(host, vars, isLive); };
  ed.querySelector("#gm-cancel").onclick = () => { gmEditing = null; ed.innerHTML = ""; };
  ed.querySelector("#gm-sim").onclick = async () => {
    const r = await api(`/v1/models/${e.id}/simulate`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intercept: e.intercept, coefficients: e.coefficients }) });
    ed.querySelector("#gm-sim-result").innerHTML = `<div class="ok-note" style="margin-top:10px">
      <strong>${esc(r.model)}</strong> — representative PD <span class="num">${r.pd_before_percent}%</span> →
      <span class="num">${r.pd_after_percent}%</span> (<strong>${r.delta_pp > 0 ? "+" : ""}${r.delta_pp} pp</strong>).<br>
      <span class="muted">${esc(r.note)}</span></div>`;
  };
  ed.querySelector("#gm-apply").onclick = async () => {
    try {
      const res = await api(`/v1/models/${e.id}/edit`, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ intercept: e.intercept, coefficients: e.coefficients, removed_vars: e.removed }) });
      toast(res.queued ? "LIVE change queued for activation" : "Applied in TEST"); gmEditing = null;
      renderGovernedModels(host);
    } catch (err) { alert(err.message); }
  };
}

/* ---- Demo tab: cost-sensitive policy simulator ---- */
async function renderDemoCost(body) {
  body.innerHTML = `
    <div class="card">
      <h2>Cost-sensitive policy simulator (Ref. Part I)</h2>
      <p class="muted">The Youden Index gives a statistical baseline; the cost ratio and economic posture move
      the approval cutoff. A false negative (approving a future default) is costly to the fund; a false positive
      (rejecting a viable MSME) is costly to the developmental mandate. Vary the balance and watch the cutoff and
      the accept/refer/decline mix across the current environment's decision population shift.</p>
      <div class="grid cols-3">
        <div class="field"><label>Cost of a false negative (relative)</label><input id="cs-fn" type="number" step="0.5" value="5"></div>
        <div class="field"><label>Cost of a false positive (relative)</label><input id="cs-fp" type="number" step="0.5" value="1"></div>
        <div class="field"><label>Economic posture</label><select id="cs-posture">
          <option value="cautious">Cautious (fund preservation)</option>
          <option value="neutral" selected>Neutral (cost-optimised baseline)</option>
          <option value="inclusive">Inclusive (mandate / growth)</option></select></div>
      </div>
      <button class="btn" id="cs-run">Compute cutoff & simulate</button>
      <div id="cs-result"></div>
    </div>
    <div class="card"><h2>Cost curve — lane mix vs cost ratio</h2>
      <p class="muted">As the cost of a missed default rises relative to a wrongful rejection, the optimised cutoff
        falls and approvals tighten. Tracks the <strong id="cc-posture">neutral</strong> posture above.</p>
      <div id="cs-curve"></div>
      ${htr("cost_curve")}
    </div>`;
  const drawCurve = async () => {
    const posture = document.getElementById("cs-posture").value;
    document.getElementById("cc-posture").textContent = posture;
    const d = await api("/v1/lab/cost-curve?posture=" + encodeURIComponent(posture));
    const ser = [
      { label: "Accept", color: "var(--risk-low)", points: d.points.map(p => ({ x: p.cost_ratio, y: p.accept_rate })) },
      { label: "Refer", color: "var(--risk-med-high)", points: d.points.map(p => ({ x: p.cost_ratio, y: p.refer_rate })) },
      { label: "Decline", color: "var(--risk-high)", points: d.points.map(p => ({ x: p.cost_ratio, y: p.decline_rate })) },
    ];
    document.getElementById("cs-curve").innerHTML = `
      <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12px;color:var(--slate);margin-bottom:4px">
        ${ser.map(s => `<span><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${s.color}"></span> ${s.label}</span>`).join("")}
      </div>
      ${Charts.lineChart(ser, { xMax: 12, yMax: 100, yUnit: "%", xTicks: [1, 2, 4, 6, 8, 10, 12],
        xLabel: "cost ratio (FN : FP)", title: "Lane mix vs cost ratio",
        aria: "Accept, refer and decline rates as the cost ratio rises from 1 to 12." })}`;
  };
  const run = async () => {
    const payload = { cost_fn: parseFloat(document.getElementById("cs-fn").value),
      cost_fp: parseFloat(document.getElementById("cs-fp").value),
      posture: document.getElementById("cs-posture").value };
    const r = await api("/v1/lab/cost-simulate", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const c = r.cutoff, s = r.simulation;
    document.getElementById("cs-result").innerHTML = `
      <div class="grid cols-2" style="margin-top:14px">
        <div>
          <h3>Resulting cutoff</h3>
          <dl class="kv">
            <dt>Cost ratio (FN:FP)</dt><dd>${c.ratio} : 1</dd>
            <dt>Youden baseline</dt><dd>${(c.youden_baseline*100).toFixed(0)}%</dd>
            <dt>Cost shift</dt><dd>${(c.cost_shift*100).toFixed(1)} pp</dd>
            <dt>Approval cutoff</dt><dd><strong>${(c.approval_cutoff*100).toFixed(1)}%</strong></dd>
            <dt>Grey-zone band</dt><dd>${(c.grey_zone_low*100).toFixed(1)}% – ${(c.grey_zone_high*100).toFixed(1)}%</dd>
          </dl>
          <p class="muted">${esc(c.interpretation)}</p>
        </div>
        <div>
          <h3>Lane mix across ${r.population} applications</h3>
          <table><tbody>
            <tr><td>Auto-accept</td><td class="num">${s.accept}</td><td class="num">${s.accept_rate}%</td></tr>
            <tr><td>Refer (grey zone)</td><td class="num">${s.refer}</td><td class="num">${s.refer_rate}%</td></tr>
            <tr><td>Decline / escalate</td><td class="num">${s.decline}</td><td class="num">${s.decline_rate}%</td></tr>
          </tbody></table>
          <dl class="kv">
            <dt>Expected loss</dt><dd>RM ${Number(s.expected_loss).toLocaleString()}</dd>
            <dt>Expected fee income</dt><dd>RM ${Number(s.expected_fee_income).toLocaleString()}</dd>
            <dt>Net financial value</dt><dd>RM ${Number(s.net_financial_value).toLocaleString()}</dd>
            <dt>Developmental reach</dt><dd>${s.developmental_reach} approvals above 5% PD</dd>
          </dl>
        </div>
      </div>`;
  };
  document.getElementById("cs-run").addEventListener("click", run);
  document.getElementById("cs-posture").addEventListener("change", drawCurve);
  run();
  drawCurve();
}

/* ---- Demo tab: review escalation ---- */
async function renderDemoEscalation(body) {
  const reviews = (await api("/v1/reviews?status=pending")).reviews;
  body.innerHTML = `
    <div class="card">
      <h2>Human-review escalation & authority matrix (Ref. J.8 / H.7)</h2>
      <p class="muted">Approval authority scales with risk: a delegated officer cannot sign off a
      committee-level exception. Run a referred sample (e.g. <strong>S30</strong> committee escalation) from the
      Samples tab, then process it here.</p>
      <table><thead><tr><th>Case</th><th>Applicant</th><th class="num">PD</th><th>Required authority</th><th></th></tr></thead>
      <tbody>${reviews.length ? reviews.map(r => {
        const p = r.review_pack; const a = (p.required_authority || {});
        return `<tr>
          <td class="mono">${esc(r.application_id)}</td>
          <td>${esc(p.application_summary.applicant_name)}</td>
          <td class="num">${pdFmt(p.combined.pd_percent)}</td>
          <td><strong>${esc(a.tier || "—")}</strong><div class="muted">${esc(a.reason || "")}</div></td>
          <td><button class="btn" data-esc="${esc(r.application_id)}">Escalate to committee</button>
              <a class="btn ghost" href="#/decision/${esc(r.application_id)}">open</a></td>
        </tr>`; }).join("") : `<tr><td colspan="5" class="empty">No pending test reviews. Run a referred sample first.</td></tr>`}
      </tbody></table>
    </div>`;
  document.querySelectorAll("[data-esc]").forEach(b =>
    b.addEventListener("click", async () => {
      const res = await api(`/v1/reviews/${b.dataset.esc}/outcome`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome: "escalate_committee",
          rationale: "Risk and developmental factors exceed delegated authority; referred to committee for decision.",
          reviewer: "credit-officer" }) });
      toast(`Escalated to: ${res.escalated_to}`);
      renderDemoEscalation(document.getElementById("demo-tab-body"));
    }));
}

/* ---- Demo tab: monitoring & evidence (B2/B3/B4, C1) ---- */
/* ---- Demo tab: calibration (governed ingestion, v0.7.0) ---- */
async function renderDemoCalibration(body) {
  const render = async () => {
    const active = await api("/v1/calibration/active?env=test");
    const activeRows = Object.entries(active.active || {}).map(([k, c]) =>
      `<tr><td>${esc(k)}</td><td>${esc(c.method)}</td><td class="mono">${esc(c.version)}</td>
        <td>${esc(c.approved_by || "")}</td></tr>`).join("");
    const pending = (active.pending_candidates || []).map(c =>
      `<tr><td class="mono">${esc(c.id)}</td><td>${esc(c.model_id)} / ${esc(c.segment)}</td>
        <td>${esc(c.method)}</td><td>${esc(c.author)}</td>
        <td><button class="btn ghost" data-sim="${esc(c.id)}">simulate</button>
            <input data-appr="${esc(c.id)}" placeholder="approver" style="width:90px">
            <button class="btn" data-approve="${esc(c.id)}">approve</button></td></tr>`).join("");
    body.innerHTML = `
      <div class="card">
        <h2>Calibration — governed ingestion</h2>
        <p class="muted">The production scorecards were trained on a ~36% bad-rate sample but run on a ~12%
        portfolio, so raw PDs over-state risk. A calibration is submitted, validated, simulated, then activated
        by a <strong>second approver</strong> (dual control), versioned and audited. Default is
        <strong>uncalibrated (raw)</strong> until activated. (TEST sandbox.)</p>
        <div class="actions">
          <button class="btn" id="cal-illus">Submit illustrative Platt candidate (bank, ~36%→~12%)</button>
          <button class="btn secondary" id="cal-refresh">Refresh</button>
        </div>
        <div id="cal-sim"></div>
      </div>
      <div class="grid cols-2">
        <div class="card"><h2>Active calibrations</h2>
          <table><thead><tr><th>Model/segment</th><th>Method</th><th>Version</th><th>Approved by</th></tr></thead>
          <tbody>${activeRows || `<tr><td colspan="4" class="muted">none — all models uncalibrated (raw)</td></tr>`}</tbody></table>
        </div>
        <div class="card"><h2>Pending candidates</h2>
          <table><thead><tr><th>ID</th><th>Target</th><th>Method</th><th>Author</th><th>Action</th></tr></thead>
          <tbody>${pending || `<tr><td colspan="5" class="muted">none</td></tr>`}</tbody></table>
        </div>
      </div>`;

    document.getElementById("cal-illus").addEventListener("click", async () => {
      try {
        await api("/v1/calibration/candidates?env=test", { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model_id: "bank", segment: "ALL", method: "platt",
            params: { alpha: -1.41, beta: 1.0 }, author: "ds-analyst",
            fit_dataset: "validation_2026H1",
            golden: [{ raw: 0.36, expected: 0.12, tol: 0.02 }] }) });
        toast("Candidate submitted & validated"); render();
      } catch (e) { toast(e.message); }
    });
    document.getElementById("cal-refresh").addEventListener("click", render);
    document.querySelectorAll("[data-sim]").forEach(b => b.addEventListener("click", async () => {
      const r = await api(`/v1/calibration/candidates/${b.dataset.sim}/simulate?env=test`, { method: "POST" });
      const cm = (r.curve || []).reduce((a, p) => Math.max(a, p.raw_percent, p.calibrated_percent), 0);
      const cMax = Math.min(100, Math.max(40, Math.ceil(cm / 10) * 10));
      document.getElementById("cal-sim").innerHTML = `<div class="ok-note" style="margin-top:12px">
        <strong>Change impact (${esc(r.model_id)}):</strong> mean PD
        <span class="num">${r.shift.mean_raw_percent}%</span> →
        <strong class="num">${r.shift.mean_calibrated_percent}%</strong> over ${r.shift.n} samples.
        ${esc(r.note)}</div>
        ${r.curve ? `<div style="margin-top:8px"><div class="muted" style="margin-bottom:2px">Calibration curve — raw → calibrated (dashed = no change)</div>
          ${Charts.lineChart([{ label: "calibrated", color: "var(--cgc-blue)",
            points: r.curve.map(p => ({ x: p.raw_percent, y: p.calibrated_percent })) }],
            { xMax: cMax, yMax: cMax, yUnit: "%", xTicks: [0, cMax / 4, cMax / 2, cMax * 3 / 4, cMax].map(v => Math.round(v)),
              refLine: true, xLabel: "raw PD %", title: "Calibration transfer curve",
              aria: "Calibrated PD versus raw PD; the curve sits below the no-change diagonal." })}${htr("calibration_curve")}</div>` : ""}`;
    }));
    document.querySelectorAll("[data-approve]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.approve;
      const approver = document.querySelector(`[data-appr="${id}"]`).value.trim();
      try {
        await api(`/v1/calibration/candidates/${id}/approve?env=test`, { method: "POST",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approver }) });
        toast("Activated (dual-control) — bank model now calibrated in TEST"); render();
      } catch (e) { toast(e.message); }
    }));
  };
  await render();
}

const RI_GREY = { applicant_name: "Grey-zone Co", requested_amount: 150000,
  bank_inputs: { mia2_count: 1, state: "selangor", avg_credit_amount_percent: 70,
    constitution: "sdn_bhd", avg_low_balance_percent: 120, drc: 0.45 } };

async function renderDemoRejectInference(body) {
  const render = async () => {
    const reg = await api("/v1/reject-inference/register?env=test");
    const pilot = await api("/v1/reject-inference/pilot?env=test");
    const gate = await api("/v1/reject-inference/gate?env=test");
    const s = reg.summary || {};
    const regRows = (reg.rows || []).slice(0, 12).map(r =>
      `<tr><td class="mono">${esc(r.application_id || "")}</td><td>${esc(r.outcome || "")}</td>
        <td>${esc(r.risk_band || "")}</td><td class="num">${r.pd_percent ?? ""}</td>
        <td>${r.near_boundary ? "near-boundary" : (r.out_of_distribution ? "OOD" : "")}</td>
        <td>${esc(r.followup_status || "pending")}</td></tr>`).join("");
    const active = pilot.active;
    const arms = pilot.enrolment_by_arm || {};
    const pending = (pilot.pending_candidates || []).map(c =>
      `<tr><td class="mono">${esc(c.id)}</td><td>rate ${c.config.sampling_rate}, cap ${c.config.max_exposure}</td>
        <td>${esc(c.author)}</td>
        <td><input data-pappr="${esc(c.id)}" placeholder="approver" style="width:90px">
            <button class="btn" data-papprove="${esc(c.id)}">approve</button></td></tr>`).join("");
    const gpend = (gate.pending_candidates || []).map(c =>
      `<tr><td class="mono">${esc(c.id)}</td><td>${esc(c.author)}</td>
        <td><input data-gappr="${esc(c.id)}" placeholder="approver" style="width:90px">
            <button class="btn" data-gapprove="${esc(c.id)}">approve & open</button></td></tr>`).join("");
    body.innerHTML = `
      <div class="card">
        <h2>Reject inference — governed scaffolding</h2>
        <p class="muted">The scorecards only ever see <em>accepted, matured</em> facilities; the rejected
        population is the missing half. The engine doesn't model reject inference — it provides the auditable
        apparatus: a <strong>reject-population register</strong> to export for DS, a <strong>controlled pilot</strong>
        that approves a randomised, capped slice of grey-zone Refers to observe their true outcome, and a
        <strong>deployment gate</strong> that stays closed until evidence is in. (TEST sandbox.)</p>
        <div class="actions">
          <button class="btn" id="ri-seed">Seed a grey-zone applicant (→ Refer)</button>
          <a class="btn ghost" href="/v1/reject-inference/register/export?env=test&fmt=csv" target="_blank">Export register (CSV)</a>
          <button class="btn secondary" id="ri-refresh">Refresh</button>
        </div>
      </div>
      <div class="card"><h2>Reject-population register</h2>
        <p class="muted">Retained: <strong>${s.total_retained || 0}</strong> ·
          near-boundary ${s.near_boundary || 0} · OOD ${s.out_of_distribution || 0} ·
          follow-up complete ${s.followup_completeness_percent || 0}%</p>
        <table><thead><tr><th>Application</th><th>Outcome</th><th>Band</th><th>PD%</th><th>Flag</th><th>Follow-up</th></tr></thead>
        <tbody>${regRows || `<tr><td colspan="6" class="muted">empty — seed a grey-zone applicant above</td></tr>`}</tbody></table>
        ${htr("reject_inference")}
      </div>
      <div class="grid cols-2">
        <div class="card"><h2>Controlled pilot ${active ? `<span class="env-badge test">ACTIVE ${esc(active.version)}</span>` : ""}</h2>
          ${active
            ? `<p class="muted">Approving a randomised <strong>${(active.sampling_rate*100).toFixed(0)}%</strong>
                 of grey-zone Refers; exposure <strong>${pilot.exposure_used}/${active.max_exposure}</strong>.
                 Arms: ${Object.entries(arms).map(([k,v])=>`${esc(k)} ${v}`).join(", ") || "none yet"}.</p>
               <div class="actions"><input id="ri-stop-actor" placeholder="actor" style="width:90px">
                 <button class="btn danger" id="ri-stop">Stop pilot (kill-switch)</button></div>`
            : `<p class="muted">No active pilot. Submit a small illustrative pilot, then a
                 <strong>second approver</strong> activates it (dual control).</p>
               <div class="actions"><button class="btn" id="ri-pilot-submit">Submit illustrative pilot (25%, cap 50)</button></div>
               <table><thead><tr><th>ID</th><th>Config</th><th>Author</th><th>Approve</th></tr></thead>
               <tbody>${pending || `<tr><td colspan="4" class="muted">none</td></tr>`}</tbody></table>`}
        </div>
        <div class="card"><h2>Deployment gate
          <span class="env-badge ${gate.open ? "live" : "test"}">${gate.open ? "OPEN" : "CLOSED"}</span></h2>
          <p class="muted">Must be OPEN before any reject-inference-derived model may influence decisions.
            Requires the full evidence pack + a second approver.</p>
          ${gate.open
            ? `<div class="actions"><input id="ri-gclose-actor" placeholder="actor" style="width:90px">
                 <button class="btn danger" id="ri-gclose">Close gate</button></div>`
            : `<div class="actions"><button class="btn" id="ri-gate-submit">Submit evidence pack</button></div>
               <table><thead><tr><th>ID</th><th>Author</th><th>Approve</th></tr></thead>
               <tbody>${gpend || `<tr><td colspan="3" class="muted">none</td></tr>`}</tbody></table>`}
        </div>
      </div>`;

    document.getElementById("ri-seed").addEventListener("click", async () => {
      try {
        await api("/v1/assessments?env=test", { method: "POST",
          headers: { "Content-Type": "application/json" }, body: JSON.stringify(RI_GREY) });
        toast("Grey-zone applicant scored in TEST"); render();
      } catch (e) { toast(e.message); }
    });
    document.getElementById("ri-refresh").addEventListener("click", render);
    const submitBtn = document.getElementById("ri-pilot-submit");
    if (submitBtn) submitBtn.addEventListener("click", async () => {
      try {
        await api("/v1/reject-inference/pilot/candidates?env=test", { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sampling_rate: 0.25, outcomes: ["Refer"], pd_lo: 0.0, pd_hi: 1.0,
            treatment_fraction: 1.0, max_exposure: 50,
            kill_criteria: "stop if pilot bad-rate exceeds plan by 50%", author: "ri-lead" }) });
        toast("Pilot submitted & validated"); render();
      } catch (e) { toast(e.message); }
    });
    const stopBtn = document.getElementById("ri-stop");
    if (stopBtn) stopBtn.addEventListener("click", async () => {
      const actor = document.getElementById("ri-stop-actor").value.trim() || "risk-officer";
      try { await api("/v1/reject-inference/pilot/stop?env=test", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ actor, reason: "manual stop (demo)" }) });
        toast("Pilot stopped"); render(); } catch (e) { toast(e.message); }
    });
    document.querySelectorAll("[data-papprove]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.papprove;
      const approver = document.querySelector(`[data-pappr="${id}"]`).value.trim();
      try { await api(`/v1/reject-inference/pilot/candidates/${id}/approve?env=test`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approver }) });
        toast("Pilot activated (dual control)"); render(); } catch (e) { toast(e.message); }
    }));
    const gsubmit = document.getElementById("ri-gate-submit");
    if (gsubmit) gsubmit.addEventListener("click", async () => {
      try {
        await api("/v1/reject-inference/gate/candidates?env=test", { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ author: "ds-lead", evidence: {
            methodology: "Reweighting + augmentation (documented)",
            holdout_performance: "AUC 0.71 incl. pilot outcomes",
            backtest: "Stable across 2025H2–2026H1",
            fair_lending_review: "No adverse impact identified" } }) });
        toast("Evidence pack submitted"); render();
      } catch (e) { toast(e.message); }
    });
    document.querySelectorAll("[data-gapprove]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.gapprove;
      const approver = document.querySelector(`[data-gappr="${id}"]`).value.trim();
      try { await api(`/v1/reject-inference/gate/candidates/${id}/approve?env=test`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approver }) });
        toast("Deployment gate OPENED (dual control)"); render(); } catch (e) { toast(e.message); }
    }));
    const gclose = document.getElementById("ri-gclose");
    if (gclose) gclose.addEventListener("click", async () => {
      const actor = document.getElementById("ri-gclose-actor").value.trim() || "risk-officer";
      try { await api("/v1/reject-inference/gate/close?env=test", { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ actor, reason: "manual close (demo)" }) });
        toast("Gate closed"); render(); } catch (e) { toast(e.message); }
    });
  };
  await render();
}

async function renderDemoMonitoring(body) {
  body.innerHTML = `
    <div class="card">
      <h2>Production monitoring & evidence</h2>
      <p class="muted">The evidence surfaces the engine needs to <em>earn</em> automated decisioning. They
      compute what's available now (lane mix, override/overlay rates, segment distributions) and report
      outcome-dependent metrics (observed default, Brier, calibration error) only once realised outcomes are
      recorded — otherwise they honestly show <strong>insufficient data</strong>.</p>
      <div class="actions">
        <button class="btn" id="mon-seed">Populate test data (run all + label outcomes)</button>
        <button class="btn secondary" id="mon-refresh">Refresh</button>
      </div>
    </div>
    <div id="mon-body"><p class="muted">Click <strong>Refresh</strong> (or populate first).</p></div>`;

  const load = async () => {
    const box = document.getElementById("mon-body");
    box.innerHTML = `<p class="muted">Loading…</p>`;
    const [seg, conf, ov] = await Promise.all([
      api("/v1/monitoring/segments"), api("/v1/monitoring/confidence"), api("/v1/monitoring/overlays"),
    ]);
    const gate = await api("/v1/lab/promotion-gate/gbm_behaviour");
    const segRows = (seg.by.data_source || []).map(r => `<tr><td>${esc(r.segment)}</td>
      <td class="num">${r.total}</td><td class="num">${r.accept_rate}%</td><td class="num">${r.refer_rate}%</td>
      <td class="num">${r.observed_default_percent == null ? "—" : r.observed_default_percent + "%"}</td></tr>`).join("");
    const thinRows = (seg.by.thin_file || []).map(r => `<tr><td>${esc(r.segment)}</td>
      <td class="num">${r.total}</td><td class="num">${r.accept_rate}%</td>
      <td class="num">${r.observed_default_percent == null ? "—" : r.observed_default_percent + "%"}</td></tr>`).join("");
    let relChart = "";
    if (conf.status === "ok" && conf.buckets.length) {
      const pts = [...conf.buckets].sort((a, b) => a.predicted_pd_percent - b.predicted_pd_percent)
        .map(b => ({ x: b.predicted_pd_percent, y: b.observed_default_percent }));
      const m = Math.min(100, Math.max(10, Math.ceil(Math.max(...pts.flatMap(p => [p.x, p.y])) / 5) * 5));
      relChart = `<div style="margin-top:8px"><div class="muted" style="margin-bottom:2px">Reliability — predicted PD vs observed default (dashed = perfect)</div>
        ${Charts.lineChart([{ label: "reliability", color: "var(--cgc-blue)", points: pts }],
          { xMax: m, yMax: m, yUnit: "%", refLine: true, xLabel: "predicted PD %", title: "Reliability",
            aria: "Predicted PD versus observed default by confidence bucket." })}${htr("reliability_plot")}</div>`;
    }
    box.innerHTML = `
      <div class="grid cols-2">
        <div class="card"><h2>B3 · Segment monitoring</h2>
          <h3>By data-source availability</h3>
          <table><thead><tr><th>Segment</th><th>N</th><th>Accept</th><th>Refer</th><th>Obs. default</th></tr></thead>
            <tbody>${segRows || `<tr><td colspan="5" class="muted">no data</td></tr>`}</tbody></table>
          <h3>Thin-file vs bureau-file (inclusion)</h3>
          <table><thead><tr><th>Segment</th><th>N</th><th>Accept</th><th>Obs. default</th></tr></thead>
            <tbody>${thinRows || `<tr><td colspan="4" class="muted">no data</td></tr>`}</tbody></table>
        </div>
        <div class="card"><h2>B2 · Confidence validation</h2>
          ${conf.status === "ok" ? `<p class="muted">Brier score <strong>${conf.brier_score}</strong> over ${conf.labelled_records} labelled records.</p>
            ${relChart}
            <table><thead><tr><th>Avg conf.</th><th>Predicted PD</th><th>Observed default</th><th>Calib. error</th></tr></thead>
            <tbody>${conf.buckets.map(b => `<tr><td class="num">${b.avg_confidence}</td><td class="num">${b.predicted_pd_percent}%</td>
              <td class="num">${b.observed_default_percent}%</td><td class="num" style="color:${Math.abs(b.calibration_error_pp)>5?"var(--risk-high)":"var(--risk-low)"}">${b.calibration_error_pp} pp</td></tr>`).join("")}</tbody></table>`
            : `<div class="warn">${esc(conf.status)} — ${esc(conf.note || "")} (${conf.labelled_records} labelled)</div>`}
          <h2 style="margin-top:14px">B4 · Overlay & override</h2>
          <dl class="kv">
            <dt>Referral rate</dt><dd>${ov.referral_rate}%</dd>
            <dt>Override default rate</dt><dd>${ov.override_default_rate == null ? "awaiting outcomes" : ov.override_default_rate + "%"}</dd>
          </dl>
          <p class="muted">Referral reasons: ${Object.entries(ov.referral_reasons).map(([k,v])=>`${esc(k)} (${v})`).join(" · ") || "—"}</p>
          ${htr("monitoring_evidence")}
        </div>
      </div>
      <div class="card"><h2>C1 · ML challenger promotion gate — ${esc(gate.model)}</h2>
        <p class="muted">A shadow challenger may carry decision weight only when every criterion is met:
          <strong>${gate.criteria_met}/${gate.criteria_total}</strong> met — <span class="${gate.promotable?"match-yes":"match-no"}">${gate.promotable?"PROMOTABLE":"BLOCKED"}</span></p>
        <table><thead><tr><th>Criterion</th><th>Evidence</th><th>Threshold</th><th>Current</th><th>Met</th></tr></thead>
        <tbody>${gate.criteria.map(c => `<tr><td><strong>${esc(c.criterion)}</strong></td><td class="muted">${esc(c.evidence)}</td>
          <td>${esc(c.threshold)}</td><td>${esc(c.current)}</td><td class="${c.met?"match-yes":"match-no"}">${c.met?"✓":"✗"}</td></tr>`).join("")}</tbody></table>
        <div class="ok-note">${esc(gate.note)}</div>
      </div>`;
  };

  document.getElementById("mon-refresh").addEventListener("click", load);
  document.getElementById("mon-seed").addEventListener("click", async () => {
    toast("Running all samples and labelling synthetic outcomes…");
    const data = await api("/v1/demo/run-all", { method: "POST" });
    // label each run with a synthetic outcome (higher PD → more likely default)
    for (const r of data.results) {
      if (r.combined_pd_percent == null) continue;
      const label = (r.combined_pd_percent / 100) > (((r.id.charCodeAt(1) * 7) % 100) / 100) ? 1 : 0;
      await api(`/v1/assessments/${r.application_id}/outcome-label`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome_label: label }) });
    }
    toast("Populated — refreshing"); load();
  });
}

async function openSampleEditor(sampleId) {
  let s = { id: "", name: "", scenario: "", expected_outcome: "Refer", expected_path: "",
            tags: [], boundary: false,
            application: { applicant_name: "", requested_amount: 100000, is_msme: true,
              bank_inputs: { mia2_count: 0, state: "sarawak", avg_credit_amount_percent: 10,
                constitution: "sdn_bhd", avg_low_balance_percent: 100, drc: 4 } } };
  if (sampleId) s = await api(`/v1/demo/samples/${sampleId}`);
  const box = document.getElementById("demo-editor");
  box.innerHTML = `<div class="card">
    <h2>${sampleId ? "Edit" : "Add"} sample</h2>
    <div class="grid cols-2">
      ${field("e_id", "Sample ID", `<input id="e_id" value="${esc(s.id)}" ${sampleId ? "readonly" : ""}>`)}
      ${field("e_name", "Name", `<input id="e_name" value="${esc(s.name)}">`)}
    </div>
    ${field("e_scenario", "Scenario (what it tests)", `<input id="e_scenario" value="${esc(s.scenario)}">`)}
    <div class="grid cols-3">
      ${field("e_outcome", "Expected outcome", `<select id="e_outcome">${["Accept","Refer","Reject"].map(o => `<option ${o === s.expected_outcome ? "selected" : ""}>${o}</option>`).join("")}</select>`)}
      ${field("e_path", "Expected path", `<input id="e_path" value="${esc(s.expected_path || "")}">`)}
      ${field("e_tags", "Tags (comma-separated)", `<input id="e_tags" value="${esc((s.tags || []).join(", "))}">`)}
    </div>
    <div class="field"><label>Application JSON
      <i class="info" tabindex="0" data-tip="The application payload sent to POST /v1/assessments. Leave bank_inputs or financial_inputs as null to omit a model; set fraud_flag or is_msme:false to exercise the gate.">i</i></label>
      <textarea id="e_app" rows="14" class="mono">${esc(JSON.stringify(s.application, null, 2))}</textarea></div>
    <div class="actions">
      <button class="btn" id="e_save">Save sample</button>
      <button class="btn secondary" id="e_cancel">Cancel</button>
    </div>
  </div>`;
  box.scrollIntoView({ behavior: "smooth" });
  document.getElementById("e_cancel").addEventListener("click", () => { box.innerHTML = ""; });
  document.getElementById("e_save").addEventListener("click", async () => {
    let application;
    try { application = JSON.parse(document.getElementById("e_app").value); }
    catch (err) { toast("Application JSON is invalid: " + err.message); return; }
    const payload = {
      id: document.getElementById("e_id").value.trim(),
      name: document.getElementById("e_name").value.trim(),
      scenario: document.getElementById("e_scenario").value.trim(),
      expected_outcome: document.getElementById("e_outcome").value,
      expected_path: document.getElementById("e_path").value.trim(),
      tags: document.getElementById("e_tags").value.split(",").map(t => t.trim()).filter(Boolean),
      boundary: (s.boundary || false),
      application,
    };
    if (!payload.id || !payload.name) { toast("ID and name are required"); return; }
    try {
      await api("/v1/demo/samples", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload) });
      toast("Sample saved"); renderDemo();
    } catch (e) { toast("Save failed: " + e.message); }
  });
}

async function renderDemoPlayer(sampleId) {
  stopAutoplay();
  view.innerHTML = `<p class="muted">Running ${esc(sampleId)} through the engine…</p>`;
  const result = await api(`/v1/demo/run/${sampleId}`, { method: "POST" });
  demoPlayer = { steps: result.narration, idx: 0, appId: result.application_id,
                 sample: result.sample, timer: null, result };
  drawDemoStep();
}

function drawDemoStep() {
  const { steps, idx, appId, sample, result } = demoPlayer;
  const step = steps[idx];
  const isLast = idx === steps.length - 1;
  view.innerHTML = `
    <div class="demo-hero" style="padding:14px 22px">
      <h1 style="font-size:18px">★ ${esc(sample.name)} <span style="opacity:.8;font-weight:400">· ${esc(sample.id)} · ${esc(appId)}</span></h1>
      <p>Expected: <strong>${esc(result.expected_outcome)}</strong> · Actual:
        <strong>${esc(result.actual_outcome)}</strong>
        <span style="margin-left:8px;padding:1px 8px;border-radius:10px;background:rgba(255,255,255,.25)">
        ${result.match ? "✓ matches expected" : "✗ differs from expected"}</span></p>
    </div>

    <div class="progress-dots">
      ${steps.map((s, i) => `<div class="dot ${i === idx ? "current" : i < idx ? "done" : ""}" data-i="${i}"
        title="${esc(s.title)}">${i < idx ? "✓" : i + 1}</div>`).join("")}
    </div>

    <div class="callout">
      <div class="stepnav">
        <h2>${esc(step.title)}</h2>
        <span class="screen-ref">${esc(step.screen)}</span>
      </div>
      <div class="callout-block does"><span class="lab">What this stage does</span><p>${esc(step.what_it_does)}</p></div>
      <div class="callout-block happened"><span class="lab">What happened here</span><p>${esc(step.what_happened)}</p></div>
      <div class="callout-block effect"><span class="lab">Effect on the loan application record</span><p>${esc(step.effect)}</p></div>
      ${renderStepData(step)}
    </div>

    <div class="card">
      <div class="autoplay-bar">
        <button class="btn secondary" id="d-prev" ${idx === 0 ? "disabled" : ""}>← Back</button>
        <button class="btn" id="d-next">${isLast ? "Finish" : "Next stage →"}</button>
        <button class="btn ghost" id="d-play">${demoPlayer.timer ? "❚❚ Pause" : "▶ Auto-play"}</button>
        <span style="flex:1"></span>
        <span class="muted">Stage ${idx + 1} of ${steps.length}</span>
        <a class="btn ghost" href="#/demo">✕ Exit to library</a>
      </div>
      ${isLast ? `<div class="ok-note" style="margin-top:14px">
        Walkthrough complete. Explore the same record on the live screens:
        <a href="#/decision/${esc(appId)}">Decision view</a> ·
        open its <strong>Explain</strong> and <strong>Audit trace</strong> tabs there.
        ${result.actual_outcome === "Refer" ? `· <a href="#/reviews">Review queue</a>` : ""}
      </div>` : ""}
    </div>`;

  document.querySelectorAll(".dot").forEach(d =>
    d.addEventListener("click", () => { stopAutoplay(); demoPlayer.idx = +d.dataset.i; drawDemoStep(); }));
  document.getElementById("d-prev").addEventListener("click", () => {
    stopAutoplay(); if (demoPlayer.idx > 0) { demoPlayer.idx--; drawDemoStep(); } });
  document.getElementById("d-next").addEventListener("click", () => {
    stopAutoplay();
    if (isLast) { location.hash = "#/demo"; return; }
    demoPlayer.idx++; drawDemoStep();
  });
  document.getElementById("d-play").addEventListener("click", toggleAutoplay);
}

function toggleAutoplay() {
  if (demoPlayer.timer) { stopAutoplay(); drawDemoStep(); return; }
  demoPlayer.timer = setInterval(() => {
    if (demoPlayer.idx >= demoPlayer.steps.length - 1) { stopAutoplay(); drawDemoStep(); return; }
    demoPlayer.idx++; drawDemoStep();
  }, 4200);
  drawDemoStep();
}
function stopAutoplay() {
  if (demoPlayer.timer) { clearInterval(demoPlayer.timer); demoPlayer.timer = null; }
}

function renderStepData(step) {
  const d = step.data;
  if (!d) return "";
  const k = step.key;

  if (k === "gate") {
    return `<table style="margin-top:12px"><thead><tr><th>Check</th><th>Result</th><th>Detail</th></tr></thead>
      <tbody>${(d.checks || []).map(c => `<tr>
        <td>${esc(c.check)}</td>
        <td><span class="chip outline" style="${c.result === "FAIL" ? "color:var(--risk-high);border-color:var(--risk-high)" : c.result === "PASS" ? "color:var(--risk-low)" : ""}">${esc(c.result)}</span></td>
        <td class="muted">${esc(c.detail)}</td></tr>`).join("")}</tbody></table>`;
  }
  if (k && k.startsWith("scoring_")) {
    const rows = (d.variables || []).map(v => `<tr>
      <td>${esc(v.name)}</td>
      <td class="num">${v.raw_value == null ? "<span class='muted'>missing</span>" : esc(v.raw_value)}</td>
      <td>${esc(v.bin || "unresolved")}</td>
      <td class="num">${v.woe == null ? "—" : v.woe}</td>
      <td class="num">${v.coefficient}</td>
      <td class="num" style="color:${v.contribution > 0 ? "var(--risk-high)" : "var(--risk-low)"}">${v.contribution == null ? "—" : v.contribution.toFixed(4)}</td>
      <td class="muted">${esc((v.flags || []).join(", "))}</td></tr>`).join("");
    return `<table style="margin-top:12px"><thead><tr><th>Variable</th><th>Raw</th><th>WOE bin</th>
      <th class="num">WOE</th><th class="num">β</th><th class="num">β×WOE</th><th>Flags</th></tr></thead>
      <tbody>${rows}</tbody></table>`;
  }
  if (k === "cutoff") {
    return `<ul class="timeline" style="margin-top:12px">${(d.decision_path || []).map(s =>
      `<li><strong>${esc(s.step)}</strong><div class="muted">${esc(s.detail)}</div></li>`).join("")}</ul>`;
  }
  if (k === "explain") {
    const rc = d.reason_codes || {};
    const drivers = (d.ranked_drivers || []).map(x => `<tr>
      <td>${esc(x.variable)}<div class="muted">${esc(x.model)}</div></td>
      <td style="color:${x.direction && x.direction.includes("increases") ? "var(--risk-high)" : "var(--risk-low)"}">${esc(x.direction)}</td>
      <td class="num">${x.weighted_influence != null ? x.weighted_influence.toFixed(4) : "—"}</td></tr>`).join("");
    return `<div class="grid cols-2" style="margin-top:12px">
      <div><h3>Reason codes — credit officer</h3><p>${(rc.credit_officer || []).map(esc).join("<br>") || "—"}</p>
        <h3>Applicant-facing</h3><p>${(rc.applicant_facing || []).map(esc).join("<br>") || "—"}</p></div>
      <div><h3>Ranked drivers</h3><table><thead><tr><th>Factor</th><th>Direction</th><th class="num">Influence</th></tr></thead>
        <tbody>${drivers || `<tr><td colspan="3" class="muted">none</td></tr>`}</tbody></table></div>
    </div>`;
  }
  if (k === "diagnostics") {
    const rows = (d.models || []).map(m => `<tr>
      <td>${esc(m.model)}</td>
      <td class="num">${m.data_quality_score}</td>
      <td class="num">${m.confidence_score}</td>
      <td>${esc(m.applicability)}</td>
      <td class="muted">${(m.validity_issues || []).map(esc).join("; ") || "none"}</td></tr>`).join("");
    return `<table style="margin-top:12px"><thead><tr><th>Model</th><th class="num">Data quality</th>
      <th class="num">Confidence</th><th>Applicability</th><th>Validity flags</th></tr></thead>
      <tbody>${rows || `<tr><td colspan="5" class="muted">no models run</td></tr>`}</tbody></table>
      <p class="muted" style="margin-top:8px">Versions: ${Object.entries(d.versions || {}).map(([a, b]) => `${esc(a)}=<span class="mono">${esc(b)}</span>`).join(" · ")}</p>`;
  }
  if (k === "audit") {
    return `<p style="margin-top:10px"><a class="btn secondary" href="#/decision/${esc(demoPlayer.appId)}">Open the full audit-trace screen →</a></p>`;
  }
  // generic key/value fallback
  return `<pre class="payload" style="margin-top:12px">${esc(JSON.stringify(d, null, 2))}</pre>`;
}

/* ---------- Scheme settings (governed, MicroFlex v0.9.0) ---------- */

function _coerce(type, raw) {
  if (type === "int") return parseInt(raw, 10);
  if (type === "float" || type === "number") return Number(raw);
  if (type === "bool") return raw === "true" || raw === true;
  if (type === "list") return String(raw).split(",").map(s => s.trim()).filter(Boolean);
  return raw;
}

function _viabilityCard(v) {
  const bg = s => s === "viable" ? "#E6F4EC" : s === "marginal" ? "#FDF3E2" : "#FBEAEA";
  const fg = s => s === "viable" ? "var(--risk-low)" : s === "marginal" ? "var(--amber)" : "var(--risk-high)";
  const head = `<tr><th>PD \\ Coverage</th>${v.coverage_points.map(c =>
    `<th class="num">${c}%${c === 50 ? ' <span class="muted">(FSMY)</span>' : ""}</th>`).join("")}</tr>`;
  const rows = v.pd_points.map((pd, ri) => `<tr>
    <td><strong>${pd}%</strong>${v.current_ceiling_percent === pd ? ' <span class="chip" style="background:var(--cgc-blue)">ceiling</span>' : ""}${v.concept_max_percent === pd ? ' <span class="chip" style="background:var(--cgc-orange);color:var(--ink-navy)">concept max</span>' : ""}</td>
    ${v.coverage_points.map((c, ci) => { const st = v.status[ri][ci];
      return `<td class="num" style="background:${bg(st)};color:${fg(st)};font-weight:600"
        title="breakeven ${v.breakeven_fee[ri][ci]}% · needs ${v.required_fee[ri][ci]}% fee to clear the hurdle · RAROC@quoted ${v.raroc_percent[ri][ci]}%${v.cap_exceeded[ri][ci] ? " · exceeds the scheme fee cap" : ""}">${v.breakeven_fee[ri][ci]}%${v.cap_exceeded[ri][ci] ? " *" : ""}</td>`;
    }).join("")}</tr>`).join("");
  const maxv = v.coverage_points.map(c => `${c}% → ${v.max_viable_pd[String(c)] == null ? "none" : "PD " + v.max_viable_pd[String(c)] + "%"}`).join("  ·  ");
  return `<div class="card"><h2>Pricing viability grid <span class="muted" style="font-weight:400">(breakeven fee %, RAG‑shaded by RAROC‑hurdle viability)</span></h2>
    <p class="muted">${esc(v.note)}</p>
    <table><thead>${head}</thead><tbody>${rows}</tbody></table>
    <p style="margin-top:10px"><strong>Max viable PD</strong> (RAROC ≥ ${v.thresholds.min_raroc_percent}% within the ${v.thresholds.fee_budget_percent}% fee budget): ${maxv}</p>
    <p class="muted" style="font-size:12px">Current governed ceiling <strong>${v.current_ceiling_percent}%</strong> · concept outer bound ${v.concept_max_percent}% · fee cap ${v.thresholds.fee_cap_percent}% · fee budget ${v.thresholds.fee_budget_percent}% · LGD ${v.lgd_net}. Cells marked <strong>*</strong> need a fee above the scheme fee cap.
      <span style="background:#E6F4EC;padding:1px 6px;border-radius:3px">viable</span>
      <span style="background:#FDF3E2;padding:1px 6px;border-radius:3px">marginal</span>
      <span style="background:#FBEAEA;padding:1px 6px;border-radius:3px">unviable</span></p>
    ${htr("viability_grid")}
  </div>`;
}

async function renderSchemeSettings() {
  const render = async () => {
    const snap = await api("/v1/scheme-settings");
    let fee = null; try { fee = await api("/v1/fee-schedule"); } catch (e) { /* optional */ }
    let viab = null; try { viab = await api("/v1/fee-schedule/viability"); } catch (e) { /* optional */ }
    const viabCard = viab ? _viabilityCard(viab) : "";
    const feeCard = fee ? `<div class="card"><h2>Guarantee-fee schedule <span class="muted" style="font-weight:400">(% p.a., indicative quote)</span></h2>
      <p class="muted">Governed fee by risk band × tenure (sector = default). ${esc(fee.note)}</p>
      ${Charts.heatmap(fee.bands, fee.tenure_grid.cols, fee.tenure_grid.cells, { title: "Fee % by band and tenure", aria: "Guarantee fee percent by risk band and tenure." })}
      <h3 style="margin-top:12px">By sector (tenure 12 months)</h3>
      ${Charts.heatmap(fee.bands, fee.sector_grid.cols, fee.sector_grid.cells, { title: "Fee % by band and sector", aria: "Guarantee fee percent by risk band and sector." })}
      ${htr("fee_heatmap")}</div>` : "";
    const index = {};
    Object.values(snap.groups).forEach(arr => arr.forEach(p => { index[p.key] = p; }));
    const groupHtml = Object.entries(snap.groups).map(([g, params]) => `
      <div class="card"><h2>${esc(g)}</h2>
        <table><thead><tr><th>Parameter</th><th>Value</th><th>Default</th></tr></thead><tbody>
        ${params.map(p => `<tr${p.high_risk ? ' style="background:#fff7ed"' : ''}>
          <td>${esc(p.label)}${p.high_risk ? ' <span class="badge">governed</span>' : ''}
            <div class="muted" style="font-size:11px">${esc(p.help || "")}</div></td>
          <td><strong>${esc(String(p.value))}</strong> ${esc(p.unit || "")}</td>
          <td class="muted">${esc(String(p.default))}</td></tr>`).join("")}
        </tbody></table></div>`).join("");
    const pending = (snap.pending_requests || []).map(r => `
      <tr><td class="mono">${esc(r.id)}</td><td>${esc(r.key)}</td>
        <td>${esc(String(r.current_value))} → <strong>${esc(String(r.proposed_value))}</strong></td>
        <td>${esc(r.author)}</td>
        <td><input data-appr="${esc(r.id)}" placeholder="approver" style="width:90px">
          <button class="btn" data-approve="${esc(r.id)}">approve</button>
          <button class="btn ghost" data-reject="${esc(r.id)}">reject</button></td></tr>`).join("");
    const opts = Object.keys(index).map(k => `<option value="${esc(k)}">${esc(index[k].label)} (${esc(k)})</option>`).join("");
    view.innerHTML = `
      <h1>Scheme settings <span class="env-badge ${ENV === "test" ? "test" : "live"}">${ENV.toUpperCase()}</span>
        <span class="mono" style="font-size:13px;color:var(--slate)">${esc(snap.version)}</span></h1>
      <p class="muted">Every scheme threshold is a governed parameter — not hardcoded. The
        <strong>eligible-PD ceiling</strong> in particular is a Risk-Management-Committee choice,
        changed only by dual control (a second approver, distinct from the author).</p>
      <div class="card"><h2>Propose a change (dual control)</h2>
        <div class="actions" style="flex-wrap:wrap;gap:8px">
          <select id="ss-key">${opts}</select>
          <input id="ss-value" placeholder="new value" style="width:140px">
          <input id="ss-author" placeholder="author" style="width:110px">
          <input id="ss-reason" placeholder="reason (≥10 chars)" style="width:240px">
          <button class="btn" id="ss-submit">Submit</button>
        </div>
        <div class="muted" id="ss-hint" style="margin-top:6px"></div>
      </div>
      <div class="card"><h2>Pending changes (awaiting a second approver)</h2>
        <table><thead><tr><th>ID</th><th>Parameter</th><th>Change</th><th>Author</th><th>Action</th></tr></thead>
        <tbody>${pending || `<tr><td colspan="5" class="muted">none</td></tr>`}</tbody></table></div>
      <div id="fee-config"></div>
      ${feeCard}
      ${viabCard}
      ${groupHtml}`;

    const keySel = document.getElementById("ss-key");
    const hint = document.getElementById("ss-hint");
    const showHint = () => {
      const p = index[keySel.value];
      hint.textContent = `Type: ${p.type}` + (p.choices ? ` — choices: ${p.choices.join(", ")}` :
        (p.min !== null && p.min !== undefined ? ` — range ${p.min}..${p.max}` : "")) +
        (p.type === "list" ? " (comma-separated)" : "") + (p.type === "bool" ? " (true/false)" : "");
    };
    keySel.addEventListener("change", showHint); showHint();
    document.getElementById("ss-submit").addEventListener("click", async () => {
      const p = index[keySel.value];
      try {
        await api("/v1/scheme-settings/changes", { method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: keySel.value, value: _coerce(p.type, document.getElementById("ss-value").value),
            author: document.getElementById("ss-author").value.trim(),
            reason: document.getElementById("ss-reason").value.trim() }) });
        toast("Change submitted — awaiting a second approver"); render();
      } catch (e) { toast(e.message); }
    });
    document.querySelectorAll("[data-approve]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.approve, approver = document.querySelector(`[data-appr="${id}"]`).value.trim();
      try { await api(`/v1/scheme-settings/changes/${id}/approve`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approver }) });
        toast("Activated (dual control)"); render(); } catch (e) { toast(e.message); }
    }));
    document.querySelectorAll("[data-reject]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.reject, approver = document.querySelector(`[data-appr="${id}"]`).value.trim();
      try { await api(`/v1/scheme-settings/changes/${id}/reject`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approver }) });
        toast("Rejected"); render(); } catch (e) { toast(e.message); }
    }));
    if (index["guarantee_fee_base_rate"]) {
      renderFeeEditor(document.getElementById("fee-config"), {
        base: index["guarantee_fee_base_rate"].value,
        cap: index["guarantee_fee_cap"].value,
        uplift: index["guarantee_fee_tenure_uplift_per_year"].value,
        band_mult: index["guarantee_fee_band_mult"].value || {},
        sector_mult: index["guarantee_fee_sector_mult"].value || {},
      }, render);
    }
  };
  await render();
}

/* Governed guarantee-fee schedule editor (v0.25.0): fully configurable with
   reasonability validations that reject out-of-bounds extreme values. */
function renderFeeEditor(host, cur, reload) {
  if (!host) return;
  const inp = "width:78px;padding:5px 7px;border:1px solid var(--line);border-radius:6px";
  const bands = Object.keys(cur.band_mult), sectors = Object.keys(cur.sector_mult);
  host.innerHTML = `<div class="card">
    <h2>Configure guarantee-fee schedule (governed)</h2>
    <p class="muted">Fully configurable — base rate, cap, tenure uplift and the per-band / per-sector multipliers.
    <b>Preview</b> recomputes the heatmap live and runs reasonability checks that <b>reject out-of-bounds extreme
    values</b>. <b>Propose</b> submits each changed parameter for dual-control approval (the fee is a quote only).</p>
    <div style="display:flex;gap:16px;flex-wrap:wrap">
      <label style="font-size:12px;color:var(--slate)">Base fee (p.a. %)<br><input id="fe-base" type="number" step="0.01" value="${(cur.base * 100).toFixed(3)}" style="${inp}"></label>
      <label style="font-size:12px;color:var(--slate)">Fee cap (p.a. %)<br><input id="fe-cap" type="number" step="0.01" value="${(cur.cap * 100).toFixed(3)}" style="${inp}"></label>
      <label style="font-size:12px;color:var(--slate)">Tenure uplift / extra year (×)<br><input id="fe-uplift" type="number" step="0.01" value="${cur.uplift}" style="${inp}"></label>
    </div>
    <h3>Per-band multipliers (pricing band A–E)</h3>
    <div style="display:flex;gap:10px;flex-wrap:wrap">${bands.map(b => `<label style="font-size:12px;color:var(--slate)">${esc(b)}<br><input class="fe-band" data-k="${esc(b)}" type="number" step="0.05" value="${cur.band_mult[b]}" style="${inp}"></label>`).join("")}</div>
    <h3>Per-sector multipliers</h3>
    <div style="display:flex;gap:10px;flex-wrap:wrap">${sectors.map(s => `<label style="font-size:12px;color:var(--slate)">${esc(s)}<br><input class="fe-sect" data-k="${esc(s)}" type="number" step="0.05" value="${cur.sector_mult[s]}" style="${inp}"></label>`).join("")}</div>
    <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
      <button class="btn secondary" id="fe-preview">Preview & validate</button>
      <input id="fe-author" placeholder="author" style="width:110px;padding:6px 8px;border:1px solid var(--line);border-radius:6px">
      <input id="fe-reason" placeholder="reason (≥10 chars)" style="width:230px;padding:6px 8px;border:1px solid var(--line);border-radius:6px">
      <button class="btn" id="fe-propose">Propose changes (dual control)</button>
    </div>
    <div id="fe-out" style="margin-top:10px"></div></div>`;

  const gather = () => ({
    guarantee_fee_base_rate: parseFloat(host.querySelector("#fe-base").value) / 100,
    guarantee_fee_cap: parseFloat(host.querySelector("#fe-cap").value) / 100,
    guarantee_fee_tenure_uplift_per_year: parseFloat(host.querySelector("#fe-uplift").value),
    guarantee_fee_band_mult: (() => { const d = {}; host.querySelectorAll(".fe-band").forEach(i => d[i.dataset.k] = parseFloat(i.value)); return d; })(),
    guarantee_fee_sector_mult: (() => { const d = {}; host.querySelectorAll(".fe-sect").forEach(i => d[i.dataset.k] = parseFloat(i.value)); return d; })(),
  });
  const showErrors = (errs) => `<div class="warn"><strong>Rejected — out-of-bounds / unreasonable values:</strong>
    <ul style="margin:6px 0 0">${errs.map(e => `<li>${esc(e)}</li>`).join("")}</ul></div>`;

  host.querySelector("#fe-preview").onclick = async () => {
    const r = await api("/v1/fee-schedule/preview", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(gather()) });
    const out = host.querySelector("#fe-out");
    out.innerHTML = r.valid
      ? `<div class="ok-note" style="margin-bottom:8px">Reasonable ✓ — live preview:</div>
         <div class="muted" style="font-size:11px">Fee % by band × tenure</div>${Charts.heatmap(r.bands, r.tenure_grid.cols, r.tenure_grid.cells, { title: "Fee % by band and tenure" })}
         <div class="muted" style="font-size:11px;margin-top:6px">Fee % by band × sector</div>${Charts.heatmap(r.bands, r.sector_grid.cols, r.sector_grid.cells, { title: "Fee % by band and sector" })}`
      : showErrors(r.errors);
  };
  host.querySelector("#fe-propose").onclick = async () => {
    const author = host.querySelector("#fe-author").value.trim(), reason = host.querySelector("#fe-reason").value.trim();
    if (!author || reason.length < 10) { toast("Author and a reason (≥10 chars) are required"); return; }
    const p = gather();
    const chk = await api("/v1/fee-schedule/preview", { method: "POST",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
    if (!chk.valid) { host.querySelector("#fe-out").innerHTML = showErrors(chk.errors); return; }
    const changes = [
      ["guarantee_fee_base_rate", p.guarantee_fee_base_rate, cur.base],
      ["guarantee_fee_cap", p.guarantee_fee_cap, cur.cap],
      ["guarantee_fee_tenure_uplift_per_year", p.guarantee_fee_tenure_uplift_per_year, cur.uplift],
      ["guarantee_fee_band_mult", p.guarantee_fee_band_mult, cur.band_mult],
      ["guarantee_fee_sector_mult", p.guarantee_fee_sector_mult, cur.sector_mult],
    ];
    let n = 0;
    for (const [k, val, old] of changes) {
      if (JSON.stringify(val) === JSON.stringify(old)) continue;
      try {
        await api("/v1/scheme-settings/changes", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: k, value: val, author, reason }) });
        n++;
      } catch (e) { toast(k + ": " + e.message); }
    }
    toast(n ? `${n} fee change(s) submitted — awaiting a second approver` : "No changes to submit");
    if (n && reload) reload();
  };
}

/* ---------- Programmes & partners (MicroFlex v0.9.0) ---------- */

async function renderProgrammes() {
  const render = async () => {
    const snap = await api("/v1/programmes");
    const statusBadge = (s) => `<span class="env-badge ${s === "active" ? "live" : "test"}">${esc((s || "").toUpperCase())}</span>`;
    const cards = await Promise.all(snap.programmes.map(async p => {
      const risk = await api(`/v1/programmes/${p.id}/risk`);
      const tw = risk.tripwire || {};
      return `<div class="card"><h2>${esc(p.name)} ${statusBadge(p.status)}</h2>
        <table>
          <tr><td>Programme size</td><td>RM${(p.size || 0).toLocaleString()}</td></tr>
          <tr><td>Guarantee cap</td><td>RM${(p.guarantee_cap || 0).toLocaleString()}</td></tr>
          <tr><td>Exposure used</td><td>RM${(p.exposure_used || 0).toLocaleString()} (${p.utilisation_pct ?? 0}%)</td></tr>
          <tr><td>Coverage</td><td>${p.coverage_basis === "flat" ? ((p.coverage_flat * 100) + "% flat") : "graduated by band"}</td></tr>
          <tr><td>Cooling-off</td><td>${p.cooling_off_months} months</td></tr>
          <tr><td>Observed NPF</td><td><strong>${risk.observed_npf_pct ?? 0}%</strong>
            — tripwire: <strong>${esc(tw.level || "n/a")}</strong> (${esc(tw.action || "")})</td></tr>
          <tr><td>Strategic-default cap</td><td>${risk.strategic_default.cap_pct}% of size
            (used ${risk.strategic_default.used_pct}%)</td></tr>
        </table>
        <div style="margin-top:10px"><div class="muted" style="font-size:11px;margin-bottom:2px">Exposure utilisation</div>
          ${Charts.exposureBar(p.exposure_used || 0, p.guarantee_cap || 0)}</div>
        <div style="margin-top:8px"><div class="muted" style="font-size:11px;margin-bottom:2px">NPF tripwire</div>
          ${Charts.tripwireZone(risk.observed_npf_pct || 0, (risk.tripwire_config || {}).review_at, (risk.tripwire_config || {}).halt_at)}</div>
        <div class="actions" style="flex-wrap:wrap;gap:6px;margin-top:8px">
          <input data-npf="${esc(p.id)}" placeholder="observed NPF %" style="width:120px">
          <button class="btn" data-portfolio="${esc(p.id)}">Update portfolio / tripwire</button>
          <button class="btn ghost" data-resume="${esc(p.id)}">Resume</button>
          <button class="btn ghost" data-pause="${esc(p.id)}">Pause</button>
        </div></div>`;
    }));
    const partnerRows = snap.partners.map(p => `<tr>
      <td>${esc(p.name)}</td><td>${esc(p.type)}</td>
      <td>${p.guarantee_backed ? "✔ guarantee" : "— non-guarantee"}</td>
      <td>${(p.products || []).join(", ")}</td>
      <td>${p.pd_max < 1 ? "PD ≤ " + Math.round(p.pd_max * 100) + "%" : "—"}</td>
      <td>RM${(p.amount_min || 0).toLocaleString()}–${(p.amount_max || 0).toLocaleString()}</td>
      <td>${esc(p.status)}</td></tr>`).join("");
    view.innerHTML = `
      <h1>Programmes &amp; partners <span class="env-badge ${ENV === "test" ? "test" : "live"}">${ENV.toUpperCase()}</span></h1>
      <p class="muted">Guarantee programmes (with exposure caps, per-programme coverage and tripwire controls)
        and the participating financiers applications are routed to.</p>
      ${cards.join("")}
      ${htr("exposure_bar")}
      ${htr("tripwire_zone")}
      <div class="card"><h2>Participating financiers</h2>
        <table><thead><tr><th>Partner</th><th>Type</th><th>Role</th><th>Products</th><th>PD ceiling</th><th>Amount band</th><th>Status</th></tr></thead>
        <tbody>${partnerRows}</tbody></table></div>`;

    const setStatus = async (id, status) => {
      try { await api(`/v1/programmes/${id}/status`, { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, actor: "risk-officer", reason: status + " (console)" }) });
        toast("Programme " + status); render(); } catch (e) { toast(e.message); }
    };
    document.querySelectorAll("[data-pause]").forEach(b =>
      b.addEventListener("click", () => setStatus(b.dataset.pause, "paused")));
    document.querySelectorAll("[data-resume]").forEach(b =>
      b.addEventListener("click", () => setStatus(b.dataset.resume, "active")));
    document.querySelectorAll("[data-portfolio]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.portfolio, npf = Number(document.querySelector(`[data-npf="${id}"]`).value);
      try { const r = await api(`/v1/programmes/${id}/portfolio`, { method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ npf_pct: npf, actor: "risk-officer" }) });
        toast(`Tripwire: ${r.tripwire.level}${r.applied_status ? " → " + r.applied_status : ""}`); render();
      } catch (e) { toast(e.message); }
    }));
  };
  await render();
}

/* ---------- responsive device mode (v0.29.0) ----------
   Auto-detects phone browsers at boot — client-hint userAgentData.mobile
   first, then a UA-string test, then pointer coarseness + working
   resolution — and applies body[data-mode="mobile"|"desktop"]. A manual
   override (drawer → Display) persists in localStorage and always wins.
   Desktop rendering is unchanged: every mobile rule is scoped to the mode. */
const MODE_KEY = "mfx_display_mode"; // "auto" | "mobile" | "desktop"

function modePreference() {
  try { return localStorage.getItem(MODE_KEY) || "auto"; } catch (e) { return "auto"; }
}

function detectMobile() {
  // Client hints are authoritative only when they SAY mobile — a false can
  // coexist with a mobile UA string (UA overrides, "request mobile site"),
  // so on false we still fall through to the UA and viewport checks.
  if (navigator.userAgentData && navigator.userAgentData.mobile === true) return true;
  if (/Android|iPhone|iPad|iPod|Windows Phone|IEMobile|Opera Mini|Mobile/i
      .test(navigator.userAgent || "")) return true;
  const coarse = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  const width = Math.min(window.innerWidth || 1e9, (screen && screen.width) || 1e9);
  return (coarse && width <= 820) || width <= 640;
}

function applyDeviceMode() {
  const pref = modePreference();
  const mode = pref === "auto" ? (detectMobile() ? "mobile" : "desktop") : pref;
  document.body.setAttribute("data-mode", mode);
  const mb = document.getElementById("menu-btn");
  if (mb) mb.hidden = mode !== "mobile";
  const mt = document.getElementById("mob-title");
  if (mt) mt.hidden = mode !== "mobile";
  const lbl = document.getElementById("mob-mode");
  if (lbl) lbl.textContent = mode === "mobile" ? "🖥 Display: " + pref + (pref === "auto" ? " → mobile" : "")
                                               : "📱 Display: " + pref + (pref === "auto" ? " → desktop" : "");
  if (mode !== "mobile") closeMobMenu();
  return mode;
}

function syncMobNav() {
  const name = (location.hash.replace(/^#\//, "") || "assess").split("/")[0];
  document.querySelectorAll(".mob-nav a").forEach(a =>
    a.classList.toggle("active", a.dataset.route === name ||
      (name === "decision" && a.dataset.route === "decisions")));
  const active = document.querySelector(".mob-nav a.active");
  const mt = document.getElementById("mob-title");
  if (mt) mt.textContent = active ? active.textContent.trim() : "";
  document.querySelectorAll(".mob-env .env-btn").forEach(b =>
    b.classList.toggle("active", b.dataset.env === ENV));
}

function openMobMenu() {
  syncMobNav();
  document.getElementById("mob-drawer").hidden = false;
  document.getElementById("mob-overlay").hidden = false;
}

function closeMobMenu() {
  const d = document.getElementById("mob-drawer");
  if (!d || d.hidden) return;
  d.hidden = true;
  document.getElementById("mob-overlay").hidden = true;
}

function initMobileUi() {
  applyDeviceMode();
  const reapply = () => { if (modePreference() === "auto") applyDeviceMode(); };
  window.addEventListener("resize", reapply);
  window.addEventListener("orientationchange", reapply);
  document.getElementById("menu-btn").addEventListener("click", openMobMenu);
  document.getElementById("mob-close").addEventListener("click", closeMobMenu);
  document.getElementById("mob-overlay").addEventListener("click", closeMobMenu);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMobMenu(); });
  document.querySelectorAll(".mob-nav a").forEach(a =>
    a.addEventListener("click", closeMobMenu));
  document.querySelectorAll(".mob-env .env-btn").forEach(b =>
    b.addEventListener("click", () => {
      const main = document.querySelector(`#env-switch .env-btn[data-env="${b.dataset.env}"]`);
      if (main) main.click();
      syncMobNav();
    }));
  document.getElementById("mob-quickstart").addEventListener("click",
    () => { closeMobMenu(); openQuickStart(); });
  document.getElementById("mob-help").addEventListener("click",
    () => { closeMobMenu(); const h = currentRouteHelp(); openHelp(h.anchor, h.title); });
  document.getElementById("mob-mode").addEventListener("click", () => {
    const next = { auto: "mobile", mobile: "desktop", desktop: "auto" }[modePreference()] || "auto";
    try { localStorage.setItem(MODE_KEY, next); } catch (e) {}
    applyDeviceMode();
  });
  // deep link: /ui/?menu opens the drawer (also used by automated UI checks)
  if (new URLSearchParams(location.search).has("menu") &&
      document.body.getAttribute("data-mode") === "mobile") openMobMenu();
  // ?probe: report horizontal-overflow offenders (layout diagnostics)
  if (new URLSearchParams(location.search).has("probe")) {
    setTimeout(() => {
      const w = window.innerWidth;
      const bad = [];
      document.querySelectorAll("body *").forEach(el => {
        const r = el.getBoundingClientRect();
        if (r.right > w + 1 && r.width > 8 && el.offsetParent !== null)
          bad.push(`${el.tagName}.${(el.className && el.className.baseVal ? el.className.baseVal : el.className) || ""} right=${Math.round(r.right)} w=${Math.round(r.width)}`);
      });
      const pre = document.createElement("pre");
      pre.id = "probe-out";
      pre.textContent = `scrollWidth=${document.documentElement.scrollWidth} innerWidth=${w}\n` +
        bad.slice(0, 25).join("\n");
      document.body.appendChild(pre);
    }, 1200);
  }
}

/* ---------- boot ---------- */

(async function init() {
  try { HELP = await api("/v1/help"); } catch (e) { /* tooltips degrade gracefully */ }
  try {
    const v = await api("/v1/version");
    const el = document.getElementById("engine-version");
    if (el) el.textContent = "v" + v.engine_version;
  } catch (e) { /* footer version is cosmetic */ }
  refreshPosture();
  document.querySelectorAll("#env-switch .env-btn").forEach(b =>
    b.addEventListener("click", () => {
      const target = b.dataset.env;
      if (target === "live" && location.hash.startsWith("#/demo")) {
        // leaving the demo sandbox: go to a live screen
        ENV = "live"; document.body.setAttribute("data-env", "live");
        location.hash = "#/decisions"; return;
      }
      setEnv(target);
    }));
  // Context-sensitive help wiring (delegated, so it survives re-renders).
  document.getElementById("help-btn").addEventListener("click",
    () => { const h = currentRouteHelp(); openHelp(h.anchor, h.title); });
  document.getElementById("quickstart-btn").addEventListener("click", openQuickStart);
  document.getElementById("help-close").addEventListener("click", closeHelp);
  document.getElementById("help-overlay").addEventListener("click", closeHelp);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeHelp(); });
  document.addEventListener("click", (e) => {
    const link = e.target.closest("[data-help-anchor]");
    if (link) { e.preventDefault(); openHelp(link.dataset.helpAnchor, link.dataset.helpTitle); }
  });
  document.body.setAttribute("data-env", ENV);
  initMobileUi();
  window.addEventListener("hashchange", route);
  await route();
})();

/* =====================================================================
   'How to Read This' registry (v0.27.0) — a statistically grounded
   reading guide for every visualization / analytic in the app.
   Rendered by htr(key) as a collapsible block under each chart.
   Numbers cited are the engine's actual governed values at the time of
   writing; every governed value can be changed only by dual control.
   ===================================================================== */
const HOW_TO_READ = {

  band_gauge: {
    title: "Risk-band gauge",
    body: `
<h4>What this shows</h4>
<p>The case's <b>calibrated probability of default (PD)</b> placed on the five-band risk scale, with the
governed <b>eligible-PD ceiling</b> drawn as a dashed line. The black triangle is this case; the coloured
strip behind it is the fixed band scale.</p>
<h4>How to read it</h4>
<ul>
<li>The five bands partition PD: <b>0–5% Low</b> (green), <b>5–10% Low-Medium</b>, <b>10–15% Medium</b>,
<b>15–25% Medium-High</b>, <b>25%+ High</b> (red). Band edges align with the cutoff-ladder rungs, so a
band is not just a label — it maps to a lane, a pricing letter (A–E) and a coverage tier.</li>
<li>The dashed vertical line is the <b>eligible-PD ceiling</b> — a governed scheme parameter (not hardcoded).
A PD to its right means the case is outside guarantee risk appetite and routes out (or is flagged, in
advisory posture).</li>
<li>The axis is clamped at 35%: anything beyond plots at the right edge.</li>
</ul>
<h4>The statistics behind it</h4>
<p>PD is the output of logistic regression scorecards: each model computes
<span class="formula">logit = intercept + Σ (βᵢ × WOEᵢ) , PD = 1 / (1 + e^(−logit))</span>
then per-model PDs are combined by confidence weighting. A <b>probability</b> is a long-run frequency claim:
"PD 8%" means that of many statistically similar applicants, about 8 in 100 are expected to default. The
banding discretises that continuum for governance — decisions attach to bands, not raw decimals, which makes
policy auditable and stable under small PD movements.</p>
<h4>What to look for</h4>
<ul>
<li>A PD just left of a band edge or the ceiling is <b>marginal</b> — small input changes could flip the band.
Check the distance-to-threshold dial and consider review.</li>
<li>Raw (uncalibrated) PDs overstate risk here — the scorecards were trained on a ~36% bad-rate sample vs a
~12%-style live portfolio — so until a governed calibration is active, treat absolute PD levels as
conservative and directional.</li>
</ul>`
  },

  confidence_bar: {
    title: "Confidence bar",
    body: `
<h4>What this shows</h4>
<p>How much <b>trust</b> the engine places in its own PD estimate — a 0–100 score, independent of the PD
level itself. A case can be low-risk but low-confidence (thin data), or high-risk and high-confidence.</p>
<h4>How to read it</h4>
<ul>
<li>The two dashed ticks are decision thresholds: below <b>55</b>, the case is shifted one lane more
conservative; <b>70</b> is required for fully automated acceptance (and ≥65 to accept conditionally in the
10–15% PD band). The bar turns orange below 55.</li>
<li>Levels: ≥85 Very High · ≥70 High · ≥55 Moderate · ≥40 Low · below 40 Very Low (and data quality below
40 makes the case unable to score at all).</li>
</ul>
<h4>The statistics behind it</h4>
<p>Per-model confidence is a governed weighted composite of five components:
<span class="formula">confidence = 0.35·model performance + 0.25·data completeness + 0.20·data quality + 0.10·population fit + 0.10·calibration reliability</span>
Data quality is itself a five-part blend (completeness 0.30, freshness 0.25, validity 0.20, consistency 0.15,
outlier 0.10; freshness scores 100 at ≤30 days old, falling linearly to 30 at ≥90 days). The <b>combined</b>
confidence is the blend-weighted average of model confidences, plus a bureau-corroboration modifier, minus a
disagreement penalty (−10 if model disagreement is High, −5 if Moderate), clamped to [0,100].</p>
<p>Statistically, this operationalises the difference between a point estimate and its <b>reliability</b>:
the PD is the estimate; confidence proxies its standard error from measurable causes (missing fields, stale
data, out-of-population inputs, model strength, disagreement between independent estimators).</p>
<h4>What to look for</h4>
<ul>
<li>Confidence just below a threshold (e.g. 54 or 68) is actionable: refreshing a bank statement or filling a
missing field can legitimately lift it.</li>
<li>Low confidence + high dispersion together are the classic "don't automate this" signature — the engine
already routes such cases to a human.</li>
</ul>`
  },

  dispersion_dotplot: {
    title: "Model-opinion dispersion",
    body: `
<h4>What this shows</h4>
<p>Every PD opinion the engine holds for this case, on one axis: <b>production models</b> (dark blue — these
carry decision weight), <b>shadow / ML / EBM challengers</b> (bright blue — zero weight), and
<b>bureau-implied PDs</b> (grey — zero weight). The navy diamond, drawn on its own row above the dots with a
drop-line, is the combined, confidence-weighted PD that actually drives the decision — a blend of the
production models <i>only</i>, which is why it need not sit between the challenger dots.</p>
<h4>How to read it</h4>
<ul>
<li>Tight cluster = the independent estimators agree — the combined PD is well-supported.</li>
<li>Wide spread = genuine model risk. The guide lines at 5 / 10 / 15 / 25% are the band edges: dots straddling
several edges mean the models disagree about the <b>band</b>, not just the decimal.</li>
<li>Only dark-blue dots move the diamond. Challenger and bureau dots are evidence about robustness, not votes.</li>
</ul>
<h4>The statistics behind it</h4>
<p>This is an <b>ensemble diversity</b> view. Production disagreement is measured on three axes: absolute
spread in percentage points (Moderate ≥5pp, High &gt;10pp), relative ratio max/min PD (Moderate ≥1.5×, High
&gt;2.5×) and risk-band gap (a band-aware flag at ≥2 bands apart — a 10pp gap means something different at 2%
than at 30%). Dispersion is measured on <b>two panels</b>, each labelled with its scope: the
<b>decision-weighted</b> panel (the production models the diamond is blended from — so its range always
brackets the diamond) and the wider <b>zero-weight</b> panel including challengers and bureau views. On either,
any two opinions ≥3 bands apart is a <b>contradiction</b>; spread &gt;20pp without one is a <b>wide spread</b>;
&gt;10pp Material; &gt;5pp Moderate; else consensus — and the summary wording always matches the level it
reports. High disagreement routes the case
to human review — the engine deliberately refuses to average away a contradiction (averaging two confident
but opposite opinions produces a confident-looking nonsense number), and it costs 10 confidence points.</p>
<h4>What to look for</h4>
<ul>
<li>A bureau dot far from the internal cluster suggests the bureau view is uncalibrated to this portfolio or
is seeing something the models don't (or vice versa) — worth a manual look at the bureau narrative.</li>
<li>A challenger consistently offset from champions across many cases is a calibration candidate, not noise —
that pattern is what the promotion gate's evidence requirements are for.</li>
</ul>`
  },

  waterfall: {
    title: "Score-contribution waterfall",
    body: `
<h4>What this shows</h4>
<p>How the model gets from its <b>baseline</b> to this applicant's final score, one variable at a time. Red
bars push risk up; green bars pull it down; the navy bars are the start (intercept) and the finish (total
score). PD is printed at both ends.</p>
<h4>How to read it</h4>
<ul>
<li>The x-axis is the <b>log-odds (logit)</b> score, not PD. Each bar's length is that variable's exact
contribution; bars float from the running total, so the chart is literally the addition worked out.</li>
<li>The front-screen version shows the top 4 drivers with the remainder bucketed as "Other"; the Technical
view shows every term.</li>
</ul>
<h4>The statistics behind it</h4>
<p>The scorecard is additive <b>only in log-odds space</b>:
<span class="formula">logit(PD) = ln(PD / (1−PD)) = intercept + Σ (βᵢ × WOEᵢ)</span>
Each input is first binned and replaced by its bin's <b>Weight of Evidence</b> —
<span class="formula">WOE = ln( %good in bin / %bad in bin )</span>
— an empirical measure of how strongly that value separates goods from bads. The contribution of a variable
is β × WOE. Because the sigmoid PD = 1/(1+e^(−logit)) is non-linear, equal logit steps do NOT produce equal
PD steps (a +0.5 logit move matters far more at PD 20% than at 2%) — which is exactly why the chart is drawn
in logit space, where the arithmetic is honest, and PD is shown only at the endpoints.</p>
<p>The intercept anchors the model at its training <b>baseline default rate</b> (e.g. the bank-statement
model's 36% training bad rate — later corrected toward the portfolio by governed calibration).</p>
<h4>What to look for</h4>
<ul>
<li>The top red bars are the case's <b>adverse reason codes</b> — the same ranking feeds the applicant-facing
explanation, so this chart is the audit trail for "why was I priced this way".</li>
<li>One giant bar dominating everything can signal a data-entry error or a genuine red flag — check the
underlying value in the WOE table before trusting either reading.</li>
</ul>`
  },

  woe_table: {
    title: "WOE scoring table",
    body: `
<h4>What this shows</h4>
<p>The full per-variable audit of the scorecard: each variable's raw input value, the <b>bin</b> it fell
into, that bin's <b>WOE</b>, the model coefficient <b>β</b>, and the resulting contribution (β × WOE) to the
log-odds score.</p>
<h4>How to read it</h4>
<ul>
<li>Positive contribution = pushes PD up (adverse); negative = pulls it down (protective).</li>
<li>A missing input falls into an approved <b>Missing</b> bin — it still scores (usually mildly adverse or
neutral) rather than silently defaulting, and it reduces the completeness component of confidence.</li>
<li>An <b>unmappable</b> value (outside every approved bin) is never guessed: it is logged as a validity
issue and the model is flagged partially unscorable.</li>
</ul>
<h4>The statistics behind it</h4>
<p>WOE-binning is the classical credit-scorecard transform. For each bin,
<span class="formula">WOE = ln( P(value ∈ bin | good) / P(value ∈ bin | bad) )</span>
so WOE is positive where goods are over-represented and negative where bads are. Binning makes the model
robust to outliers and non-linear patterns (risk often jumps at thresholds rather than moving smoothly), and
makes every step of the score <b>inspectable</b> — the price is losing within-bin granularity. The logistic
regression then just weights each variable's evidence: β says how much this variable's evidence is trusted,
WOE says what the evidence is for this applicant.</p>
<h4>What to look for</h4>
<ul>
<li>Values sitting just inside a bin edge — a small input change could cross the boundary and jump the
contribution. This discreteness is a known scorecard property, not a bug.</li>
<li>Validity issues at the bottom of the table: they explain both scoring gaps and confidence deductions.</li>
</ul>`
  },

  status_board: {
    title: "Eligibility status board",
    body: `
<h4>What this shows</h4>
<p>The scheme's <b>standardised eligibility criteria</b> (amount, tenure, turnover, DSCR, constitution,
age &amp; successor, CCRIS conduct, guarantor…) as a pass / fail / not-assessed strip. A criterion marked
<b>binding</b> is a critical fail — the single constraint that keeps this case out of the straight-through
journey.</p>
<h4>How to read it</h4>
<ul>
<li>Green = assessed and passed; red = assessed and failed; grey = could not be assessed (data missing) —
which is deliberately distinct from failing.</li>
<li>The board is a conjunction: journey-1 eligibility needs every critical criterion green.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Unlike the PD (a probabilistic estimate), these are <b>deterministic policy predicates</b> — each is a
yes/no test against a governed threshold. Keeping them separate from the model keeps two different kinds of
"no" honest: "the model thinks risk is high" (probabilistic, contestable, calibratable) versus "the scheme
rules exclude this case" (categorical, appealable only by changing the facts or the governed rule). In
advisory posture the criteria are surfaced but do not gate; when enforcement is governed on, a critical fail
routes the case out automatically.</p>
<h4>What to look for</h4>
<ul>
<li>Grey chips on decisive criteria — one missing document may be all that separates the case from journey 1.</li>
<li>The binding marker: it answers "what single thing would have to change" faster than reading the PD.</li>
</ul>`
  },

  threshold_dial: {
    title: "Distance-to-thresholds dial",
    body: `
<h4>What this shows</h4>
<p>How <b>marginal</b> this case is: its base PD measured against the three thresholds that could change its
outcome — the governed <b>eligible-PD ceiling</b>, the <b>accept/refer cutoff</b>, and the <b>nearest
risk-band edge</b> — with a one-line marginality verdict underneath.</p>
<h4>How to read it</h4>
<ul>
<li>Each marker shows the gap in percentage points (pp). Small gaps mean the classification is fragile;
large gaps mean it is robust.</li>
<li>The verdict is rule-based: within ~1.5pp of a decisive threshold reads as "marginal — worth a manual
look"; comfortably distant reads as safe.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Any threshold rule on an <b>estimated</b> quantity misclassifies near the threshold: the PD carries
estimation error, so a case at 14.8% vs a 15% edge is statistically indistinguishable from one at 15.2%,
yet a naive rule would treat them differently. Distance-to-threshold is the standard mitigation — it converts
"which side of the line" into "how far from the line", i.e. a proxy for classification confidence. The engine
also flags near-boundary cases (≤2pp from a cutoff rung) for reject-inference follow-up, because near-boundary
cases are where models trained only on accepted loans are least reliable.</p>
<h4>What to look for</h4>
<ul>
<li>"Marginal" + low confidence together: the strongest argument for human review rather than automation.</li>
<li>A case marginal to the <b>ceiling</b> specifically: the ceiling is governed — if many good cases pile up
just above it, that is portfolio evidence for a governed ceiling review, not for bending individual cases.</li>
</ul>`
  },

  outcome_donut: {
    title: "Outcome / lane mix",
    body: `
<h4>What this shows</h4>
<p>The share of decisions in each outcome (Accept / Refer / Reject — or accept / refer / decline lanes in the
cost view). The centre shows the total count or the headline rate.</p>
<h4>How to read it</h4>
<ul>
<li>Arc length = proportion. Colours follow the outcome semantics (green accept, amber refer, red reject).</li>
<li>This is a <b>composition</b> view: it says nothing about volumes over time or about correctness — only
about the mix.</li>
</ul>
<h4>The statistics behind it</h4>
<p>The mix is the observable footprint of the cutoff policy. Moving any cutoff re-partitions the same PD
distribution into different shares, so the donut is best read <b>jointly with the cutoff ladder</b>: accept
share ≈ mass of the PD distribution below the accept rungs, refer share ≈ the grey zone (10–35% PD plus
overlay referrals), reject-candidate share ≈ mass above 35%. A high refer share is not automatically bad —
at launch, automated reject is disabled, so every reject-candidate deliberately lands in Refer for human
confirmation. Sample-size caveat: with few decisions, shares swing wildly (a 10-case donut moves 10pp per
case); read percentages against the N in the centre.</p>
<h4>What to look for</h4>
<ul>
<li>Drift in the mix over time with unchanged settings = the <b>applicant population</b> is shifting
(the PSI signal), not the policy.</li>
<li>A refer share that overwhelms review capacity: the operational argument for tightening data collection
or, with evidence, adjusting overlays — both governed changes.</li>
</ul>`
  },

  routing_donut: {
    title: "Guarantee routing mix",
    body: `
<h4>What this shows</h4>
<p>Of all assessed cases, how many are <b>guarantee-eligible</b> (Journey 1 — straight-through with a CGC
guarantee), how many <b>route out</b> to alternative journeys (Journey 2/3 — a partner or product where the
case can still be served), and how many sit in <b>refer</b>.</p>
<h4>How to read it</h4>
<ul>
<li>Route-out is not rejection: the engine's smart-routing principle is that a case outside guarantee
appetite is redirected, never silently dropped.</li>
<li>The eligible share is the joint pass rate of <b>three independent filters</b>: the standardised
eligibility criteria, the PD ceiling, and programme capacity.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Because eligibility is a conjunction of criteria, the eligible share behaves multiplicatively: if 90% pass
policy criteria, 85% clear the PD ceiling and 95% fit programme caps, the straight-through share is roughly
0.90 × 0.85 × 0.95 ≈ 73% (correlations between filters move it, but the product is the right first-order
intuition). That means the <b>binding filter</b> — the one failing most — dominates the mix, and the
routing summary's reason breakdown identifies it directly.</p>
<h4>What to look for</h4>
<ul>
<li>A rising route-out share with a stable applicant mix points at a filter that tightened (capacity
exhausting, ceiling effects) — check the reason breakdown next to the donut.</li>
<li>Eligible share near 100% is not automatically good: it may mean the ceiling is set above where the
portfolio actually needs protection.</li>
</ul>`
  },

  cost_curve: {
    title: "Cost-sensitive policy curve",
    body: `
<h4>What this shows</h4>
<p>How the accept / refer / decline mix across the demo population would move as the <b>cost ratio</b> —
how many wrongful approvals one missed default is "worth" — is varied from 1:1 to 12:1. The vertical line
marks the currently configured ratio.</p>
<h4>How to read it</h4>
<ul>
<li>x-axis: cost of a false negative (a defaulter accepted) relative to a false positive (a good applicant
declined). y-axis: share of the population in each lane at the cutoff that ratio implies.</li>
<li>As the ratio rises, the optimised cutoff falls (risk tolerance shrinks), acceptance falls and declines
rise. The refer band moves with the cutoff, since the grey zone straddles it.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Choosing a PD cutoff is a decision-theory problem, not a statistics-only one. A purely statistical
baseline (the <b>Youden index</b> — the cutoff maximising sensitivity + specificity − 1, here 0.27) treats
both errors as equally costly, which no lender believes. The engine therefore shifts the baseline by the
economics:
<span class="formula">cutoff = 0.27 − 0.06 × ln(C_FN / C_FP) + posture shift , clamped to [0.05, 0.45]</span>
where C_FN ≈ EAD × coverage × LGD (the loss on a missed default) and C_FP ≈ the fee income and developmental
value lost by wrongly declining. The log means each <b>doubling</b> of the cost ratio moves the cutoff by a
constant ~4pp — diminishing marginal tightening. Posture (cautious −5pp / neutral / inclusive +5pp) and a
developmental weight add governed shifts. The two-threshold grey zone (−7pp / +8pp around the cutoff) is where
neither automated answer is trustworthy, so humans decide.</p>
<h4>What to look for</h4>
<ul>
<li>Flat regions of the curve = decisions are insensitive to the exact ratio there (robust policy); steep
regions = the mix is fragile to the cost assumption — know which side of that you are standing on.</li>
<li>The simulator panel's expected-loss vs lost-opportunity numbers make the trade-off concrete in RM terms.</li>
</ul>`
  },

  calibration_curve: {
    title: "Calibration transfer curve",
    body: `
<h4>What this shows</h4>
<p>The mapping a calibration candidate would apply: <b>raw model PD</b> (x-axis) → <b>calibrated PD</b>
(y-axis). The dashed 45° diagonal is "no change"; a curve below the diagonal maps scores downward.</p>
<h4>How to read it</h4>
<ul>
<li>Points below the diagonal = the calibration says the raw model over-states risk at that score level
(the expected case here); above = under-states.</li>
<li>The curve must be <b>monotonic</b> — it may move PDs but must never re-order two applicants. The
validator enforces this on a 49-point grid before a candidate can even be simulated.</li>
</ul>
<h4>The statistics behind it</h4>
<p>The production scorecards were trained on a ~36% bad-rate development sample but run on a portfolio with a
far lower base rate, so raw PDs systematically over-estimate — a <b>base-rate / prior mismatch</b>, the
textbook reason calibration exists. Two families are supported:
<span class="formula">Platt: calibrated PD = 1 / (1 + e^(−(α + β·logit)))  (β &gt; 0 required)</span>
Platt scaling is a logistic re-fit of the score — smooth, two parameters, hard to overfit.
<b>Isotonic regression</b> (and its band-table cousin) instead fits a free-form non-decreasing step/linear
map — more flexible, needs more data, and the validator requires full [0,1] coverage with no gaps. Golden
test points pin known score→PD pairs within ±0.005. Crucially, calibration changes <b>levels</b>, never
<b>ranking</b>: discrimination (AUC/KS) is untouched; only the probability meaning improves.</p>
<h4>What to look for</h4>
<ul>
<li>The simulate panel's band-mix shift: how many cases change risk band under the candidate — that, not the
curve's shape, is the operational impact.</li>
<li>Activation is dual-control, and every model stays "uncalibrated (raw)" until a candidate passes — the
deliberately conservative default.</li>
</ul>`
  },

  reliability_plot: {
    title: "Reliability plot (predicted vs observed)",
    body: `
<h4>What this shows</h4>
<p>The end-to-end honesty check: within each <b>confidence bucket</b> of decided cases, the average
<b>predicted PD</b> (x) against the <b>observed default rate</b> (y) of those same cases. The dashed diagonal
is perfect calibration.</p>
<h4>How to read it</h4>
<ul>
<li>Points on the diagonal: when the engine says 10%, about 10% actually default. Above = under-prediction
(risk is worse than claimed); below = over-prediction (money is being left on the table).</li>
<li>Until at least 10 decisions carry a <b>realised outcome label</b>, the engine reports "insufficient data"
rather than drawing a fake curve — outcomes take months to mature, and honesty about that lag is part of the
design.</li>
</ul>
<h4>The statistics behind it</h4>
<p>This is a <b>reliability diagram</b>, the standard empirical test of probabilistic forecasts. The
per-bucket gap |predicted − observed| is the calibration error in pp; the portfolio-level summary is the
<b>Brier score</b>:
<span class="formula">Brier = mean( (PD − outcome)² ) , outcome ∈ {0, 1}</span>
which decomposes into calibration (are the probabilities right?) plus refinement (are they sharp?). Two
caveats matter: bucket sizes are small early on, so single defaults can swing a point violently (read points
with their N); and outcomes are only observed for <b>accepted</b> loans — the classic selection bias that
reject-inference exists to correct.</p>
<h4>What to look for</h4>
<ul>
<li>A consistent tilt (all points one side of the diagonal) = recalibrate — that is exactly what the governed
calibration layer is for.</li>
<li>Good calibration at low PDs but divergence at high PDs = the grey zone is where the model is weakest;
keep humans there.</li>
</ul>`
  },

  monitoring_evidence: {
    title: "Monitoring & evidence tables",
    body: `
<h4>What this shows</h4>
<p>The evidence surfaces the engine must accumulate before automated adverse decisioning can be governed on:
confidence-bucket validation (B2), segment monitoring (B3), and overlay / override monitoring (B4).</p>
<h4>How to read it</h4>
<ul>
<li><b>Confidence validation</b>: decisions bucketed by combined confidence; each row shows predicted PD vs
observed defaults and the calibration error in pp. Higher-confidence buckets should show smaller errors — if
they don't, the confidence score itself is mis-calibrated.</li>
<li><b>Segments</b>: the same discipline sliced by product, state, thin-file vs bureau-file — because a model
can be well-calibrated on average yet biased within a segment (Simpson's paradox in credit form).</li>
<li><b>Overrides</b>: human decisions layered on model output are themselves a decision system; their default
rate is tracked like a model's. An override default rate above the model's is evidence the overrides destroy
information; below it, that they add it.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Everything here is out-of-sample validation on live data — the only evidence that ultimately matters.
Metrics honestly report "insufficient data" below 10 labelled outcomes rather than extrapolating. The Brier
score summarises probabilistic accuracy; per-segment observed-vs-predicted gaps operationalise fairness and
inclusion monitoring (disparities ≤0.20 are also a promotion-gate criterion for ML models).</p>
<h4>What to look for</h4>
<ul>
<li>Any segment whose observed default rate diverges from prediction while the portfolio average looks fine.</li>
<li>Referral reasons concentrating on one overlay — a sign that overlay is doing all the work and deserves a
governed review.</li>
</ul>`
  },

  exposure_bar: {
    title: "Exposure-utilisation bar",
    body: `
<h4>What this shows</h4>
<p>How much of the programme's <b>guarantee cap</b> is already committed: used exposure as a share of the
governed ceiling, capped at 100%.</p>
<h4>How to read it</h4>
<ul>
<li>The fill is utilisation = used ÷ cap. There are no internal thresholds on the bar itself — the governance
reaction comes from the programme's status and the tripwire ladder next to it.</li>
<li>When a programme's cap is exhausted, new eligible cases <b>route out</b> to alternative journeys — they
are redirected, not silently declined.</li>
</ul>
<h4>The statistics behind it</h4>
<p>The cap is a portfolio <b>concentration limit</b>: expected loss scales linearly with exposure
(EL = PD × EAD × coverage × LGD summed over the book), but tail loss scales worse-than-linearly when
exposures are correlated (an economic downturn hits many MSMEs at once). Capping programme exposure bounds
the tail. Utilisation is also the denominator discipline behind the NPF ratio next door — a fast-growing book
mechanically <b>dilutes</b> NPF (new loans haven't had time to default), so read utilisation growth and NPF
together, not separately.</p>
<h4>What to look for</h4>
<ul>
<li>High utilisation + rising NPF = the cap is doing its job; expansion needs a governed decision, not
momentum.</li>
<li>Rapid utilisation growth with a flat NPF — possibly genuine quality, possibly just dilution. The vintage
question ("how do loans of equal age behave?") answers which.</li>
</ul>`
  },

  tripwire_zone: {
    title: "NPF tripwire zone",
    body: `
<h4>What this shows</h4>
<p>The programme's observed <b>non-performing financing (NPF)</b> rate positioned against its governed
tripwire ladder: green below the <b>review</b> trigger, amber between review and <b>halt</b>, red beyond
halt.</p>
<h4>How to read it</h4>
<ul>
<li>The seeded MicroFlex ladder: NPF ≥ 5% → CRAC review; above tighten level → recommended pause; ≥ 10% →
<b>halt new onboarding</b> (with auto-apply, the status change is applied and logged automatically).</li>
<li>The marker is the current portfolio reading; the zone boundaries are governed per programme.</li>
</ul>
<h4>The statistics behind it</h4>
<p>This is <b>statistical process control</b> applied to a credit portfolio: pre-committed action thresholds
on a monitored statistic, decided before emotions and sunk costs arrive. NPF is a ratio with a lagging
numerator (defaults take months to emerge) and a fast-moving denominator (new disbursements), so it
understates deterioration during growth and overstates it when origination stops. The ladder's escalation
design (review → tighten → halt) matches intervention cost to signal strength. The companion control —
strategic early-default classification (zero repayment within the cooling-off period forfeits guarantee
coverage, counted against a 5% programme cap) — guards the specific fraud pattern that NPF alone would catch
too late.</p>
<h4>What to look for</h4>
<ul>
<li>An NPF drifting toward review with high utilisation: the earliest cheap moment to tighten.</li>
<li>After a halt, NPF will keep rising for a while (the denominator froze) — expected arithmetic, not
evidence the halt failed.</li>
</ul>`
  },

  fee_heatmap: {
    title: "Guarantee-fee heatmap",
    body: `
<h4>What this shows</h4>
<p>The governed <b>guarantee-fee schedule</b> as a grid: fee % p.a. by risk band × tenure (and band ×
sector). Darker blue = higher fee. This is the <b>quote</b> the engine attaches to a decision — it collects
no money (money-layer boundary).</p>
<h4>How to read it</h4>
<ul>
<li>Every cell is computed from one governed formula:
<span class="formula">fee % p.a. = base rate × band multiplier × tenure factor × sector multiplier , capped</span>
with tenure factor = 1 + uplift × (extra years beyond the first). Current governed defaults: base 1.0%,
multipliers A 0.8 → E 1.6, sector 1.0–1.2, uplift 0.10×/yr, cap 5%.</li>
<li>The shading is min–max normalised across the visible grid — it shows <b>relative</b> position within this
schedule, so don't compare shades across two different heatmaps, compare the printed numbers.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Risk-based pricing exists because expected loss rises with PD: the actuarially fair (breakeven) fee is
<span class="formula">breakeven fee ≈ coverage × PD × LGD</span>
— the pricing-viability grid computes exactly this. The multiplier structure approximates that curve with a
governed, auditable step function per band, rather than a per-case continuous price (stability and
explainability over precision). The fee editor's reasonability guards bound what can even be entered
(base ≤ 10%, cap ≤ 30%, multipliers ≤ 5×, compound worst-case ≤ 40% p.a.), while dual control governs what is
adopted.</p>
<h4>What to look for</h4>
<ul>
<li>Cells where the quoted fee sits below the viability grid's required fee — the band is priced below its
risk; either the fee schedule or the ceiling needs a governed look.</li>
<li>Steepness down the band axis vs across tenure: which dimension is actually driving price.</li>
</ul>`
  },

  viability_grid: {
    title: "Pricing-viability grid",
    body: `
<h4>What this shows</h4>
<p>For every PD × coverage combination: the <b>breakeven fee</b> (the fee that just covers expected loss) and
a viability verdict — <b>viable</b> (green), <b>marginal</b> (amber), <b>unviable</b> (red) — against the
affordable-fee budget. A <b>*</b> marks cells whose required fee also exceeds the scheme fee cap. The
"max viable PD" row is the evidence-based ceiling per coverage level.</p>
<h4>How to read it</h4>
<ul>
<li>Cell values are breakeven fee % = coverage × PD × LGD (LGD_net 0.60 governed).</li>
<li>Verdict: viable when the <b>required fee</b> (breakeven + opex + capital charge, below) fits inside the
affordable budget (governed, 7% p.a.); marginal up to 1.3× the budget; unviable beyond.</li>
</ul>
<h4>The statistics behind it</h4>
<p>The full frontier prices risk, cost and capital together:
<span class="formula">required fee = PD·cov·LGD + opex·cov + hurdle × max( capital factor·cov , (stressPD−PD)·cov·LGD )</span>
with stressPD = min(1, 3 × PD) and hurdle = the 15% minimum RAROC. The capital term is the price of holding
economic capital against unexpected loss — expected loss is a cost, but it is the <b>variance</b> around it
that consumes capital. Because the required fee is monotonic in PD, there is a unique crossing point with the
budget: that crossing IS the "max viable PD" — turning the eligible-PD ceiling from a judgement call into an
arithmetic consequence of governed assumptions (LGD, opex, capital factor, stress multiple, hurdle, budget).
Change any assumption and the ceiling moves; that is by design.</p>
<h4>What to look for</h4>
<ul>
<li>How far the current governed ceiling sits from the grid's max-viable PD — alignment is the health check.</li>
<li>Starred cells: risk that is technically viable but only at a fee the scheme's own cap forbids —
a structural tension worth surfacing to the scheme owner.</li>
</ul>`
  },

  raroc_panel: {
    title: "Expected guarantee economics & RAROC",
    body: `
<h4>What this shows</h4>
<p>The per-decision economics of the guarantee: expected loss, expected fee income, expected net value, and
<b>RAROC</b> — risk-adjusted return on capital — with a pass/fail against the governed hurdle.</p>
<h4>How to read it</h4>
<ul>
<li>Expected guarantee loss = PD × EAD × coverage × LGD (LGD_net 0.60). Expected fee = fee % × EAD.
Net value = fee − loss. These are <b>expectations</b>, not predictions for this single loan — any one loan
either defaults or doesn't; the numbers are only meaningful summed across a portfolio.</li>
<li>RAROC is reported twice — regulatory and stress — and the <b>binding</b> (lower) one is compared to the
hurdle (15% governed): a conservative min() so the weaker capital view decides.</li>
</ul>
<h4>The statistics behind it</h4>
<p><span class="formula">RAROC = (fee income − expected loss − operating cost) / economic capital</span>
Economic capital is the buffer for <b>unexpected</b> loss: regulatory EC = 8% × covered exposure (a flat
factor), stress EC = (stressPD − PD) × covered × LGD with stressPD = min(1, 3×PD) — i.e. capital for the gap
between a stressed default rate and the expected one. Fee is charged on the financing amount while loss,
opex and capital sit on the covered exposure, so EAD cancels and RAROC is exposure-independent — a rate, not
an amount. The "needs X% fee to clear" line inverts the formula: the fee at which this case would exactly
hit the hurdle.</p>
<h4>What to look for</h4>
<ul>
<li>RAROC failing on the stress leg but passing regulatory = the case is fine on average but expensive in the
tail — exactly the case type a portfolio cap exists for.</li>
<li>All figures inherit the PD's calibration: until calibration is governed-in, economics are conservative
(over-stated loss) and labelled as assumption-driven.</li>
</ul>`
  },

  guarantee_economics: {
    title: "Guarantee economics (approved Journey 1)",
    body: `
<h4>What this shows</h4>
<p>The expected economics of the guarantees CGC would actually stand behind — the applications that were both
<b>approved</b> (Accept) and <b>guarantee-eligible</b> (Journey 1) in this environment. It is a portfolio view:
financing facilitated, the covered exposure, expected fee income against expected loss, the net return, and the
pooled RAROC against the governed hurdle.</p>
<h4>How to read it</h4>
<ul>
<li><b>Financing facilitated</b> is the total facility amount (EAD); <b>covered exposure</b> is the part CGC
guarantees (EAD × coverage). Loss and capital sit on the covered exposure; the fee is quoted on the financing.</li>
<li>The <b>waterfall</b> is the whole story in one picture: expected fee income (green) minus expected loss
(red) — and operating cost, if any — arriving at the net return (blue if positive, red if negative).</li>
<li><b>Portfolio RAROC</b> is compared to the governed hurdle (15%). It is reported regulatory and stress; the
<b>binding</b> one divides by the <b>higher capital charge</b> — net / max(regulatory, stress-UL) — so the RAROC and required-fee tests price the same balance sheet in both signs.</li>
<li>The <b>by-band</b> table shows where value is made or lost: low bands often price above their expected loss,
higher bands frequently do not.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Two aggregation choices matter. First, portfolio RAROC <b>pools</b> returns and capital —
<span class="formula">portfolio RAROC = Σ net_return / Σ economic_capital</span>
— rather than averaging per-case ratios, because a case with tiny capital can have a wild ratio that would
dominate a simple mean and misrepresent the book. Second, the exposure figures are <b>expectations</b>:
expected loss = Σ (PD × EAD × coverage × LGD) is the mean loss over many statistically similar guarantees, not
a prediction for any single one — it is only meaningful summed across the portfolio, and it relies on the same
PD calibration and governed LGD/capital assumptions flagged elsewhere. The exposure-weighted average PD (not
the simple mean) is the honest portfolio risk level, since a few large facilities move the book far more than
many small ones.</p>
<h4>What to look for</h4>
<ul>
<li>A <b>negative net return</b> is a governed-pricing signal, not a case-selection error: at the current fee
schedule the quoted fee is below expected loss on the covered exposure. The levers are the <b>fee schedule</b>
and the <b>eligible-PD ceiling</b> (both governed), not individual approvals — this screen is the evidence for
that conversation.</li>
<li>Which <b>bands</b> are underwater: if only the higher bands destroy value, the ceiling may sit above where
the scheme can price the risk; the pricing-viability grid (Scheme settings) shows the breakeven fee per band.</li>
<li>LIVE is often empty in advisory posture (most cases route to review) — the demonstration book in <b>TEST</b>
shows the screen fully populated.</li>
</ul>`
  },

  ebm_shape_strips: {
    title: "EBM shape functions & term contributions",
    body: `
<h4>What this shows</h4>
<p>An Explainable Boosting Machine's learned <b>shape function</b> for each variable: the variable's range cut
into bins, each bin carrying an additive log-odds score — red raises PD, green lowers it. The score panel
shows the same terms evaluated for one applicant.</p>
<h4>How to read it</h4>
<ul>
<li>Read a strip left-to-right as "what the model does as this variable grows". Non-monotonic patterns
(risk high at both extremes) are real, learnable shapes a linear scorecard cannot express.</li>
<li>Interaction chips (e.g. high missed-instalments × high debt burden) fire only when both conditions hold —
a compounding effect beyond the two main effects.</li>
</ul>
<h4>The statistics behind it</h4>
<p>An EBM is a <b>Generalized Additive Model</b> fitted by cyclic gradient boosting on shallow trees:
<span class="formula">logit(PD) = intercept + Σ fᵢ(xᵢ) + Σ fᵢⱼ(xᵢ, xⱼ)</span>
Each fᵢ is a binned step function learned from data (not hand-specified like WOE bins), so the model captures
non-linearities and selected pairwise interactions while remaining <b>fully inspectable</b> — scoring is just
lookups and a sum, and the strips ARE the model, not a post-hoc approximation of it. This is the "glassbox"
property: contrast SHAP on a GBM/RF, which explains a black box approximately. It is why the promotion gate
treats EBM explainability as natively satisfied while flagging SHAP-based models with a caution.</p>
<h4>What to look for</h4>
<ul>
<li>Bins with tiny sample support behind aggressive scores — the classic overfit signature; the gate's PSI and
calibration criteria exist to catch its consequences.</li>
<li>Shapes that contradict domain knowledge (e.g. risk falling as debt burden rises) — inspectability is only
valuable if someone looks.</li>
</ul>`
  },

  promotion_gate: {
    title: "ML/EBM promotion gate",
    body: `
<h4>What this shows</h4>
<p>For each ML/EBM challenger: the five governed criteria it must pass before it may carry <b>decision
weight</b>, each marked ✓ pass / ⚠ caution / ✗ fail, with the blocking reasons stated. Until promoted, every
challenger runs at exactly zero weight.</p>
<h4>How to read it</h4>
<ul>
<li><b>Discrimination</b>: AUC ≥ 0.70 and KS ≥ 0.30 — can the model rank risk at all?</li>
<li><b>Calibration (mandatory)</b>: a governed calibration must be <em>active</em> AND its measured deviation
|predicted − observed| ≤ 0.05. This is the load-bearing criterion: raw ML scores are rank-orderings dressed as
probabilities.</li>
<li><b>Stability</b>: PSI ≤ 0.25 between the training population and today's applicants.</li>
<li><b>Fairness/inclusion</b>: worst subgroup disparity ≤ 0.20.</li>
<li><b>Explainability</b>: EBM passes natively (glassbox); GBM/RF pass on SHAP with a ⚠ caution requiring
documented reason-code sign-off. Missing any metric fails closed.</li>
</ul>
<h4>The statistics behind it</h4>
<p><b>AUC</b> is the probability a random defaulter scores riskier than a random non-defaulter (0.5 = coin
flip; Gini = 2·AUC − 1). <b>KS</b> is the maximum gap between the cumulative score distributions of goods and
bads. <b>PSI</b> = Σ (share_now − share_then) × ln(share_now / share_then) over score deciles — the standard
alarm at 0.25. Calibration deviation ties the score to observed frequencies — without it a "PD" of 20% is
just a rank. The gate is re-checked at LIVE activation (dual control), so a calibration that lapses between
proposal and approval blocks the promotion; and a promoted model whose calibration is later suspended drops
out of scoring automatically.</p>
<h4>What to look for</h4>
<ul>
<li>Which criterion blocks: PSI failures mean recalibrate/retrain on fresher data, not tweak thresholds.</li>
<li>The weight policy on promotion: confidence-blended (like a champion) or a fixed cap ≤ 0.50 — an ML model
can never take majority control of the blend.</li>
</ul>`
  },

  explain_tab: {
    title: "Ranked drivers & reason codes",
    body: `
<h4>What this shows</h4>
<p>The two-layer explanation of the decision: the <b>decision path</b> (every step from gate to outcome, in
order) and the <b>ranked drivers</b> — each variable's contribution weighted by its model's share of the
ensemble — plus the same evidence translated into technical / credit-officer / applicant-facing reason codes.</p>
<h4>How to read it</h4>
<ul>
<li>Weighted influence = (β × WOE contribution) × (that model's ensemble weight). A strong driver in a
low-weight model can matter less than a moderate driver in a high-weight one.</li>
<li>Adverse codes are the top positive contributions; mitigating codes the top negative. The applicant-facing
list is deliberately simplified and capped at three.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Because the scorecards are additive in log-odds, the attribution here is <b>exact</b>, not approximated:
the contributions sum to the score by construction (contrast post-hoc methods like SHAP, which estimate
attributions for models where exactness is impossible). The two-layer design (per-model attribution × ensemble
weights) means the explanation survives the blend: you can always trace the combined PD back to named
variables in named models with named coefficients — the property that makes adverse-action reasoning
auditable.</p>
<h4>What to look for</h4>
<ul>
<li>The decision path's overlay steps: they show which governance rule (disagreement, bureau, confidence,
data quality) actually moved the lane — often more decision-relevant than the PD itself.</li>
<li>Reason codes that would surprise the applicant: the test of whether the model is usable in a regulated
adverse-action setting.</li>
</ul>`
  },

  cutoff_config: {
    title: "Cutoff ladder, overlays & pricing tables",
    body: `
<h4>What this shows</h4>
<p>The complete decision policy as configuration: the PD <b>ladder</b> (which PD range lands in which lane),
the <b>overlays</b> (confidence, data-quality, disagreement and bureau rules that can only make the lane more
conservative), and the band → pricing letter → coverage mapping.</p>
<h4>How to read it</h4>
<ul>
<li>Ladder rungs: 0–5% auto-accept · 5–10% accept with conditions · 10–15% conditional-or-refer ·
15–25% grey-zone refer · 25–35% reject-candidate refer · 35%+ reject candidate. With automated reject
disabled (the launch guardrail), the last rung still lands in Refer for human confirmation.</li>
<li>Overlays fire in a fixed order and are <b>monotone</b>: they can shift a case toward caution, never
toward acceptance. Key values: confidence &lt; 55 shifts one lane; ≥ 70 needed for auto-accept; ≥ 65 to
accept conditionally in the 10–15% band; data quality &lt; 55 blocks any automated accept.</li>
</ul>
<h4>The statistics behind it</h4>
<p>This is a <b>two-threshold (grey-zone) classifier</b>: instead of one cutoff pretending certainty, two
thresholds split the range into confident-accept / uncertain / confident-decline, and the uncertain middle
goes to humans — the optimal structure when a third option (review) exists and errors are asymmetric. The
routing matrix (Bank × Financial PD classes) adds a conjunction check: two independent models must both look
acceptable, and the more conservative of ladder-vs-matrix wins. The ladder is explicitly tagged an initial
policy pending validation — bands_validated=false — which is why every threshold is a governed parameter
rather than code.</p>
<h4>What to look for</h4>
<ul>
<li>Cases stacking just above a rung edge (see the register): evidence for a governed re-cut, not for
per-case exceptions.</li>
<li>Which overlay fires most (monitoring B4): the de-facto policy is whichever rule does the work.</li>
</ul>`
  },

  bureau_mapping: {
    title: "Bureau score → implied-PD mapping",
    body: `
<h4>What this shows</h4>
<p>The governed translation table from an external bureau score (CTOS / CBM) to an <b>implied PD</b>, and the
on/off switch for each source's participation as a zero-weight shadow opinion.</p>
<h4>How to read it</h4>
<ul>
<li>Each row maps a score band (lo ≤ score &lt; hi) to one implied PD. The mapping is a step function —
coarse by design, since bureau scores are ordinal instruments.</li>
<li>Bureau-implied PDs appear as grey dots in the dispersion panel and in the credit report's consensus
table. They carry <b>zero decision weight</b> — empirically verified: varying the bureau PD from 2% to 42%
leaves the combined PD, confidence and outcome unchanged; only the dispersion picture moves.</li>
</ul>
<h4>The statistics behind it</h4>
<p>A bureau score is calibrated to the bureau's own reference population and default definition — not to this
scheme's portfolio. Mapping it to a PD therefore imports a <b>base-rate assumption</b> that is at best
approximate (the same score can imply 4% PD in one portfolio and 9% in another). That is precisely why the
engine treats bureau-implied PDs as opinions for convergence analysis rather than votes: they add value as an
<b>independent check</b> (a bureau dot far from the internal cluster is a flag) without contaminating the
calibrated decision quantity. Editing the mapping is a governed change (dual control) so the translation
itself has an audit trail.</p>
<h4>What to look for</h4>
<ul>
<li>Bureau opinions that systematically sit above/below the internal models across many cases: evidence for
recalibrating this mapping to portfolio data — a governed edit, with the evidence attached.</li>
<li>Remember the separate bureau <b>signal</b> (adverse-conduct veto / corroboration modifier) still works
even while the implied PD carries no weight — conduct facts and score levels are different channels.</li>
</ul>`
  },

  reject_inference: {
    title: "Reject-inference register",
    body: `
<h4>What this shows</h4>
<p>Every non-accepted case retained for follow-up, tagged with the flags that matter for later model
correction: out-of-distribution, near-boundary, and (when a controlled pilot is active) pilot enrolment and
arm.</p>
<h4>How to read it</h4>
<ul>
<li>The register is an evidence store, not a queue: nothing here changes today's decisions.</li>
<li>Pilot rows: a randomised slice of grey-zone refers provisionally approved (never auto-rejected) to
observe their true outcomes; the treatment/control split is the point.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Models trained only on <b>accepted</b> loans suffer selection bias: the data never shows what declined
applicants would have done, so the model's view of the decline region is an extrapolation that hardens into
policy (and the bias compounds with every retraining generation). Reject inference is the corrective family —
follow-up via bureau performance of declined applicants, and, gold-standard, <b>randomised controlled
acceptance</b> of a small grey-zone slice, which yields unbiased outcome estimates exactly where the model is
least informed (near the boundary). The near-boundary and out-of-distribution flags mark where inference is
most valuable; the deployment gate keeps the whole apparatus off until governed on.</p>
<h4>What to look for</h4>
<ul>
<li>Volume in the near-boundary bucket: that is the size of the evidence opportunity a pilot would unlock.</li>
<li>When pilot outcomes mature: treatment-arm default rates near the accepted book's = the cutoff was too
tight; far above = it was right.</li>
</ul>`
  },

  model_performance: {
    title: "Model performance cards",
    body: `
<h4>What this shows</h4>
<p>Each registered model's credentials: type, version, status/role, and its validation metrics — principally
<b>AUC</b> on test data, plus (for challengers) the declared gate metrics.</p>
<h4>How to read it</h4>
<ul>
<li><b>AUC</b> (area under the ROC curve): the probability that a randomly chosen defaulter is scored riskier
than a randomly chosen non-defaulter. 0.5 = no discrimination (coin flip); credit scorecards typically live
in 0.65–0.80; the bank-statement champion tests at 0.770, the financial-statement one at 0.689.</li>
<li>Gini = 2·AUC − 1 is the same information rescaled; KS is the maximum vertical gap between the goods' and
bads' cumulative score distributions.</li>
<li><b>PR-AUC</b> (average precision) re-scores discrimination under class imbalance: its baseline is the
sample bad rate, not 0.5, so it is the honest headline when defaults are rare. The bank model's 0.655 is
read against a 36% baseline; the financial model's 0.322 against 17% — both roughly double their baselines.</li>
<li><b>Brier</b> is the mean squared error of the probability forecasts — it scores calibration AND sharpness
together, where AUC/KS see only ranking. The <b>development calibration curve</b> next to the metrics shows
the probability meaning on the dev sample; the <b>PSI-by-segment</b> table shows whether today's applicants
still look like that sample (alert at 0.25, the same governed gate threshold).</li>
<li><b>Base rates</b>: the 36% / 17% "baseline default rates" are the DEVELOPMENT-SAMPLE bad rates — the
samples were bad-enriched by design. They are not portfolio forecasts; the governed calibration layer is
what re-anchors raw PDs to observed portfolio rates.</li>
</ul>
<h4>The statistics behind it</h4>
<p>AUC/KS/Gini measure <b>discrimination</b> — ranking power — and are wholly insensitive to calibration: a
model can rank perfectly while its "probabilities" are systematically wrong, and vice versa. That is why the
registry shows AUC while the calibration layer and reliability plot exist separately, and why the promotion
gate tests discrimination (AUC ≥ 0.70, KS ≥ 0.30) AND calibration independently. Test-set AUC is also an
optimistic ceiling: live AUC decays as the population drifts from the training sample — the reason PSI and
monthly monitoring accompany every model.</p>
<h4>What to look for</h4>
<ul>
<li>A higher-AUC challenger is <b>necessary but not sufficient</b> for promotion — stability, calibration,
fairness and explainability all gate independently.</li>
<li>The champions' AUC gap (0.770 vs 0.689) is why confidence weighting leans on the bank-statement model:
weights follow evidence quality.</li>
</ul>`
  },

  review_pack: {
    title: "Review pack & authority tier",
    body: `
<h4>What this shows</h4>
<p>The structured briefing a human reviewer receives — model outputs, combined view, bureau narrative,
disagreement, top risk drivers, data-quality warnings, a checklist — plus the <b>required authority tier</b>
for signing off.</p>
<h4>How to read it</h4>
<ul>
<li>Authority scales with risk and exception type: PD ≥ 35% needs the credit committee; 25–35% senior
credit; material model disagreement adds risk-management oversight; ordinary grey-zone cases sit with a
delegated officer.</li>
<li>The pack is never a blank page: it pre-ranks what the models found so review time goes to judgement, not
data assembly.</li>
</ul>
<h4>The statistics behind it</h4>
<p>The escalation ladder implements a simple decision-theoretic idea: the <b>cost of a wrong sign-off</b>
rises with PD and with model uncertainty, so the authority (and scrutiny) required should rise with it.
Routing disagreement cases to expert-plus-RMD reflects that a human choosing between two contradicting models
is resolving model risk, not credit risk — a different competence. Every override is typed and monitored
(B4), so the human layer generates its own performance evidence over time.</p>
<h4>What to look for</h4>
<ul>
<li>The checklist's "is the latest cash flow materially different from the model data?" — the highest-value
question, since data staleness is the most common legitimate override reason.</li>
<li>Escalations concentrating in one tier: capacity signal for that committee.</li>
</ul>`
  },

  coverage_matrix: {
    title: "Coverage matrix (run-all)",
    body: `
<h4>What this shows</h4>
<p>Every demonstration sample run through the real engine, with the <b>expected</b> outcome (what the sample
was designed to exercise) against the <b>actual</b> outcome the engine produced.</p>
<h4>How to read it</h4>
<ul>
<li>Each row is a live assessment (click through to its full decision record) — the matrix is a behavioural
regression test rendered as a table.</li>
<li>Agreement everywhere = the engine's decision surface matches its documented design across the covered
scenarios: gates, lanes, overlays, routing and vetoes.</li>
</ul>
<h4>The statistics behind it</h4>
<p>This is scenario-based validation: the samples are chosen to cover the <b>decision boundaries</b> (each
ladder rung, each overlay trigger, each veto) rather than to represent the applicant population — so
coverage, not frequency, is the design criterion. A mismatch between expected and actual is meaningful in
both directions: either the engine changed behaviour (regression) or the expectation was mis-documented
(specification drift). Note what this table does NOT test: statistical performance on real applicants —
that is the monitoring tab's job with matured outcomes.</p>
<h4>What to look for</h4>
<ul>
<li>Any mismatch after a governed settings change — the fastest smoke test that a threshold edit did what was
intended and nothing else.</li>
</ul>`
  },

  ensemble_blend: {
    title: "The confidence-weighted blend (worked)",
    body: `
<h4>What this shows</h4>
<p>The exact arithmetic that produced this decision's combined PD: each production model's PD, its
confidence, the weight derived from that confidence, and the weighted contributions summing to the
combined PD. Nothing is hidden — the blend is two multiplications and an addition.</p>
<h4>How to read it</h4>
<ul>
<li>The formula: <span class="formula">combined PD = Σ wᵢ × PDᵢ , wᵢ = confidenceᵢ / Σ confidenceⱼ</span>
over the production models that scored. A model that could not score (no inputs) simply drops out and the
weights renormalise.</li>
<li>Under the Phase 4 weighting policy, a promoted ML/EBM model may instead carry a governed <b>fixed</b>
weight; the remaining share is still split by confidence. Shadow challengers, unpromoted ML/EBM and
bureau-implied PDs carry exactly zero weight — they never appear in this table.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Weighting by confidence is inverse-variance weighting in spirit: confidence proxies the reliability of
each model's estimate (data completeness, freshness, model strength, population fit), so the blend leans
toward the estimate with less expected error — the classical minimum-variance way to combine two unbiased
estimators. Averaging two partially-independent views also cancels part of their idiosyncratic error
(variance reduction) — the property the <b>Ensemble backtest</b> demonstrates empirically. One caveat the
backtest also surfaces: averaging is only fully meaningful when both PDs live on the same scale, which is
why governed calibration precedes decision weight.</p>
<h4>What to look for</h4>
<ul>
<li>Weights far from 50/50: one model's data is materially weaker for this case — check its confidence
components before trusting the blend.</li>
<li>The blend sitting between two very different PDs: the dispersion panel and disagreement overlay — not
the average — are what protects the decision in that case.</li>
</ul>`
  },

  blend_backtest: {
    title: "Ensemble backtest (blend vs single models)",
    body: `
<h4>What this shows</h4>
<p>A controlled experiment: the same synthetic applicants scored by the Bank model alone, the Financial
model alone, an equal-weight blend, the production confidence-weighted blend, and the blend after
per-model Platt calibration — all evaluated against simulated outcomes, averaged over several seeded
replications.</p>
<h4>How to read it</h4>
<ul>
<li>Compare <b>rows</b>, not absolute values: outcomes are simulated, so only relative differences between
strategies mean anything. The green row (calibrated blend) and blue row (production blend) are the ones
to compare against the two single-model rows.</li>
<li><b>Brier (raw) vs Brier (calibrated)</b> tells the base-rate story: raw Briers are poor because each
scorecard is anchored to its bad-enriched development sample (36% / 17%); after the Platt re-anchor — the
same correction the governed calibration layer performs — they collapse, while AUC/PR-AUC/KS (rank
metrics) do not move.</li>
<li>The <b>per-replication spread</b> next to the mean advantage shows the sampling noise honestly — a
single replication's edge can be luck; the mean across replications is the signal.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Each applicant has a latent creditworthiness factor; every registered variable is a noisy indicator of
it, and each model reads six of them. Averaging the two models' estimates cancels part of their
independent errors — <span class="formula">Var(mean) ≈ Var(single) × (1 + ρ) / 2</span> for correlation
ρ between the views — which is precisely why ensembles beat their members when the members are good AND
diverse. The blend advantage is reported against the <i>best</i> single model (a conservative comparator),
and the advantage concentrates in the <b>calibrated</b> blend because raw-PD averaging mixes two different
sample scales — the empirical case for the rule that calibration precedes decision weight.</p>
<h4>What to look for</h4>
<ul>
<li>Change the seed: the ranking of the two single models may flip (sampling noise), but the calibrated
blend should stay at or near the top — robustness you can test yourself.</li>
<li>This is a laboratory result on synthetic outcomes: the production claim it supports is the blend's
variance-reduction <i>mechanism</i>, not a live performance number — that evidence comes from Monitoring
as real outcomes mature.</li>
</ul>`
  },

  model_edit_sim: {
    title: "Model edit / recalibration simulators",
    body: `
<h4>What this shows</h4>
<p>The change-impact preview for governed model changes: score a representative applicant with the current
model versus your proposed edit (intercept, coefficients, variables) or recalibration (α, β), and see the PD
before → after and the delta — <b>before</b> anything is submitted or activated.</p>
<h4>How to read it</h4>
<ul>
<li>The simulation is stateless: nothing is stored, nothing changes behaviour. It exists so a proposer knows
the magnitude of what they are proposing and an approver knows what they are approving.</li>
<li>The delta is shown on one representative case — a point probe, not a portfolio study.</li>
</ul>
<h4>The statistics behind it</h4>
<p>Because the scorecard is linear in log-odds, edits have exactly predictable mechanics: changing a
coefficient β scales that variable's contribution (β × WOE) proportionally; changing the intercept shifts
every applicant's logit equally — which moves PDs <b>non-uniformly</b> (the sigmoid is steepest near 50%),
compressing changes at the extremes. Platt recalibration (α, β on the logit) is the same arithmetic applied
globally. A single-case preview can therefore under- or over-state the portfolio effect; the calibration
tab's simulate (which sweeps the demo population and reports the band-mix shift) is the portfolio-level
counterpart.</p>
<h4>What to look for</h4>
<ul>
<li>Small parameter change, large PD delta = the case sits on the steep part of the sigmoid; check a few more
samples before proposing.</li>
<li>Edits that flip the sample's risk band: those change lanes and pricing, not just decimals — say so in the
change reason.</li>
</ul>`
  },
};
