/* MicroFlex chart toolkit (v0.11.0) — dependency-free SVG, themed via the app's
   CSS variables (so charts auto-track the blue palette + --risk-* band colors and
   print into the PDFs). Each function returns an SVG string; callers keep the
   data table alongside as the accessible source of truth. */
(function () {
  const RISK = ["var(--risk-low)", "var(--risk-low-med)", "var(--risk-med)",
                "var(--risk-med-high)", "var(--risk-high)"];
  const TRACK = "#EFF6FF";
  const n1 = (v) => Math.round((v + Number.EPSILON) * 10) / 10;

  function bandGauge(pdPercent, ceilingPercent) {
    if (pdPercent == null)
      return `<svg viewBox="0 0 300 40" width="100%" role="img" aria-label="No PD to plot">
        <title>No PD</title><text x="150" y="24" text-anchor="middle" font-size="12"
        fill="var(--slate)" font-family="sans-serif">No assessable PD</text></svg>`;
    const X = (p) => 10 + Math.max(0, Math.min(35, p)) * 8;       // 0–35% → 10–290
    const mx = X(pdPercent), cx = ceilingPercent == null ? null : X(ceilingPercent);
    const bands = [[10, 40, 0], [50, 40, 1], [90, 40, 2], [130, 80, 3], [210, 80, 4]];
    return `<svg viewBox="0 0 300 84" width="100%" role="img"
      aria-label="PD ${n1(pdPercent)} percent against risk bands; eligible-PD ceiling ${ceilingPercent == null ? "not set" : n1(ceilingPercent) + " percent"}.">
      <title>Risk band and PD position</title>
      ${bands.map(([x, w, i]) => `<rect x="${x}" y="34" width="${w}" height="16" fill="${RISK[i]}"/>`).join("")}
      <g fill="var(--slate)" font-size="11" text-anchor="middle" font-family="sans-serif">
        <text x="10" y="64">0</text><text x="50" y="64">5</text><text x="90" y="64">10</text>
        <text x="130" y="64">15</text><text x="210" y="64">25</text><text x="290" y="64">35%</text></g>
      ${cx == null ? "" : `<line x1="${cx}" y1="28" x2="${cx}" y2="56" stroke="var(--ink-navy)" stroke-width="1.5" stroke-dasharray="3 2"/>
        <text x="${cx}" y="80" fill="var(--ink-navy)" font-size="11" text-anchor="middle" font-family="sans-serif">ceiling ${n1(ceilingPercent)}%</text>`}
      <polygon points="${mx},30 ${mx - 5},20 ${mx + 5},20" fill="var(--ink)"/>
      <text x="${Math.max(24, Math.min(276, mx))}" y="14" fill="var(--ink)" font-size="12" font-weight="600" text-anchor="middle" font-family="sans-serif">PD ${n1(pdPercent)}%</text>
    </svg>`;
  }

  function confidenceBar(score, level) {
    if (score == null) return "";
    const w = Math.max(0, Math.min(100, score)) * 2.8;
    const fill = score < 55 ? "var(--risk-med-high)" : "var(--cgc-blue)";
    const tick = (v) => 10 + v * 2.8;
    return `<svg viewBox="0 0 300 40" width="100%" role="img"
      aria-label="Confidence ${Math.round(score)} of 100 (${level || ""}); 55 lowers the lane, 70 needed to auto-accept.">
      <title>Confidence vs thresholds</title>
      <rect x="10" y="10" width="280" height="12" rx="3" fill="${TRACK}"/>
      <rect x="10" y="10" width="${w}" height="12" rx="3" fill="${fill}"/>
      <line x1="${tick(55)}" y1="6" x2="${tick(55)}" y2="26" stroke="var(--slate)" stroke-width="1.5" stroke-dasharray="3 2"/>
      <line x1="${tick(70)}" y1="6" x2="${tick(70)}" y2="26" stroke="var(--slate)" stroke-width="1.5" stroke-dasharray="3 2"/>
      <g fill="var(--slate)" font-size="11" text-anchor="middle" font-family="sans-serif">
        <text x="${tick(55)}" y="36">55</text><text x="${tick(70)}" y="36">70</text></g>
    </svg>`;
  }

  function exposureBar(used, cap) {
    const pct = cap ? Math.min(100, used / cap * 100) : 0;
    return `<svg viewBox="0 0 300 12" width="100%" role="img" aria-label="Exposure ${Math.round(pct)} percent of cap">
      <title>Exposure utilisation</title>
      <rect x="10" y="1" width="280" height="10" rx="3" fill="${TRACK}"/>
      <rect x="10" y="1" width="${pct * 2.8}" height="10" rx="3" fill="var(--cgc-blue)"/></svg>`;
  }

  function tripwireZone(npf, review, halt) {
    review = review || 5; halt = halt || 10;
    const axis = Math.max(halt * 1.4, (npf || 0) * 1.2, 12);
    const X = (v) => 10 + (v / axis) * 280;
    const nx = X(npf || 0);
    return `<svg viewBox="0 0 300 40" width="100%" role="img"
      aria-label="NPF ${n1(npf || 0)} percent; tripwires at ${review} and ${halt} percent.">
      <title>NPF tripwire</title>
      <rect x="10" y="6" width="${X(review) - 10}" height="14" fill="var(--risk-low)"/>
      <rect x="${X(review)}" y="6" width="${X(halt) - X(review)}" height="14" fill="var(--risk-med)"/>
      <rect x="${X(halt)}" y="6" width="${290 - X(halt)}" height="14" fill="var(--risk-high)"/>
      <line x1="${nx}" y1="2" x2="${nx}" y2="24" stroke="var(--ink)" stroke-width="2"/>
      <polygon points="${nx},2 ${nx - 5},-5 ${nx + 5},-5" fill="var(--ink)" transform="translate(0,7)"/>
      <g fill="var(--slate)" font-size="11" text-anchor="middle" font-family="sans-serif">
        <text x="${X(review)}" y="34">review ${review}%</text><text x="${X(halt)}" y="34">halt ${halt}%</text></g>
    </svg>`;
  }

  function donut(parts, centerTop, centerBot) {
    const total = parts.reduce((s, p) => s + (p.value || 0), 0) || 1;
    const C = 2 * Math.PI * 42;
    let off = 0;
    const arcs = parts.map((p) => {
      const len = (p.value || 0) / total * C;
      const a = `<circle cx="60" cy="60" r="42" fill="none" stroke="${p.color}" stroke-width="16"
        stroke-dasharray="${n1(len)} ${n1(C - len)}" stroke-dashoffset="${n1(-off)}"/>`;
      off += len; return a;
    }).join("");
    const label = parts.map((p) => `${p.label} ${Math.round((p.value || 0) / total * 100)}%`).join("; ");
    return `<svg viewBox="0 0 120 120" width="108" height="108" role="img" aria-label="${label}">
      <title>${centerTop || "Mix"}</title>
      <g transform="rotate(-90 60 60)"><circle cx="60" cy="60" r="42" fill="none" stroke="${TRACK}" stroke-width="16"/>${arcs}</g>
      ${centerTop ? `<text x="60" y="${centerBot ? 58 : 64}" text-anchor="middle" font-size="15" font-weight="600" fill="var(--ink-navy)" font-family="sans-serif">${centerTop}</text>` : ""}
      ${centerBot ? `<text x="60" y="72" text-anchor="middle" font-size="11" fill="var(--slate)" font-family="sans-serif">${centerBot}</text>` : ""}
    </svg>`;
  }

  /* Axis maximum for the PD dot-plot: the next multiple of 5 above the largest
     plotted value, floored at 35 so low-PD cases stay comparable. Deliberately
     NOT capped: a capped axis clamps every high PD onto the same end pixel, so
     "62% and 95%" and "95% and 96%" render identically. */
  function pdAxisMax(points, combinedPct) {
    const vals = (points || []).map(p => p && p.pd).filter(v => v != null);
    if (combinedPct != null) vals.push(combinedPct);
    return Math.max(35, Math.ceil(Math.max(0, ...vals) / 5) * 5);
  }

  /* Model-opinion dispersion (convergence / divergence).
     The combined marker is a SUMMARY of the weighted models, not one of the
     opinions, so it is drawn on its own row above the data with a drop-line to
     the axis. Drawing it in the dot row (as before) hid the very models it
     averages — in the same brand hex, painted last, and larger than a dot — so
     the only dots left visible were zero-weight challengers, making a correct
     weighted mean look impossible. Coincident dots dodge vertically: agreement
     is the signal this chart exists to show, and it must stay countable. */
  const escT = (v) => String(v == null ? "" : v)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  function dotPlot(points, combinedPct, maxPct) {
    const pts = (points || []).filter(p => p.pd != null);
    maxPct = maxPct || pdAxisMax(pts, combinedPct);
    const L = 14, R = 306, AXIS = 52, ROW = 39, SUM = 16;
    const X = (p) => L + Math.max(0, Math.min(maxPct, p)) / maxPct * (R - L);
    const roleColor = { production: "var(--cgc-blue)", shadow: "var(--bright-blue)", external: "var(--slate)" };
    const roleName = { production: "carries decision weight", shadow: "challenger, zero weight", external: "bureau view, zero weight" };
    const guides = [5, 10, 15, 25].filter(v => v < maxPct).map(v =>
      `<line x1="${n1(X(v))}" y1="26" x2="${n1(X(v))}" y2="${AXIS}" stroke="var(--line)" stroke-width="1"/>`).join("");

    const placed = pts.map(p => ({ ...p, x: X(p.pd) })).sort((a, b) => a.x - b.x);
    // Per-lane occupancy, not a modulo cycle: with 4+ coincident opinions a
    // cycling lane index wraps straight back onto lane 0 and re-collides.
    const OFF = [0, -9, 9], laneX = [-99, -99, -99];
    placed.forEach(p => {
      let lane = laneX.findIndex(lx => p.x - lx >= 8);
      if (lane < 0) lane = laneX.indexOf(Math.min(...laneX));  // no clear lane: oldest
      p.cy = ROW + OFF[lane];
      laneX[lane] = p.x;
    });
    const dots = placed.map(p =>
      `<circle cx="${n1(p.x)}" cy="${p.cy}" r="4" fill="${roleColor[p.role] || "var(--slate)"}"
         stroke="#fff" stroke-width="1"><title>${escT(p.label)}: ${n1(p.pd)}% — ${roleName[p.role] || "zero weight"}${
        p.pd > maxPct ? " (beyond axis, drawn at the edge)" : ""}</title></circle>`).join("");

    const cx = combinedPct == null ? "" : (() => {
      const x = n1(X(combinedPct));
      return `<line x1="${x}" y1="23" x2="${x}" y2="${AXIS}" stroke="var(--ink-navy)"
          stroke-width="1" stroke-dasharray="2 2" opacity="0.55"/>
        <polygon points="${x},${SUM - 7} ${x - 6},${SUM} ${x},${SUM + 7} ${x + 6},${SUM}"
          fill="var(--ink-navy)" stroke="#fff" stroke-width="1"><title>Combined PD ${n1(combinedPct)
        }% — weighted blend of the production models only</title></polygon>`;
    })();

    const roles = [["production", "production"], ["shadow", "challenger"], ["external", "bureau"]]
      .filter(([k]) => pts.some(p => p.role === k));
    const key = roles.map(([k, lab], i) =>
      `<tspan${i ? ' dx="7"' : ""} fill="${roleColor[k]}">●</tspan><tspan> ${lab}</tspan>`).join("");
    const byRole = roles.map(([k, lab]) => `${pts.filter(p => p.role === k).length} ${lab}`).join(", ");

    return `<svg viewBox="0 0 320 80" width="100%" role="img"
      aria-label="Model-opinion dispersion: ${pts.length} views (${byRole || "none"}); combined PD ${
      combinedPct == null ? "not available" : n1(combinedPct) + " percent"}, the weighted blend of the production models only.">
      <title>Model-opinion dispersion</title>
      <line x1="${L}" y1="${AXIS}" x2="${R}" y2="${AXIS}" stroke="var(--line)" stroke-width="1"/>
      ${guides}${cx}${dots}
      <g fill="var(--slate)" font-size="11" font-family="sans-serif">
        <text x="${L}" y="64">0</text><text x="${R}" y="64" text-anchor="end">${maxPct}%</text>
        <text x="160" y="64" text-anchor="middle">PD across model views</text></g>
      <g fill="var(--slate)" font-size="9" font-family="sans-serif">
        <text x="160" y="76" text-anchor="middle"><tspan fill="var(--ink-navy)">◆</tspan><tspan> combined (production-weighted)</tspan><tspan dx="9"></tspan>${key}</text></g>
    </svg>`;
  }

  function lineChart(series, opts) {
    opts = opts || {};
    const xMax = opts.xMax || 100, yMax = opts.yMax || 100;
    const l = 44, r = 310, t = 14, b = 156;
    const X = (x) => l + (x / xMax) * (r - l);
    const Y = (y) => b - (y / yMax) * (b - t);
    const yticks = [0, yMax / 2, yMax].map(v =>
      `<line x1="${l}" y1="${n1(Y(v))}" x2="${r}" y2="${n1(Y(v))}" stroke="var(--line)" stroke-width="1"/>
       <text x="${l - 6}" y="${n1(Y(v)) + 4}" text-anchor="end" font-size="11" fill="var(--slate)" font-family="sans-serif">${n1(v)}${opts.yUnit || ""}</text>`).join("");
    const xticks = (opts.xTicks || []).map(v =>
      `<text x="${n1(X(v))}" y="${b + 16}" text-anchor="middle" font-size="11" fill="var(--slate)" font-family="sans-serif">${v}</text>`).join("");
    const ref = opts.refLine ?
      `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(Math.min(xMax, yMax))}" y2="${Y(Math.min(xMax, yMax))}" stroke="var(--slate)" stroke-width="1" stroke-dasharray="4 3"/>` : "";
    const lines = (series || []).map(s => {
      const pts = s.points.map(p => `${n1(X(p.x))},${n1(Y(p.y))}`).join(" ");
      const dots = s.points.map(p => `<circle cx="${n1(X(p.x))}" cy="${n1(Y(p.y))}" r="2.5" fill="${s.color}"/>`).join("");
      return `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2"${s.dashed ? ' stroke-dasharray="5 3"' : ""}/>${dots}`;
    }).join("");
    return `<svg viewBox="0 0 320 184" width="100%" role="img" aria-label="${opts.aria || "line chart"}">
      <title>${opts.title || "Chart"}</title>
      ${yticks}${ref}
      <line x1="${l}" y1="${b}" x2="${r}" y2="${b}" stroke="var(--slate)" stroke-width="1"/>
      <line x1="${l}" y1="${t}" x2="${l}" y2="${b}" stroke="var(--slate)" stroke-width="1"/>
      ${lines}${xticks}
      ${opts.xLabel ? `<text x="${(l + r) / 2}" y="180" text-anchor="middle" font-size="11" fill="var(--slate)" font-family="sans-serif">${opts.xLabel}</text>` : ""}
    </svg>`;
  }

  function heatmap(rows, cols, cells, opts) {
    opts = opts || {};
    // CGC-blue ramp (light tint → CGC Blue #003A70), brand-aligned.
    const ramp = ["#EAF1F8", "#C7DBED", "#9BBFDD", "#5C8FBF", "#1F5C95", "#003A70"];
    const flat = cells.flat();
    const lo = Math.min(...flat), hi = Math.max(...flat);
    const shade = (v) => ramp[hi === lo ? 0 : Math.min(ramp.length - 1, Math.floor((v - lo) / (hi - lo) * ramp.length))];
    const dark = (v) => (hi === lo ? false : (v - lo) / (hi - lo) > 0.6);
    const cw = 48, ch = 26, lw = 96, th = 22;
    const W = lw + cols.length * cw, H = th + rows.length * ch + 4;
    const colLabels = cols.map((c, ci) =>
      `<text x="${lw + ci * cw + cw / 2}" y="16" text-anchor="middle" font-size="11" fill="var(--slate)" font-family="sans-serif">${c}</text>`).join("");
    const grid = rows.map((rlab, ri) => {
      const rowLabel = `<text x="${lw - 6}" y="${th + ri * ch + 17}" text-anchor="end" font-size="11" fill="var(--ink)" font-family="sans-serif">${rlab}</text>`;
      const cellsR = cols.map((c, ci) => {
        const v = cells[ri][ci];
        return `<rect x="${lw + ci * cw}" y="${th + ri * ch}" width="${cw - 2}" height="${ch - 2}" rx="3" fill="${shade(v)}"/>
          <text x="${lw + ci * cw + (cw - 2) / 2}" y="${th + ri * ch + 17}" text-anchor="middle" font-size="11"
            fill="${dark(v) ? "#fff" : "var(--ink-navy)"}" font-family="sans-serif">${n1(v)}</text>`;
      }).join("");
      return rowLabel + cellsR;
    }).join("");
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${opts.aria || "heatmap"}">
      <title>${opts.title || "Heatmap"}</title>${colLabels}${grid}</svg>`;
  }

  /* Decision waterfall (v0.15.0) — how each WOE×coefficient term moves the score
     from the baseline (intercept) to the final logit. Drawn in LOG-ODDS space —
     the only space where the terms are additive (intercept + Σ contributions =
     logit). PD is non-linear, so PD is shown only at the two endpoints. Adverse
     terms (raise PD) use --risk-high; mitigating terms use --risk-low. */
  function waterfall(baseline, steps, opts) {
    opts = opts || {};
    steps = (steps || []).filter(s => s && s.value != null);
    let cum = baseline;
    const rows = [{ label: opts.baseLabel || "Baseline (intercept)", from: 0, to: baseline, kind: "base", value: baseline }];
    steps.forEach(s => { const from = cum; cum += s.value; rows.push({ label: s.label, from, to: cum, kind: s.value >= 0 ? "up" : "down", value: s.value }); });
    const total = cum;
    rows.push({ label: opts.totalLabel || "Score (logit)", from: 0, to: total, kind: "total", value: total });
    const xs = [0].concat(rows.map(r => r.from)).concat(rows.map(r => r.to));
    let lo = Math.min(...xs), hi = Math.max(...xs);
    const pad = (hi - lo) * 0.14 || 1; lo -= pad; hi += pad;
    const L = 134, R = 304, rowH = 21, top = 26;
    const X = (v) => L + (v - lo) / (hi - lo) * (R - L);
    const H = top + rows.length * rowH + 22;
    const COL = { base: "var(--ink-navy)", total: "var(--ink-navy)", up: "var(--risk-high)", down: "var(--risk-low)" };
    const zero = (lo <= 0 && hi >= 0) ? `<line x1="${n1(X(0))}" y1="${top - 6}" x2="${n1(X(0))}" y2="${top + rows.length * rowH - 2}" stroke="var(--line)" stroke-width="1"/>` : "";
    const body = rows.map((r, i) => {
      const y = top + i * rowH + 2, x1 = X(Math.min(r.from, r.to)), x2 = X(Math.max(r.from, r.to)), w = Math.max(2, x2 - x1);
      const lbl = r.label.length > 22 ? r.label.slice(0, 21) + "…" : r.label;
      let val = (r.kind === "base" || r.kind === "total") ? n1(r.value).toFixed(2) : (r.value >= 0 ? "+" : "") + n1(r.value).toFixed(2);
      if (r.kind === "base" && opts.startPct != null) val += "  ·  PD " + n1(opts.startPct) + "%";
      if (r.kind === "total" && opts.endPct != null) val += "  ·  PD " + n1(opts.endPct) + "%";
      const wide = (r.kind === "base" || r.kind === "total");
      // Full-width base/total bars: value sits inside the bar (white). Step bars:
      // value sits just past the growing end (left/right depending on sign).
      const valText = wide
        ? `<text x="${n1((x1 + x2) / 2)}" y="${y + 11}" text-anchor="middle" font-size="9.5" fill="#fff" font-family="sans-serif">${val}</text>`
        : (() => {
            const grows = r.to >= r.from, xe = X(r.to);
            const tx = grows ? xe + 4 : xe - 4, anchor = grows ? "start" : "end";
            return `<text x="${n1(tx)}" y="${y + 11}" text-anchor="${anchor}" font-size="9.5" fill="var(--slate)" font-family="sans-serif">${val}</text>`;
          })();
      return `<text x="${L - 8}" y="${y + 11}" text-anchor="end" font-size="10.5" fill="var(--ink)" font-family="sans-serif">${lbl}</text>
        <rect x="${n1(x1)}" y="${y}" width="${n1(w)}" height="${rowH - 7}" rx="2" fill="${COL[r.kind]}"${(r.kind === "up" || r.kind === "down") ? ' fill-opacity="0.88"' : ""}><title>${r.label}: ${val}</title></rect>
        ${valText}`;
    }).join("");
    return `<svg viewBox="0 0 320 ${H}" width="100%" role="img" aria-label="${opts.aria || "Score contribution waterfall in log-odds; PD shown at the baseline and the final score."}">
      <title>${opts.title || "Score contributions (waterfall)"}</title>
      <text x="${L}" y="16" font-size="10" fill="var(--slate)" font-family="sans-serif">log-odds (additive) — PD at the ends only →</text>
      ${zero}${body}</svg>`;
  }

  /* Eligibility status board (v0.15.0) — the ECs as a colour strip with the
     binding constraint(s) marked. Hover each cell for the criterion + detail. */
  function statusBoard(items, opts) {
    opts = opts || {};
    items = items || [];
    const COL = { PASS: "var(--risk-low)", FAIL: "var(--risk-high)", NOT_ASSESSED: "#94A3B8" };
    const n = items.length || 1, L = 10, R = 310, gap = 2, y = 24, h = 22;
    const cw = (R - L - gap * (n - 1)) / n;
    const cells = items.map((it, i) => {
      const x = L + i * (cw + gap), cx = x + cw / 2, c = COL[it.status] || "#94A3B8";
      const mark = it.binding ? `<polygon points="${n1(cx - 5)},${y - 10} ${n1(cx + 5)},${y - 10} ${n1(cx)},${y - 3}" fill="var(--ink-navy)"/>` : "";
      return `${mark}<rect x="${n1(x)}" y="${y}" width="${n1(cw)}" height="${h}" rx="3" fill="${c}"${it.binding ? ' stroke="var(--ink-navy)" stroke-width="2"' : ""}>
        <title>${it.label}: ${it.status === "NOT_ASSESSED" ? "not assessed" : it.status}${it.detail ? " — " + it.detail : ""}${it.binding ? "  (binding constraint)" : ""}</title></rect>`;
    }).join("");
    const legend = ["PASS", "FAIL", "NOT_ASSESSED"].map((s, i) => {
      const lx = 10 + i * 104, c = items.filter(t => t.status === s).length;
      return `<rect x="${lx}" y="${y + h + 12}" width="11" height="11" rx="2" fill="${COL[s]}"/>
        <text x="${lx + 16}" y="${y + h + 22}" font-size="11" fill="var(--slate)" font-family="sans-serif">${s === "NOT_ASSESSED" ? "n/a" : s.toLowerCase()} ${c}</text>`;
    }).join("");
    return `<svg viewBox="0 0 320 ${y + h + 32}" width="100%" role="img" aria-label="${opts.aria || "Eligibility criteria status"}">
      <title>${opts.title || "Eligibility criteria"}</title>${cells}${legend}</svg>`;
  }

  /* Distance-to-threshold dial (v0.15.0) — the case's PD against three governed
     references at once: the eligible-PD ceiling, the nearest risk-band edge, and
     the accept/refer cutoff. opts.verdict is a one-line marginality call. */
  function thresholdDial(pd, markers, opts) {
    opts = opts || {};
    const maxPct = opts.maxPct || 35;
    const L = 14, R = 306, X = (p) => L + Math.max(0, Math.min(maxPct, p)) / maxPct * (R - L);
    const bands = [[0, 5, 0], [5, 10, 1], [10, 15, 2], [15, 25, 3], [25, maxPct, 4]];
    const bandRects = bands.map(([a, b, i]) => `<rect x="${n1(X(a))}" y="34" width="${n1(X(b) - X(a))}" height="12" fill="${RISK[i]}" fill-opacity="0.4"/>`).join("");
    const mk = (markers || []).filter(m => m && m.value != null).map((m, i) => {
      const x = X(m.value), ly = i % 2 ? 22 : 12;
      return `<line x1="${n1(x)}" y1="30" x2="${n1(x)}" y2="48" stroke="${m.color || "var(--ink-navy)"}" stroke-width="1.5" stroke-dasharray="3 2"/>
        <text x="${n1(Math.max(28, Math.min(300, x)))}" y="${ly}" text-anchor="middle" font-size="10" fill="${m.color || "var(--ink-navy)"}" font-family="sans-serif">${m.label} ${n1(m.value)}%</text>`;
    }).join("");
    const px = X(pd);
    const needle = pd == null ? "" : `<polygon points="${n1(px)},48 ${n1(px) - 5},57 ${n1(px) + 5},57" fill="var(--ink)"/>
      <text x="${n1(Math.max(22, Math.min(300, px)))}" y="69" text-anchor="middle" font-size="11" font-weight="600" fill="var(--ink)" font-family="sans-serif">PD ${n1(pd)}%</text>`;
    const verdict = opts.verdict ? `<text x="160" y="83" text-anchor="middle" font-size="11" fill="var(--ink-navy)" font-family="sans-serif">${opts.verdict}</text>` : "";
    return `<svg viewBox="0 0 320 ${opts.verdict ? 88 : 74}" width="100%" role="img" aria-label="${opts.aria || "Distance to decision thresholds"}">
      <title>${opts.title || "Distance to thresholds"}</title>
      ${bandRects}${mk}${needle}${verdict}</svg>`;
  }

  /* Money waterfall (v0.30.0) — a bespoke, RM-denominated waterfall for
     portfolio economics. Unlike waterfall() (risk-coloured, logit-scaled),
     this is money-coloured: income green, cost red, net blue/red by sign.
     rows: [{label, value, kind}] where kind ∈ 'income'|'cost'|'net'; the
     income row seeds the running total, cost rows float down, the net row is
     drawn as a full bar from zero. Values are RM (income +, cost −). */
  function moneyWaterfall(rows, opts) {
    opts = opts || {};
    rows = (rows || []).filter(r => r && r.value != null);
    if (!rows.length) return "";
    const rm = (v) => "RM " + Math.round(Math.abs(v)).toLocaleString();
    let cum = 0;
    const bars = rows.map(r => {
      if (r.kind === "net") return { ...r, from: 0, to: r.value };
      if (r.kind === "income") { const b = { ...r, from: 0, to: r.value }; cum = r.value; return b; }
      const from = cum; cum += r.value; return { ...r, from, to: cum };
    });
    const xs = [0];
    bars.forEach(b => { xs.push(b.from, b.to); });
    let lo = Math.min(...xs), hi = Math.max(...xs);
    const pad = (hi - lo) * 0.16 || 1; lo -= pad; hi += pad;
    const L = 150, R = 348, rowH = 30, top = 12;
    const X = (v) => L + (v - lo) / (hi - lo) * (R - L);
    const H = top + bars.length * rowH + 8;
    const COL = { income: "var(--risk-low)", cost: "var(--risk-high)" };
    const zero = (lo <= 0 && hi >= 0)
      ? `<line x1="${n1(X(0))}" y1="${top - 4}" x2="${n1(X(0))}" y2="${top + bars.length * rowH - 6}" stroke="var(--line)" stroke-width="1"/>` : "";
    const VW = 360;                         // viewBox width
    const body = bars.map((b, i) => {
      const y = top + i * rowH + 2;
      const x1 = X(Math.min(b.from, b.to)), x2 = X(Math.max(b.from, b.to));
      const w = Math.max(2, x2 - x1);
      const col = b.kind === "net" ? (b.value >= 0 ? "var(--ink-navy)" : "var(--risk-high)") : COL[b.kind];
      const strong = b.kind === "net";
      const lbl = b.label.length > 22 ? b.label.slice(0, 21) + "…" : b.label;
      const val = (b.kind === "cost" ? "−" : b.value < 0 ? "−" : "") + rm(b.value);
      const valW = val.length * 6.4 + 8;     // rough label width at 11px
      // Prefer the value INSIDE the bar (right-aligned, white) — a bar's edge
      // can sit at the far right (clip) or far left (over the gutter), so an
      // outside label is unsafe. Only place outside-right for a thin bar, and
      // clamp to the viewBox so nothing is ever clipped.
      let vx, anchor, fill;
      if (w >= valW) { vx = x2 - 5; anchor = "end"; fill = "#fff"; }
      else if (x2 + 4 + valW <= VW - 4) { vx = x2 + 5; anchor = "start"; fill = "var(--ink)"; }
      else { vx = VW - 4; anchor = "end"; fill = "var(--ink)"; }
      return `<text x="${L - 8}" y="${y + 14}" text-anchor="end" font-size="11.5" ${strong ? 'font-weight="700"' : ""} fill="var(--ink)" font-family="sans-serif">${lbl}</text>
        <rect x="${n1(x1)}" y="${y}" width="${n1(w)}" height="20" rx="3" fill="${col}" fill-opacity="${strong ? 1 : 0.88}"/>
        <text x="${n1(vx)}" y="${y + 14}" text-anchor="${anchor}" font-size="11" ${strong ? 'font-weight="700"' : ""} fill="${fill}" font-family="sans-serif">${val}</text>`;
    }).join("");
    return `<svg viewBox="0 0 360 ${H}" width="100%" role="img" aria-label="${opts.aria || "Portfolio economics waterfall"}">
      <title>${opts.title || "Portfolio economics"}</title>
      ${zero}${body}</svg>`;
  }

  window.Charts = { bandGauge, confidenceBar, exposureBar, tripwireZone, donut, dotPlot, pdAxisMax, lineChart, heatmap, waterfall, moneyWaterfall, statusBoard, thresholdDial };
})();
