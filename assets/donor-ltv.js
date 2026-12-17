/* ==========================================================================
   Donor lifetime value & campaign payback calculator — page wiring
   Reads the form, calls DonorLtvCalc.compute(), writes the results.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.DonorLtvCalc;
  if (!Calc) return;

  var FIELDS = ["campaignCost", "donorsAcquired", "avgGift", "gifts", "newRetention", "repeatRetention", "ongoingCost"];

  var PRESETS = {
    sector: { campaignCost: 12000, donorsAcquired: 150, avgGift: 141, gifts: 1.3, newRetention: 18.9, repeatRetention: 59.3, ongoingCost: 0 },
    online: { campaignCost: 12000, donorsAcquired: 150, avgGift: 141, gifts: 1.3, newRetention: 24, repeatRetention: 66, ongoingCost: 0 }
  };

  var int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function $(id) { return document.getElementById(id); }
  function pct1(n) { return n.toFixed(1) + "%"; }
  function signed(n) { return (n >= 0 ? "+" : "\u2212") + Math.abs(n).toFixed(0) + "%"; }
  /* Two decimals, with a negative ratio only when it is actually negative:
     -15 over 10,000 rounds to -0.00, which reads as a typo. */
  function ratio2(n) {
    if (!isFinite(n)) return "\u2014";
    var v = Math.abs(n) < 0.005 ? 0 : n;
    return (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(2);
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

  function setText(id, value) {
    var el = $(id);
    if (el) el.textContent = value;
  }

  function renderEmpty() {
    setText("out-ltv", "\u2014");
    var delta = $("out-delta");
    if (delta) { delta.className = "delta"; delta.innerHTML = "<b>\u2014</b>against cost to acquire"; }
    setText("out-cac", "\u2014");
    setText("out-payback", "\u2014");
    setText("out-roi", "\u2014");
    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = "Waiting on your numbers"; tierEl.className = "verdict__tier is-mid"; }
    setText("verdictHeadline", "Fill in what the campaign cost and how many donors it acquired.");
    setText("verdictBody", "The calculator needs the campaign spend, the donors it acquired, the average gift and the two retention rates. The defaults are the FEP's 2025 figures for new and repeat donors.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    var scenario = $("scenarioBlock");
    if (scenario) scenario.hidden = true;
    var summary = $("summaryBlock");
    if (summary) summary.hidden = true;
    var note = $("benchmarkNote");
    if (note) note.hidden = true;
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("Donor lifetime value (net of ongoing cost): " + money0.format(r.netLtv) + " per donor");
    lines.push("Cost to acquire a donor (CAC): " + money0.format(r.cac) + "  (" + money0.format(r.inputs.campaignCost) + " / " + int.format(r.inputs.donorsAcquired) + " donors)");
    lines.push("LTV : CAC = " + ratio2(r.ltvCac) + "x   Campaign ROI: " + signed(r.roi) + " (" + (r.campaignNet >= 0 ? "+" : "\u2212") + money0.format(Math.abs(r.campaignNet)) + " over cost)");
    lines.push("CAC payback: " + Calc.monthsLabel(r.paybackMonths));
    lines.push("Expected giving life: " + r.lifetimeYears.toFixed(2) + " years at " + pct1(r.inputs.newRetention) + " new-donor and " + pct1(r.inputs.repeatRetention) + " repeat-donor retention");
    lines.push("");
    lines.push("Benchmarks: FEP Q4 2025, M+R Benchmarks 2026. Calculated at nonprofitcalculators.com/donor-ltv-calculator");
    return lines.join("\n");
  }

  /* --- Chart: cumulative net giving per donor against CAC ---------------- */

  var SVGNS = "http://www.w3.org/2000/svg";
  var lastResult = null;

  function moneyShort(n) {
    var a = Math.abs(n);
    if (a >= 1e6) return "$" + (n / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
    if (a >= 1e3) return "$" + (n / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "K";
    return "$" + Math.round(n);
  }

  function el(name, attrs, text) {
    var n = document.createElementNS(SVGNS, name);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function niceMax(v) {
    if (v <= 0) return 4;
    var raw = v / 4, p = Math.pow(10, Math.floor(Math.log10(raw)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * p >= raw) return steps[i] * p * 4;
    return 40 * p;
  }

  function cumulativeAtMonth(result, month) {
    if (month <= 0) return 0;
    var y = Math.ceil(month / 12);
    var rows = result.yearRows;
    var prev = y >= 2 ? rows[Math.min(y - 2, rows.length - 1)].cumulative : 0;
    var row = rows[Math.min(y - 1, rows.length - 1)];
    var within = month - (y - 1) * 12;
    if (y > rows.length) return rows[rows.length - 1].cumulative;
    return prev + row.net * within / 12;
  }

  function chartHorizon(result) {
    if (result.paybackMonths === null) return 120;
    if (result.paybackMonths > 36) return Math.min(120, Math.ceil(result.paybackMonths / 12) * 12);
    return 36;
  }

  function renderChart(result) {
    var svg = $("ltvChart");
    var plot = $("ltvPlot");
    if (!svg || !plot) return;
    lastResult = result;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tip = $("ltvTip");
    if (tip) tip.hidden = true;

    var horizon = chartHorizon(result);
    var years = horizon / 12;
    var cac = result.cac;

    setText("chartCacLabel", money0.format(cac) + " to acquire");

    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 230 : 264;
    var m = { t: 18, r: narrow ? 52 : 72, b: 30, l: narrow ? 44 : 54 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var peak = cumulativeAtMonth(result, horizon);
    var top = niceMax(Math.max(peak, cac) * 1.08);
    var x = function (mo) { return m.l + iw * mo / horizon; };
    var y = function (v) { return m.t + ih - ih * Math.max(0, Math.min(top, v)) / top; };

    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);

    var g = el("g", { "class": "c-grid" });
    for (var t = 0; t <= 4; t++) {
      var v = top * t / 4, yy = Math.round(y(v)) + 0.5;
      g.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: yy, y2: yy, "class": t === 0 ? "c-base" : "c-line" }));
      g.appendChild(el("text", { x: m.l - 8, y: yy + 4, "text-anchor": "end", "class": "c-tick" }, t === 0 ? "$0" : moneyShort(v)));
    }
    for (var yr = 0; yr <= years; yr++) {
      g.appendChild(el("text", { x: x(yr * 12), y: H - 8, "text-anchor": "middle", "class": "c-tick" }, yr === 0 ? "Now" : "Year " + yr));
    }
    svg.appendChild(g);

    /* CAC line across the chart */
    svg.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: y(cac), y2: y(cac), "class": "c-cac" }));
    svg.appendChild(el("text", { x: m.l + iw - 4, y: y(cac) - 7, "text-anchor": "end", "class": "c-cac-label" }, "CAC " + money0.format(cac)));

    /* area above CAC once paid back (a visual cue, not new data) */
    if (result.paybackMonths !== null && result.paybackMonths <= horizon) {
      var pm = result.paybackMonths;
      var d = "M" + x(pm).toFixed(1) + "," + y(cac).toFixed(1);
      var stepCount = Math.max(1, Math.round((horizon - pm) / 3));
      for (var s = 0; s <= stepCount; s++) {
        var mm = pm + (horizon - pm) * s / stepCount;
        d += "L" + x(mm).toFixed(1) + "," + y(cumulativeAtMonth(result, mm)).toFixed(1);
      }
      d += "L" + x(horizon).toFixed(1) + "," + y(cac).toFixed(1) + "Z";
      svg.appendChild(el("path", { d: d, "class": "c-band" }));

      svg.appendChild(el("line", {
        x1: x(pm), x2: x(pm), y1: y(cac), y2: m.t + ih, "class": "c-payback-line"
      }));
      svg.appendChild(el("circle", { cx: x(pm), cy: y(cac), r: 4.5, "class": "c-payback-dot" }));
      var labelAnchor = x(pm) > m.l + iw * 0.65 ? "end" : "start";
      var labelDx = labelAnchor === "end" ? -8 : 8;
      svg.appendChild(el("text", {
        x: x(pm) + labelDx, y: Math.max(m.t + 11, y(cac) - 8), "text-anchor": labelAnchor, "class": "c-payback-label"
      }, "Payback " + Calc.monthsLabel(pm)));
    }

    /* cumulative net giving per donor */
    var pd = "";
    var pts = Math.max(36, horizon);
    for (var i = 0; i <= pts; i++) {
      var mo = horizon * i / pts;
      pd += (i ? "L" : "M") + x(mo).toFixed(1) + "," + y(cumulativeAtMonth(result, mo)).toFixed(1);
    }
    svg.appendChild(el("path", { d: pd, "class": "c-up" }));

    var endVal = cumulativeAtMonth(result, horizon);
    svg.appendChild(el("circle", { cx: x(horizon), cy: y(endVal), r: 3.5, "class": "c-dot-up" }));
    svg.appendChild(el("text", { x: m.l + 8, y: Math.min(m.t + ih - 8, y(endVal) + 22), "class": "c-end c-end--up c-end--inside" }, money0.format(endVal)));

    /* hover / focus targets: one column per year */
    for (var k = 1; k <= years; k++) {
      (function (year) {
        var rect = el("rect", {
          x: x((year - 1) * 12), y: m.t, width: iw / years, height: ih, "class": "c-hit", tabindex: "0"
        });
        var cum = cumulativeAtMonth(result, year * 12);
        rect.setAttribute("aria-label", "Year " + year + ": cumulative net giving " + money0.format(cum) + " per donor against a cost of " + money0.format(cac));
        var show = function () { showTip(result, year, x(year * 12 - 6), y(cum), W); };
        rect.addEventListener("mouseenter", show);
        rect.addEventListener("focus", show);
        rect.addEventListener("click", show);
        rect.addEventListener("mouseleave", hideTip);
        rect.addEventListener("blur", hideTip);
        svg.appendChild(rect);
      })(k);
    }
  }

  function showTip(result, year, px, py, W) {
    var tip = $("ltvTip");
    if (!tip) return;
    var row = result.yearRows[Math.min(year - 1, result.yearRows.length - 1)];
    var cum = row.cumulative;
    var status = cum >= result.cac
      ? "<span class='d'>Above CAC<em>" + money0.format(cum - result.cac) + "</em></span>"
      : "<span class='d'>Still to recover<em>" + money0.format(result.cac - cum) + "</em></span>";
    tip.innerHTML = "<b>Year " + year + ", cumulative</b>" +
      "<span><i class='k-up'></i>Net giving per donor<em>" + money0.format(cum) + "</em></span>" +
      "<span><i class='k-now'></i>This year's giving<em>" + money0.format(row.net) + "</em></span>" +
      status;
    tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = px + 14;
    if (left + tw > W) left = px - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, py - 10) + "px";
  }

  function hideTip() {
    var tip = $("ltvTip");
    if (tip) tip.hidden = true;
  }

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var val = $("liveVal"), d = $("liveDelta");
    if (!val) return;
    if (!result.ok) {
      val.textContent = "\u2014";
      if (d) { d.textContent = "enter campaign numbers"; d.className = "livebar__d"; }
      return;
    }
    val.textContent = money0.format(result.netLtv);
    if (d) {
      d.textContent = ratio2(result.ltvCac) + "\u00d7 CAC";
      d.className = "livebar__d " + (result.ltvCac >= 1 ? "is-up" : "is-down");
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

  function renderBenchmarkNote(r) {
    var note = $("benchmarkNote");
    if (!note) return;
    note.hidden = false;
    var newGap = r.inputs.newRetention - Calc.BENCH.fepNew;
    var repGap = r.inputs.repeatRetention - Calc.BENCH.fepRepeat;
    function word(gap) {
      if (Math.abs(gap) < 0.05) return "level with";
      return Math.abs(gap).toFixed(1) + " points " + (gap > 0 ? "above" : "below");
    }
    note.innerHTML = "<strong>Your two retention assumptions.</strong> First-year retention of " + pct1(r.inputs.newRetention) +
      " is " + word(newGap) + " the FEP's 18.9% for new donors; repeat-donor retention of " + pct1(r.inputs.repeatRetention) +
      " is " + word(repGap) + " the FEP's 59.3%. Both FEP figures are for all donors in its 2025 panel, not for a single campaign's new donors — " +
      "change them to what your own file does as soon as you know it.";
  }

  function render(result) {
    renderLiveBar(result);
    if (!result.ok) {
      setErrors(result.errors);
      renderEmpty();
      return;
    }
    setErrors({});

    setText("out-ltv", money0.format(result.netLtv));

    var delta = $("out-delta");
    if (delta) {
      delta.className = "delta " + (result.ltvCac >= 1 ? "delta--good" : "delta--bad");
      delta.innerHTML = "<b>" + ratio2(result.ltvCac) + "\u00d7</b>return on cost to acquire";
    }

    setText("out-cac", money0.format(result.cac));
    setText("out-payback", result.paybackMonths === null ? "Never" : Calc.monthsLabel(result.paybackMonths));
    setText("out-roi", signed(result.roi));

    setText("out-cac-label", "per donor · " + money0.format(result.inputs.campaignCost) + " ÷ " + int.format(result.inputs.donorsAcquired));
    setText("out-payback-label", result.paybackMonths === null ? "cost never recovered at this rate" : "to recover the cost to acquire");
    setText("out-roi-label", "on " + money0.format(result.inputs.campaignCost) + " spent");

    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = result.tier.label; tierEl.className = "verdict__tier " + result.tier.tone; }
    setText("verdictHeadline", result.tier.headline);
    setText("verdictBody", result.tier.body);
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = result.tier.actions.map(function (a) { return "<li>" + a + "</li>"; }).join("");

    renderBenchmarkNote(result);

    var scenario = $("scenarioBlock");
    if (scenario) {
      scenario.hidden = false;
      var body = $("ltvBody");
      if (body) {
        var rows = [];
        var paybackYear = result.paybackMonths === null ? null : Math.ceil(result.paybackMonths / 12);
        var shown = Math.min(5, result.yearRows.length);
        for (var i = 0; i < shown; i++) {
          var row = result.yearRows[i];
          rows.push(
            "<tr><td>Year " + row.year + (row.year === paybackYear ? " <span class='pb-tag'>pays back</span>" : "") + "</td>" +
            "<td class='r'>" + row.survival.toFixed(row.survival < 10 && row.survival > 0 ? 1 : 1) + "%</td>" +
            "<td class='r'>" + money2.format(row.giving) + "</td>" +
            "<td class='r'>" + money2.format(row.cumulative) + "</td></tr>"
          );
        }
        rows.push(
          "<tr><td><b>Lifetime</b></td><td class='r'>—</td><td class='r'><b>" + money2.format(result.grossLtv) +
          "</b></td><td class='r'><b>" + money2.format(result.netLtv) + "</b></td></tr>"
        );
        body.innerHTML = rows.join("");
      }

      var sum = $("scenarioSum");
      if (sum) {
        var paybackText = result.paybackMonths === null
          ? "The cost is never recovered at these rates."
          : "The cost is recovered in <b>" + Calc.monthsLabel(result.paybackMonths) + "</b>.";
        sum.innerHTML = "This campaign spends " + money0.format(result.inputs.campaignCost) + " to acquire " +
          int.format(result.inputs.donorsAcquired) + " donors at " + money0.format(result.cac) + " each. Over their giving life they return " +
          "<b>" + money0.format(result.totalNet) + "</b>" +
          (result.inputs.ongoingCost > 0 ? " net of " + money0.format(result.inputs.ongoingCost) + " a year in ongoing cost" : "") + " — " +
          (result.campaignNet >= 0 ? money0.format(result.campaignNet) + " clear of the cost, a " + result.roi.toFixed(0) + "% return" :
            money0.format(Math.abs(result.campaignNet)) + " short of the cost") + ". " + paybackText;
      }
      renderChart(result);
    }

    var summary = $("summaryBlock");
    if (summary) {
      summary.hidden = false;
      var pre = $("summaryText");
      if (pre) pre.textContent = buildSummary(result);
    }
  }

  function update() {
    render(Calc.compute(getValues()));
  }

  function applyPreset(name) {
    var preset = PRESETS[name];
    if (!preset) return;
    FIELDS.forEach(function (key) {
      var el = $("f-" + key);
      if (!el) return;
      el.value = (preset[key] === undefined) ? "" : preset[key];
    });
    update();
  }

  function clearAll() {
    FIELDS.forEach(function (key) {
      var el = $("f-" + key);
      if (el) el.value = "";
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
      var el = $("f-" + key);
      if (el) {
        el.addEventListener("input", update);
        el.addEventListener("change", update);
        el.addEventListener("blur", update);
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
