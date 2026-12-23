/* ==========================================================================
   Grant budget & indirect cost calculator — page wiring
   Reads the form, calls GrantBudgetCalc.compute(), writes the results.
   Stores nothing: no localStorage key, no query string, no handoff record.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.GrantBudgetCalc;
  if (!Calc) return;

  var FIELDS = [
    "salaries", "fringeRate", "supplies", "travel", "services", "equipment",
    "participant", "rental", "subaward", "indirectRate", "base", "matchMode",
    "matchPct", "documentedMatch"
  ];

  var PRESETS = {
    base: {
      salaries: 120000, fringeRate: 25, supplies: 12000, travel: 6000, services: 18000,
      equipment: 15000, participant: 8000, rental: 9000, subaward: 60000,
      indirectRate: 15, base: "mtdc", matchMode: "request", matchPct: 100, documentedMatch: 40000
    },
    nomeet: {
      salaries: 120000, fringeRate: 25, supplies: 12000, travel: 6000, services: 18000,
      equipment: 15000, participant: 8000, rental: 9000, subaward: 60000,
      indirectRate: 15, base: "mtdc", matchMode: "request", matchPct: 0, documentedMatch: 0
    },
    zero: {
      salaries: 120000, fringeRate: 25, supplies: 12000, travel: 6000, services: 18000,
      equipment: 15000, participant: 8000, rental: 9000, subaward: 60000,
      indirectRate: 0, base: "mtdc", matchMode: "request", matchPct: 0, documentedMatch: 0
    },
    negotiated: {
      salaries: 120000, fringeRate: 25, supplies: 12000, travel: 6000, services: 18000,
      equipment: 15000, participant: 8000, rental: 9000, subaward: 60000,
      indirectRate: 22, base: "mtdc", matchMode: "request", matchPct: 0, documentedMatch: 0
    }
  };

  var intFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function $(id) { return document.getElementById(id); }
  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }
  function pct1(n) {
    var r = Math.round(n * 10) / 10;
    return (r % 1 === 0 ? String(r) : r.toFixed(1)) + "%";
  }

  function getValues() {
    var out = {};
    FIELDS.forEach(function (key) {
      var el = $("f-" + key);
      out[key] = el ? el.value : "";
    });
    return out;
  }

  function setErrors(errors) {
    FIELDS.forEach(function (key) {
      var input = $("f-" + key);
      var box = $("err-" + key);
      if (!input) return;
      if (errors[key]) {
        input.setAttribute("aria-invalid", "true");
        if (box) { box.textContent = errors[key]; box.classList.add("is-on"); }
      } else {
        input.removeAttribute("aria-invalid");
        if (box) { box.textContent = ""; box.classList.remove("is-on"); }
      }
    });
  }

  function renderEmpty() {
    setText("out-total", "\u2014");
    var delta = $("out-delta");
    if (delta) { delta.className = "delta"; delta.innerHTML = "<b>\u2014</b>of the project paid by the funder"; }
    ["out-direct", "out-indirect", "out-request", "out-required", "out-documented", "out-gap"].forEach(function (id) {
      setText(id, "\u2014");
    });
    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = "Waiting on your numbers"; tierEl.className = "verdict__tier is-mid"; }
    setText("verdictHeadline", "Fill in the direct costs to build the budget.");
    setText("verdictBody", "The calculator needs at least one direct cost line, the indirect rate and base the funder allows, and the match requirement with what you can document.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    ["benchmarkNote", "curveBlock", "rateBlock", "tableBlock", "summaryBlock"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
  }

  function padEnd(s, n) {
    s = String(s);
    while (s.length < n) s += " ";
    return s;
  }

  function padStart(s, n) {
    s = String(s);
    while (s.length < n) s = " " + s;
    return s;
  }

  function buildSummary(r) {
    var L = [];
    L.push("GRANT BUDGET — SUMMARY FOR THE FUNDER");
    L.push("");
    L.push(padEnd("Line", 44) + padStart("Amount", 14));
    L.push(new Array(58).join("-"));
    r.lines.forEach(function (line) {
      var note = line.note ? "  (" + line.note + ")" : "";
      L.push(padEnd(line.label + note, 44) + padStart(money0.format(line.amount), 14));
    });
    L.push(new Array(58).join("-"));
    L.push(padEnd("Total direct costs", 44) + padStart(money0.format(r.directTotal), 14));
    L.push(padEnd("Indirect costs (" + pct1(r.indirectRate) + " of " + r.baseName + ")", 44) + padStart(money0.format(r.indirect), 14));
    L.push(padEnd("Total project cost", 44) + padStart(money0.format(r.total), 14));
    L.push(padEnd("Request from the funder", 44) + padStart(money0.format(r.request), 14));
    L.push(padEnd("Cost share documented", 44) + padStart(money0.format(r.documentedMatch), 14));
    L.push(padEnd("Match required (" + pct1(r.inputs.matchPct) + " of " + r.matchBaseName + ")", 44) + padStart(money0.format(r.requiredMatch), 14));
    L.push(padEnd(r.gap > 0 ? "Match still to document" : "Match above the requirement", 44) +
      padStart(money0.format(Math.abs(r.gap)), 14));
    L.push("");
    L.push("Notes");
    if (r.inputs.matchPct > 0) {
      L.push("- Request set by the match: the funder pays " + pct1(r.funderShare) + " of the project (" +
        (r.inputs.matchMode === "request"
          ? "match of " + pct1(r.inputs.matchPct) + " of the request"
          : "match of " + pct1(r.inputs.matchPct) + " of the total project cost") +
        ", so the largest request is " + money0.format(r.request) + ").");
    }
    L.push("- Indirect base: " + r.baseName + " = " + money0.format(r.baseAmount) + ".");
    if (r.inputs.base === "mtdc") {
      L.push("  Excluded from MTDC: " + money0.format(r.inputs.equipment) + " equipment, " +
        money0.format(r.inputs.participant) + " participant support, " +
        money0.format(r.inputs.rental) + " rental and facilities, and " +
        money0.format(r.subawardOver) + " of subawards above the $50,000 per-subaward ceiling (2 CFR 200.1).");
    }
    L.push("- Indirect rate: " + pct1(r.indirectRate) + " of " + r.baseShort +
      (r.indirect > r.deMinimisDollars + 0.005
        ? " (above the 15% federal de minimis ceiling, which would recover " + money0.format(r.deMinimisDollars) + " on MTDC; a negotiated rate or funder policy is needed)"
        : " (within the federal de minimis of up to 15%, 2 CFR 200.414(f))") + ".");
    L.push("- Match requirement: " + pct1(r.inputs.matchPct) + " of " + r.matchBaseName + ", set by the reader from the funder's notice.");
    L.push("- Planning estimate calculated at nonprofitcalculators.com/grant-budget-calculator — not an audited statement or a submitted budget.");
    return L.join("\n");
  }

  /* --- Chart: indirect cost across rates ---------------------------------- */

  var SVGNS = "http://www.w3.org/2000/svg";
  var lastResult = null;

  function moneyShort(n) {
    var a = Math.abs(n);
    var sign = n < 0 ? "\u2212" : "";
    if (a >= 1e9) { var b = a / 1e9; return sign + "$" + (Math.abs(b - Math.round(b)) < 1e-9 ? Math.round(b) : b.toFixed(1)) + "B"; }
    if (a >= 1e6) { var m = a / 1e6; return sign + "$" + (Math.abs(m - Math.round(m)) < 1e-9 ? Math.round(m) : m.toFixed(Math.abs(m * 10 - Math.round(m * 10)) < 1e-9 ? 1 : 2)) + "M"; }
    if (a >= 1e3) { var k = a / 1e3; return sign + "$" + (Math.abs(k - Math.round(k)) < 1e-9 ? Math.round(k) : k.toFixed(Math.abs(k * 10 - Math.round(k * 10)) < 1e-9 ? 1 : 2)) + "K"; }
    return sign + "$" + Math.round(a);
  }

  function niceTop(v) {
    if (v <= 0) return 4;
    var raw = v / 4;
    var p = Math.pow(10, Math.floor(Math.log10(raw)));
    var steps = [1, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * p >= raw - 1e-9) return steps[i] * p * 4;
    return 40 * p;
  }

  function el(name, attrs, text) {
    var n = document.createElementNS(SVGNS, name);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function renderChart(result) {
    var svg = $("grantChart");
    var plot = $("grantPlot");
    if (!svg || !plot) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tip = $("grantTip");
    if (tip) tip.hidden = true;

    var curve = result.curve;
    var maxRate = Math.max(30, Math.min(100, Math.ceil(result.indirectRate / 5) * 5));
    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 240 : 272;
    var m = { t: 26, r: narrow ? 18 : 26, b: 34, l: narrow ? 50 : 62 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;

    var maxVal = 0;
    curve.forEach(function (p) { if (p.indirect > maxVal) maxVal = p.indirect; });
    var top = niceTop(maxVal || 1);

    var x = function (rate) { return m.l + iw * rate / maxRate; };
    var y = function (v) { return m.t + ih - ih * v / top; };

    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);

    var g = el("g", { "class": "c-grid" });
    for (var t = 0; t <= 4; t++) {
      var v = top * t / 4;
      var yy = Math.round(y(v)) + 0.5;
      g.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: yy, y2: yy, "class": t === 0 ? "c-base" : "c-line" }));
      g.appendChild(el("text", { x: m.l - 8, y: yy + 4, "text-anchor": "end", "class": "c-tick" }, t === 0 ? "$0" : moneyShort(v)));
    }
    for (var s = 0; s <= maxRate; s += 5) {
      g.appendChild(el("text", { x: x(s), y: H - 10, "text-anchor": "middle", "class": "c-tick" }, s + "%"));
    }
    svg.appendChild(g);

    /* The de minimis reference, drawn where it falls on the curve. */
    if (Calc.DE_MINIMIS <= maxRate) {
      var dx = x(Calc.DE_MINIMIS);
      svg.appendChild(el("line", { x1: dx, x2: dx, y1: m.t, y2: m.t + ih, "class": "c-cross" }));
      svg.appendChild(el("text", { x: dx + 5, y: m.t + 11, "class": "c-tick" }, pct1(Calc.DE_MINIMIS) + " de minimis"));
    }

    var d = "";
    curve.forEach(function (p, i) {
      d += (i ? "L" : "M") + x(p.rate).toFixed(1) + "," + y(p.indirect).toFixed(1);
    });
    svg.appendChild(el("path", { d: d, "class": "c-up" }));
    curve.forEach(function (p) {
      svg.appendChild(el("circle", { cx: x(p.rate), cy: y(p.indirect), r: 2.6, "class": "c-dot-up" }));
    });

    var cur = null;
    curve.forEach(function (p) { if (p.current) cur = p; });
    if (cur) {
      var cx = x(cur.rate), cy = y(cur.indirect);
      svg.appendChild(el("line", { x1: cx, x2: cx, y1: m.t, y2: m.t + ih, "class": "c-payback-line" }));
      svg.appendChild(el("circle", { cx: cx, cy: cy, r: 5, "class": "c-payback-dot" }));
      var labelRight = cur.rate <= maxRate * 0.72;
      var lx = labelRight ? cx + 9 : cx - 9;
      var anchor = labelRight ? "start" : "end";
      svg.appendChild(el("text", { x: lx, y: Math.min(m.t + ih - 6, cy + 20), "text-anchor": anchor, "class": "c-payback-label" },
        cur.rateLabel + " · " + moneyShort(cur.indirect)));
    }

    curve.forEach(function (p) {
      (function (pt) {
        var step = iw / maxRate;
        var hitW = Math.max(12, step * 4);
        var hit = el("rect", {
          x: x(pt.rate) - hitW / 2, y: m.t, width: hitW, height: ih, "class": "c-hit", tabindex: "0"
        });
        hit.setAttribute("aria-label", pt.rateLabel + " indirect rate: " + money0.format(pt.indirect) +
          " of indirect, " + money0.format(pt.total) + " total project cost, " +
          money0.format(pt.required) + " match required");
        var show = function () { showTip(pt, x(pt.rate), y(pt.indirect), W); };
        hit.addEventListener("mouseenter", show);
        hit.addEventListener("focus", show);
        hit.addEventListener("click", show);
        hit.addEventListener("mouseleave", hideTip);
        hit.addEventListener("blur", hideTip);
        svg.appendChild(hit);
      })(p);
    });
  }

  function showTip(point, px, py, W) {
    var tip = $("grantTip");
    if (!tip) return;
    tip.innerHTML = "<b>" + point.rateLabel + " indirect rate</b>" +
      "<span><i class='k-up'></i>Indirect cost<em>" + money0.format(point.indirect) + "</em></span>" +
      "<span><i class='k-now'></i>Total project cost<em>" + money0.format(point.total) + "</em></span>" +
      "<span><i class='k-now'></i>Match required<em>" + money0.format(point.required) + "</em></span>" +
      "<span class='d'>" + (point.gap > 0 ? "Match short" : "Match met") + "<em>" + money0.format(Math.abs(point.gap)) + "</em></span>";
    tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = px + 14;
    if (left + tw > W) left = px - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, py - 10) + "px";
  }

  function hideTip() {
    var tip = $("grantTip");
    if (tip) tip.hidden = true;
  }

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var val = $("liveVal"), d = $("liveDelta");
    if (!val) return;
    if (!result.ok) {
      val.textContent = "\u2014";
      if (d) { d.textContent = "enter your direct costs"; d.className = "livebar__d"; }
      return;
    }
    val.textContent = money0.format(result.total);
    if (d) {
      d.textContent = result.gap > 0 ? money0.format(result.gap) + " match short" : "match met · " + money0.format(result.request) + " requested";
      d.className = "livebar__d " + (result.gap > 0 ? "is-down" : "is-up");
    }
  }

  function watchLiveBar() {
    var bar = $("liveBar"), results = $("results"), form = $("calcForm");
    if (!bar || !results || !form || !("IntersectionObserver" in window)) return;
    var formIn = false, resultsIn = false;
    var sync = function () {
      var small = window.matchMedia("(max-width: 960px)").matches;
      bar.hidden = !(small && formIn && !resultsIn);
    };
    new IntersectionObserver(function (es) { es.forEach(function (e) { formIn = e.isIntersecting; }); sync(); }, { rootMargin: "0px 0px -50% 0px" }).observe(form);
    new IntersectionObserver(function (es) { es.forEach(function (e) { resultsIn = e.isIntersecting; }); sync(); }, { rootMargin: "0px 0px -20% 0px" }).observe(results);
    window.addEventListener("resize", sync);
  }

  function renderBenchmarkNote(result) {
    var note = $("benchmarkNote");
    if (!note) return;
    note.hidden = false;
    note.innerHTML = "<strong>Two published figures, named.</strong> The indirect rate starts at " + pct1(Calc.DE_MINIMIS) +
      " because 2 CFR 200.414(f) lets a recipient elect a de minimis rate of up to 15% of modified total direct costs. " +
      "The subaward line enters the base only up to $50,000 because that is the ceiling in the MTDC definition at 2 CFR 200.1. " +
      "On this budget the base is " + money0.format(result.baseAmount) + ", of which " +
      money0.format(result.inputs.equipment) + " equipment, " + money0.format(result.inputs.participant) +
      " participant support, " + money0.format(result.inputs.rental) + " rental and facilities and " +
      money0.format(result.subawardOver) + " of subawards sit outside MTDC. The fringe rate and the match requirement are your inputs, not benchmarks.";
  }

  function renderTable(result) {
    var body = $("budgetBody");
    if (!body) return;
    var rows = result.lines.map(function (line) {
      return "<tr><td>" + line.label + "</td><td class='r'>" + money0.format(line.amount) + "</td>" +
        "<td class='src'>" + (line.inBase ? "in base" : "outside base") + (line.note ? " · " + line.note : "") + "</td></tr>";
    });
    rows.push("<tr><td><strong>Total direct costs</strong></td><td class='r'><strong>" + money0.format(result.directTotal) + "</strong></td><td class='src'>" + money0.format(result.mtdc) + " MTDC</td></tr>");
    rows.push("<tr><td><strong>Indirect costs</strong></td><td class='r'><strong>" + money0.format(result.indirect) + "</strong></td><td class='src'>" + pct1(result.indirectRate) + " of " + result.baseShort + "</td></tr>");
    rows.push("<tr><td><strong>Total project cost</strong></td><td class='r'><strong>" + money0.format(result.total) + "</strong></td><td class='src'>" + pct1(result.indirectShare) + " indirect</td></tr>");
    rows.push("<tr><td>Request from the funder</td><td class='r'>" + money0.format(result.request) + "</td><td class='src'>" + pct1(result.funderShare) + " of the project</td></tr>");
    rows.push("<tr><td>Cost share documented</td><td class='r'>" + money0.format(result.documentedMatch) + "</td><td class='src'>match you can evidence</td></tr>");
    rows.push("<tr><td>Match required</td><td class='r'>" + money0.format(result.requiredMatch) + "</td><td class='src'>" + pct1(result.inputs.matchPct) + " of " + result.matchBaseName + "</td></tr>");
    rows.push("<tr><td><strong>" + (result.gap > 0 ? "Match still to document" : "Match above the requirement") + "</strong></td><td class='r'><strong>" + money0.format(Math.abs(result.gap)) + "</strong></td><td class='src'>" + (result.gap > 0 ? "short" : "covered") + "</td></tr>");
    body.innerHTML = rows.join("");
  }

  function render(result) {
    renderLiveBar(result);
    if (!result.ok) {
      setErrors(result.errors);
      renderEmpty();
      return;
    }
    setErrors({});

    var legendSub = $("grantLegendSub");
    if (legendSub) legendSub.textContent = "on " + result.baseShort + " \u00b7 " + pct1(result.indirectRate);

    var rateOut = $("indirectRateVal");
    if (rateOut) rateOut.textContent = pct1(result.indirectRate);

    setText("out-total", money0.format(result.total));
    var delta = $("out-delta");
    if (delta) {
      delta.className = "delta " + (result.gap > 0 ? "" : "delta--good");
      delta.innerHTML = "<b>" + pct1(result.funderShare) + "</b>of the project paid by the funder";
    }
    setText("out-direct", money0.format(result.directTotal));
    setText("out-directLabel", money0.format(result.mtdc) + " MTDC");
    setText("out-indirect", money0.format(result.indirect));
    setText("out-indirectLabel", pct1(result.indirectRate) + " of " + result.baseShort);
    setText("out-request", money0.format(result.request));
    setText("out-requestLabel", pct1(result.funderShare) + " of the project");
    setText("out-required", money0.format(result.requiredMatch));
    setText("out-requiredLabel", pct1(result.inputs.matchPct) + " of " + result.matchBaseName);
    setText("out-documented", money0.format(result.documentedMatch));
    setText("out-documentedLabel", result.documentedCapped ? "capped at the project cost" : "cash and in-kind");
    setText("out-gap", money0.format(Math.abs(result.gap)));
    setText("out-gapLabel", result.gap > 0 ? "still to document" : "above the requirement");

    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = result.tier.label; tierEl.className = "verdict__tier " + result.tier.tone; }
    setText("verdictHeadline", result.tier.headline);
    setText("verdictBody", result.tier.body);
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = result.tier.actions.map(function (a) { return "<li>" + a + "</li>"; }).join("");

    renderBenchmarkNote(result);

    var curveBlock = $("curveBlock");
    if (curveBlock) {
      curveBlock.hidden = false;
      var curveBody = $("curveBody");
      if (curveBody) {
        curveBody.innerHTML = result.rateSteps.map(function (p) {
          var tag = p.current ? " <span class='pb-tag'>your rate</span>" : "";
          return "<tr><td>" + p.rateLabel + tag + "</td>" +
            "<td class='r'>" + money0.format(p.indirect) + "</td>" +
            "<td class='r'>" + money0.format(p.total) + "</td>" +
            "<td class='r'>" + money0.format(p.required) + "</td>" +
            "<td class='r'>" + (p.gap > 0 ? money0.format(p.gap) + " short" : money0.format(Math.abs(p.gap)) + " covered") + "</td></tr>";
        }).join("");
      }
      renderChart(result);
    }

    var rateBlock = $("rateBlock");
    if (rateBlock) {
      rateBlock.hidden = false;
      var rateSum = $("rateSum");
      if (rateSum) {
        /* The ceiling is 15% of MTDC whichever base the reader charges on,
           so the comparison is in dollars against MTDC, not rate against
           rate on the chosen base. */
        var vsDeMinimis;
        if (result.indirect > result.deMinimisDollars + 0.005) {
          vsDeMinimis = money0.format(result.above) + " above what the ceiling would recover, and that difference needs a negotiated rate or the funder's written policy.";
        } else if (Math.abs(result.indirect - result.deMinimisDollars) <= 0.005) {
          vsDeMinimis = "the same figure, with no rate agreement to document.";
        } else {
          vsDeMinimis = money0.format(result.foregone) + " more than you are charging — recoverable without a rate agreement or a justification.";
        }
        rateSum.innerHTML = "<b>" + money0.format(result.indirect) + "</b> of indirect cost at " +
          pct1(result.indirectRate) + " of " + result.baseShort + ". The federal de minimis ceiling is 15% of MTDC, " +
          "which on this budget is " + money0.format(result.deMinimisDollars) + ": " + vsDeMinimis;
      }
    }

    var tableBlock = $("tableBlock");
    if (tableBlock) tableBlock.hidden = false;
    renderTable(result);

    var summary = $("summaryBlock");
    if (summary) {
      summary.hidden = false;
      var pre = $("summaryText");
      if (pre) pre.textContent = buildSummary(result);
    }

    lastResult = result;
  }

  function update() {
    render(Calc.compute(getValues()));
  }

  function applyPreset(name) {
    var preset = PRESETS[name];
    if (!preset) return;
    FIELDS.forEach(function (key) {
      var el2 = $("f-" + key);
      if (el2) el2.value = preset[key];
    });
    update();
  }

  function clearAll() {
    FIELDS.forEach(function (key) {
      var el2 = $("f-" + key);
      if (!el2) return;
      if (el2.tagName === "SELECT") {
        el2.value = PRESETS.base[key];
      } else {
        el2.value = "";
      }
    });
    update();
  }

  function copyText(text, flagId) {
    var done = function () {
      var flag = $(flagId || "copyFlag");
      if (flag) {
        flag.classList.add("is-on");
        setTimeout(function () { flag.classList.remove("is-on"); }, 1800);
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done); });
    } else {
      fallback(text, done);
    }
  }

  function fallback(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { /* ignore */ }
    document.body.removeChild(ta);
  }

  function copySummary() {
    var pre = $("summaryText");
    if (pre) copyText(pre.textContent, "copyFlag");
  }

  function copyTable() {
    var table = $("budgetTable");
    if (!table) return;
    var rows = [];
    var trs = table.querySelectorAll("tr");
    for (var i = 0; i < trs.length; i++) {
      var cells = trs[i].querySelectorAll("th, td");
      var out = [];
      for (var j = 0; j < cells.length; j++) {
        out.push(cells[j].textContent.replace(/\s+/g, " ").trim());
      }
      rows.push(out.join("\t"));
    }
    copyText(rows.join("\n"), "copyTableFlag");
  }

  function init() {
    FIELDS.forEach(function (key) {
      var el2 = $("f-" + key);
      if (el2) {
        el2.addEventListener("input", update);
        el2.addEventListener("change", update);
        el2.addEventListener("blur", update);
      }
    });

    var presetButtons = document.querySelectorAll("[data-preset]");
    for (var i = 0; i < presetButtons.length; i++) {
      presetButtons[i].addEventListener("click", function () {
        applyPreset(this.getAttribute("data-preset"));
      });
    }

    var clearBtn = $("clearAll");
    if (clearBtn) clearBtn.addEventListener("click", clearAll);

    var copyBtn = $("copySummary");
    if (copyBtn) copyBtn.addEventListener("click", function () { copySummary(); });

    var copyTableBtn = $("copyTable");
    if (copyTableBtn) copyTableBtn.addEventListener("click", function () { copyTable(); });

    update();
    watchLiveBar();

    var resizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () { if (lastResult) renderChart(lastResult); }, 120);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
