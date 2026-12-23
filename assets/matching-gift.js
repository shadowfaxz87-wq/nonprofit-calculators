/* ==========================================================================
   Matching gift potential calculator — page wiring
   Reads the form, calls MatchingGiftCalc.compute(), writes the results.
   Stores nothing: no localStorage key, no query string, no handoff record.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.MatchingGiftCalc;
  if (!Calc) return;

  var FIELDS = ["donors", "avgGift", "eligibleShare", "matchRatio", "matchCap", "capturedShare", "yearEndShare"];

  var PRESETS = {
    base: { donors: 1500, avgGift: 180, eligibleShare: 10, matchRatio: 1, matchCap: 1000, capturedShare: 0, yearEndShare: 37 },
    double: { donors: 1500, avgGift: 180, eligibleShare: 20, matchRatio: 1, matchCap: 1000, capturedShare: 0, yearEndShare: 37 },
    half: { donors: 1500, avgGift: 180, eligibleShare: 10, matchRatio: 1, matchCap: 1000, capturedShare: 50, yearEndShare: 37 }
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
    setText("out-unclaimed", "\u2014");
    var delta = $("out-delta");
    if (delta) { delta.className = "delta"; delta.innerHTML = "<b>\u2014</b>on top of individual giving"; }
    setText("out-potential", "\u2014");
    setText("out-annual", "\u2014");
    setText("out-yearEnd", "\u2014");
    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = "Waiting on your numbers"; tierEl.className = "verdict__tier is-mid"; }
    setText("verdictHeadline", "Fill in the donor count, the average gift and the match terms to begin.");
    setText("verdictBody", "The calculator needs your annual individual donors and average gift, the share you assume are match-eligible, and the match ratio and average annual cap.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    ["benchmarkNote", "curveBlock", "captureBlock", "summaryBlock"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("Matching gift potential — annual individual giving");
    lines.push("Donors: " + intFmt.format(r.inputs.donors) + " at " + money2.format(r.inputs.avgGift) + " average = " + money0.format(r.annualGiving) + " a year");
    lines.push("Assumed match-eligible: " + pct1(r.inputs.eligibleShare) + " = " + intFmt.format(r.eligibleDonors) + " donors (working assumption, not a benchmark)");
    lines.push("Match terms: " + Calc.ratioLabel(r.inputs.matchRatio) + ", average annual cap " + money0.format(r.inputs.matchCap) +
      " → " + money2.format(r.matchPerDonor) + " per eligible donor");
    lines.push("Potential match if fully claimed: " + money0.format(r.potentialMatch) + " a year (" + pct1(r.upliftPct) + " of individual giving)");
    lines.push("Already claimed: " + pct1(r.inputs.capturedShare) + " (" + money0.format(r.capturedMatch) + ") · unclaimed: " + money0.format(r.unclaimed) + " a year");
    lines.push("December share " + pct1(r.inputs.yearEndShare) + " of the unclaimed: " + money0.format(r.yearEndUnclaimed) +
      " · 31 December alone (4%): " + money0.format(r.lastDayUnclaimed));
    lines.push("If every eligible match were captured, individual giving would be " + money0.format(r.totalIfClaimed) + " a year");
    lines.push("");
    lines.push("No primary source publishes an eligibility rate: the eligible share is the reader's assumption. December share from M+R Benchmarks 2026 (37% of 2025 online revenue in December, 4% on 31 December). Calculated at nonprofitcalculators.com/matching-gift-calculator");
    return lines.join("\n");
  }

  /* --- Chart: unclaimed match across eligible shares ---------------------- */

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
    var svg = $("matchChart");
    var plot = $("matchPlot");
    if (!svg || !plot) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tip = $("matchTip");
    if (tip) tip.hidden = true;

    var curve = result.curve;
    var maxShare = Calc.MAX_SHARE;
    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 240 : 272;
    var m = { t: 26, r: narrow ? 18 : 26, b: 34, l: narrow ? 50 : 62 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;

    var maxVal = 0;
    curve.forEach(function (p) { if (p.unclaimed > maxVal) maxVal = p.unclaimed; });
    var top = niceTop(maxVal || 1);

    var x = function (share) { return m.l + iw * share / maxShare; };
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
    for (var s = 0; s <= maxShare; s += 10) {
      g.appendChild(el("text", { x: x(s), y: H - 10, "text-anchor": "middle", "class": "c-tick" }, s + "%"));
    }
    svg.appendChild(g);

    var d = "";
    curve.forEach(function (p, i) {
      d += (i ? "L" : "M") + x(p.share).toFixed(1) + "," + y(p.unclaimed).toFixed(1);
    });
    svg.appendChild(el("path", { d: d, "class": "c-up" }));
    curve.forEach(function (p) {
      svg.appendChild(el("circle", { cx: x(p.share), cy: y(p.unclaimed), r: 2.6, "class": "c-dot-up" }));
    });

    /* Marker: where the slider is. */
    var cur = null;
    curve.forEach(function (p) { if (p.current) cur = p; });
    if (cur) {
      var cx = x(cur.share), cy = y(cur.unclaimed);
      svg.appendChild(el("line", { x1: cx, x2: cx, y1: m.t, y2: m.t + ih, "class": "c-payback-line" }));
      svg.appendChild(el("circle", { cx: cx, cy: cy, r: 5, "class": "c-payback-dot" }));
      var labelRight = cur.share <= maxShare * 0.72;
      var lx = labelRight ? cx + 9 : cx - 9;
      var anchor = labelRight ? "start" : "end";
      svg.appendChild(el("text", { x: lx, y: Math.max(m.t + 12, cy - 8), "text-anchor": anchor, "class": "c-payback-label" },
        cur.shareLabel + " · " + moneyShort(cur.unclaimed)));
    }

    curve.forEach(function (p) {
      (function (pt) {
        var step = iw / maxShare;
        var hitW = Math.max(12, step * 4);
        var hit = el("rect", {
          x: x(pt.share) - hitW / 2, y: m.t, width: hitW, height: ih, "class": "c-hit", tabindex: "0"
        });
        hit.setAttribute("aria-label", pt.shareLabel + " eligible: " + pt.eligibleDonors + " eligible donors, " +
          money0.format(pt.potential) + " potential match, " + money0.format(pt.unclaimed) + " unclaimed");
        var show = function () { showTip(pt, x(pt.share), y(pt.unclaimed), W, result); };
        hit.addEventListener("mouseenter", show);
        hit.addEventListener("focus", show);
        hit.addEventListener("click", show);
        hit.addEventListener("mouseleave", hideTip);
        hit.addEventListener("blur", hideTip);
        svg.appendChild(hit);
      })(p);
    });
  }

  function showTip(point, px, py, W, result) {
    var tip = $("matchTip");
    if (!tip) return;
    tip.innerHTML = "<b>" + point.shareLabel + " of donors eligible</b>" +
      "<span><i class='k-up'></i>Unclaimed match<em>" + money0.format(point.unclaimed) + "</em></span>" +
      "<span><i class='k-now'></i>Potential if claimed<em>" + money0.format(point.potential) + "</em></span>" +
      "<span><i class='k-now'></i>Eligible donors<em>" + intFmt.format(point.eligibleDonors) + "</em></span>" +
      "<span class='d'>On top of individual giving<em>" + pct1(point.upliftPct) + "</em></span>";
    tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = px + 14;
    if (left + tw > W) left = px - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, py - 10) + "px";
  }

  function hideTip() {
    var tip = $("matchTip");
    if (tip) tip.hidden = true;
  }

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var val = $("liveVal"), d = $("liveDelta");
    if (!val) return;
    if (!result.ok) {
      val.textContent = "\u2014";
      if (d) { d.textContent = "enter your donor numbers"; d.className = "livebar__d"; }
      return;
    }
    val.textContent = money0.format(result.unclaimed);
    if (d) {
      d.textContent = pct1(result.unclaimedPct) + " of individual giving";
      d.className = "livebar__d " + (result.unclaimed > 0 ? "is-up" : "is-down");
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
    new IntersectionObserver(function (es) { es.forEach(function (e) { formIn = e.isIntersecting; }); sync(); }, { rootMargin: "0px 0px -35% 0px" }).observe(form);
    new IntersectionObserver(function (es) { es.forEach(function (e) { resultsIn = e.isIntersecting; }); sync(); }, { rootMargin: "0px 0px -20% 0px" }).observe(results);
    window.addEventListener("resize", sync);
  }

  function renderBenchmarkNote(result) {
    var note = $("benchmarkNote");
    if (!note) return;
    note.hidden = false;
    note.innerHTML = "<strong>One published figure, named.</strong> The December share starts at " + pct1(Calc.YEAR_END_DEFAULT) +
      " because M+R Benchmarks 2026 reports that its panel received 37% of 2025 online revenue in December and 4% on 31 December alone — " +
      "an online-revenue figure, not a sector-wide one, and editable above. On that pattern, " + money0.format(result.yearEndUnclaimed) +
      " of the unclaimed match arrives in December and " + money0.format(result.lastDayUnclaimed) + " on the last day. " +
      "No primary source we could open publishes the share of donors whose employer matches a gift, so the eligible slider is your assumption, not a benchmark.";
  }

  function render(result) {
    renderLiveBar(result);
    if (!result.ok) {
      setErrors(result.errors);
      renderEmpty();
      return;
    }
    setErrors({});

    var sliderOut = $("eligibleShareVal");
    if (sliderOut) sliderOut.textContent = pct1(result.inputs.eligibleShare);

    setText("out-unclaimed", money0.format(result.unclaimed));
    var delta = $("out-delta");
    if (delta) {
      delta.className = "delta " + (result.unclaimed > 0 ? "delta--good" : "");
      delta.innerHTML = "<b>" + pct1(result.unclaimedPct) + "</b>on top of individual giving";
    }
    setText("out-potential", money0.format(result.potentialMatch));
    setText("out-potentialLabel", intFmt.format(result.eligibleDonors) + " eligible donors at " + money2.format(result.matchPerDonor) + " each");
    setText("out-annual", money0.format(result.annualGiving));
    setText("out-annualLabel", intFmt.format(result.inputs.donors) + " donors at " + money2.format(result.inputs.avgGift));
    setText("out-yearEnd", money0.format(result.yearEndUnclaimed));
    setText("out-yearEndLabel", "at " + pct1(result.inputs.yearEndShare) + " in December · M+R 2026 online panel");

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
        curveBody.innerHTML = result.shareSteps.map(function (p) {
          var tag = p.current ? " <span class='pb-tag'>your assumption</span>" : "";
          return "<tr><td>" + p.shareLabel + tag + "</td>" +
            "<td class='r'>" + intFmt.format(p.eligibleDonors) + "</td>" +
            "<td class='r'>" + money0.format(p.potential) + "</td>" +
            "<td class='r'>" + money0.format(p.unclaimed) + "</td>" +
            "<td class='r'>" + pct1(p.upliftPct) + "</td></tr>";
        }).join("");
      }
      renderChart(result);
    }

    var captureBlock = $("captureBlock");
    if (captureBlock) {
      captureBlock.hidden = false;
      var captureBody = $("captureBody");
      if (captureBody) {
        captureBody.innerHTML = result.captureSteps.map(function (step) {
          var tag = step.current ? " <span class='pb-tag'>where you are</span>" : "";
          return "<tr><td>" + step.shareLabel + tag + "</td>" +
            "<td class='r'>" + money0.format(step.claimed) + "</td>" +
            "<td class='r'>" + money0.format(step.unclaimed) + "</td>" +
            "<td class='r'>" + money0.format(step.total) + "</td></tr>";
        }).join("");
      }
      var sum = $("captureSum");
      if (sum) {
        sum.innerHTML = "Claiming every eligible match would add <b>" + money0.format(result.potentialMatch) +
          "</b> a year and take individual giving from " + money0.format(result.annualGiving) + " to " +
          money0.format(result.totalIfClaimed) + ". At the " + pct1(result.inputs.capturedShare) +
          " you report claimed today, " + money0.format(result.unclaimed) + " a year is still on the table.";
      }
    }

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
      if (el2) el2.value = "";
    });
    update();
  }

  function copySummary() {
    var pre = $("summaryText");
    if (!pre) return;
    var text = pre.textContent;
    var done = function () {
      var flag = $("copyFlag");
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
