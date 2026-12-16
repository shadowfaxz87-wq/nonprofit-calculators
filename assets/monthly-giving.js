/* ==========================================================================
   Monthly giving switch calculator — page wiring
   Reads the form, calls MonthlyGivingCalc.compute(), writes the results.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.MonthlyGivingCalc;
  if (!Calc) return;

  var FIELDS = ["oneTime", "annualOneTime", "convertPct", "monthlyGift", "oneTimeRetention"];

  var PRESETS = {
    mr: { oneTime: 1000, annualOneTime: 183, convertPct: 10, monthlyGift: 25, oneTimeRetention: 48 },
    fep: { oneTime: 1000, annualOneTime: 183, convertPct: 10, monthlyGift: 25, oneTimeRetention: 43.3 }
  };

  var int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function $(id) { return document.getElementById(id); }
  function pct1(n) { return n.toFixed(1) + "%"; }
  function signedMoney(n) { return (n >= 0 ? "+" : "\u2212") + money0.format(Math.abs(n)); }

  /* The board brief generator reads this key on the next page. We save the
     one-time donor file behind this calculation — people who gave, people
     who would give again at the retention assumption, annual value — so the
     brief can be written from the same numbers. Nothing leaves the browser. */
  var HANDOFF_KEY = "nc.calc.donor-retention.v1";

  function remember(r) {
    try {
      var n = r.inputs.oneTime;
      var ret = r.inputs.oneTimeRetention;
      var retained = Math.round(n * ret / 100);
      window.localStorage.setItem(HANDOFF_KEY, JSON.stringify({
        donors: Math.round(n),
        retained: retained,
        newDonors: 0,
        avgGift: Math.round(r.inputs.annualOneTime * 100) / 100,
        gifts: 1,
        retention: retained / n * 100,
        ltv: ret < 100 ? r.inputs.annualOneTime / (1 - ret / 100) : null,
        at: new Date().toISOString().slice(0, 10)
      }));
    } catch (e) { /* private mode: the link still opens the generator, with its own fields */ }
  }

  function renderHandoffNote(r) {
    var note = $("handoffNote");
    if (!note) return;
    var n = Math.round(r.inputs.oneTime);
    var ret = r.inputs.oneTimeRetention;
    note.textContent = "Carries your one-time donor file — " + int.format(n) + " donors at " +
      pct1(ret) + " retention — into the document generator.";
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
    var big = $("out-net3");
    if (big) big.textContent = "\u2014";
    var delta = $("out-delta");
    if (delta) { delta.className = "delta"; delta.innerHTML = "<b>\u2014</b>vs one-time giving"; }
    setText("out-net1", "\u2014");
    setText("out-survive12", "\u2014");
    setText("out-breakeven", "\u2014");
    setText("verdictTier", "Waiting on your numbers");
    var tierEl = $("verdictTier");
    if (tierEl) tierEl.className = "verdict__tier is-mid";
    setText("verdictHeadline", "Fill in the donor count and the monthly ask to begin.");
    setText("verdictBody", "The calculator needs the number of one-time donors, what they give in a year, the share you expect to switch and the monthly gift you will ask for.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    var scenario = $("scenarioBlock");
    if (scenario) scenario.hidden = true;
    var summary = $("summaryBlock");
    if (summary) summary.hidden = true;
    var share = $("shareNote");
    if (share) share.hidden = true;
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("Monthly giving switch: " + int.format(r.inputs.oneTime) + " one-time donors, " +
      r.inputs.convertPct.toFixed(r.inputs.convertPct % 1 === 0 ? 0 : 1) + "% expected to switch, " +
      money0.format(r.inputs.monthlyGift) + " a month");
    lines.push("Three-year net gain: " + signedMoney(r.net3) + " across the cohort (" + signedMoney(r.netPer3) + " per donor who switches)");
    lines.push("Year 1 net gain: " + signedMoney(r.net1));
    lines.push("Still giving at 12 months: " + pct1(r.survival.s12) + " of sustainers vs " + pct1(r.survival.one12) + " of one-time donors");
    lines.push("Break-even monthly gift: " + money2.format(r.breakeven) + "  (the " + money0.format(r.inputs.monthlyGift) + " ask is " + r.ratio.toFixed(2) + "x break-even)");
    lines.push("Monthly share of this cohort's three-year giving: " + pct1(r.monthlyShare) + "  (M+R 2026 sector median 27%)");
    lines.push("");
    lines.push("Benchmarks: M+R Benchmarks 2026, FEP Q4 2025. Calculated at nonprofitcalculators.com/monthly-giving-calculator");
    return lines.join("\n");
  }

  /* --- Scenario chart ---------------------------------------------------- */

  var SVGNS = "http://www.w3.org/2000/svg";
  var lastResult = null;
  var moneyShort = function (n) {
    var a = Math.abs(n);
    if (a >= 1e9) return "$" + (n / 1e9).toFixed(a >= 1e10 ? 0 : 1) + "B";
    if (a >= 1e6) return "$" + (n / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
    if (a >= 1e3) return "$" + (n / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "K";
    return "$" + Math.round(n);
  };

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

  function cumulative(rows, key) {
    var out = [0], t = 0;
    for (var i = 0; i < rows.length; i++) { t += rows[i][key]; out.push(t); }
    return out;
  }

  function renderChart(result) {
    var svg = $("scenarioChart");
    var plot = $("scenarioPlot");
    if (!svg || !plot) return;
    lastResult = result;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tip = $("scenarioTip");
    if (tip) tip.hidden = true;

    var stay = cumulative(result.rows, "stay");
    var monthly = cumulative(result.rows, "monthly");
    var n = stay.length - 1;

    setText("chartStaySub", pct1(result.inputs.oneTimeRetention) + " retention");
    setText("chartMonthlySub", money0.format(result.inputs.monthlyGift) + " a month");
    setText("chartStaySubInline", pct1(result.inputs.oneTimeRetention) + " retention");
    setText("chartMonthlySubInline", money0.format(result.inputs.monthlyGift) + " a month");

    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 230 : 264;
    var m = { t: 18, r: narrow ? 98 : 140, b: 30, l: narrow ? 44 : 54 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var top = niceMax(Math.max(monthly[n], stay[n]) * 1.04);
    var x = function (i) { return m.l + iw * i / n; };
    var y = function (v) { return m.t + ih - ih * v / top; };

    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);

    var g = el("g", { "class": "c-grid" });
    for (var t = 0; t <= 4; t++) {
      var v = top * t / 4, yy = Math.round(y(v)) + 0.5;
      g.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: yy, y2: yy, "class": t === 0 ? "c-base" : "c-line" }));
      g.appendChild(el("text", { x: m.l - 8, y: yy + 4, "text-anchor": "end", "class": "c-tick" }, t === 0 ? "$0" : moneyShort(v)));
    }
    for (var i = 0; i <= n; i++) {
      g.appendChild(el("text", { x: x(i), y: H - 8, "text-anchor": "middle", "class": "c-tick" }, i === 0 ? "Now" : "Year " + i));
    }
    svg.appendChild(g);

    var band = "M" + x(0) + "," + y(monthly[0]);
    for (i = 1; i <= n; i++) band += "L" + x(i) + "," + y(monthly[i]);
    for (i = n; i >= 0; i--) band += "L" + x(i) + "," + y(stay[i]);
    svg.appendChild(el("path", { d: band + "Z", "class": "c-band" }));

    function line(vals, cls) {
      var d = "";
      for (var k = 0; k <= n; k++) d += (k ? "L" : "M") + x(k).toFixed(1) + "," + y(vals[k]).toFixed(1);
      svg.appendChild(el("path", { d: d, "class": cls }));
    }
    line(stay, "c-now");
    line(monthly, "c-up");

    for (i = 1; i <= n; i++) {
      svg.appendChild(el("circle", { cx: x(i), cy: y(stay[i]), r: 3.5, "class": "c-dot-now" }));
      svg.appendChild(el("circle", { cx: x(i), cy: y(monthly[i]), r: 3.5, "class": "c-dot-up" }));
    }

    var yUp = y(monthly[n]), yNow = y(stay[n]);
    if (yNow - yUp < 30) { var mid = (yUp + yNow) / 2; yUp = mid - 15; yNow = mid + 15; }
    var lx = x(n) + 10;
    svg.appendChild(el("text", { x: lx, y: yUp - 1, "class": "c-end c-end--up" }, money0.format(monthly[n])));
    svg.appendChild(el("text", { x: lx, y: yUp + 12, "class": "c-end-sub" }, "switching"));
    svg.appendChild(el("text", { x: lx, y: yNow + 7, "class": "c-end" }, money0.format(stay[n])));
    svg.appendChild(el("text", { x: lx, y: yNow + 20, "class": "c-end-sub" }, "stay one-time"));

    for (i = 1; i <= n; i++) {
      (function (k) {
        var hit = el("rect", { x: x(k) - iw / n / 2, y: m.t, width: iw / n, height: ih, "class": "c-hit", tabindex: "0" });
        hit.setAttribute("aria-label", "Year " + k + ": " + money0.format(stay[k]) + " staying one-time, " + money0.format(monthly[k]) + " switching to monthly");
        var show = function () { showTip(k, x(k), y(monthly[k]), stay[k], monthly[k], W); };
        hit.addEventListener("mouseenter", show);
        hit.addEventListener("focus", show);
        hit.addEventListener("click", show);
        hit.addEventListener("mouseleave", hideTip);
        hit.addEventListener("blur", hideTip);
        svg.appendChild(hit);
      })(i);
    }
    svg.appendChild(el("line", { id: "scenarioCross", x1: 0, x2: 0, y1: m.t, y2: m.t + ih, "class": "c-cross", visibility: "hidden" }));
  }

  function showTip(k, px, py, vStay, vMonthly, W) {
    var tip = $("scenarioTip"), cross = $("scenarioCross");
    if (!tip) return;
    if (cross) { cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("visibility", "visible"); }
    tip.innerHTML = "<b>Year " + k + ", cumulative</b>" +
      "<span><i class='k-up'></i>Switch to monthly<em>" + money0.format(vMonthly) + "</em></span>" +
      "<span><i class='k-now'></i>Stay one-time<em>" + money0.format(vStay) + "</em></span>" +
      "<span class='d'>Net difference<em>" + (vMonthly - vStay >= 0 ? "+" : "") + money0.format(vMonthly - vStay) + "</em></span>";
    tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = px + 14;
    if (left + tw > W) left = px - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, py - 10) + "px";
  }

  function hideTip() {
    var tip = $("scenarioTip"), cross = $("scenarioCross");
    if (tip) tip.hidden = true;
    if (cross) cross.setAttribute("visibility", "hidden");
  }

  /* --- Survival chart (0, 12, 24, 36 months) ------------------------------ */

  function renderSurvivalChart(result) {
    var svg = $("survivalChart");
    var plot = $("survivalPlot");
    if (!svg || !plot) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);

    var sus = [100, result.survival.s12, result.survival.s24, result.survival.s36];
    var one = [100, result.survival.one12, result.survival.one24, result.survival.one36];
    var months = [0, 12, 24, 36];

    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 210 : 240;
    var m = { t: 16, r: narrow ? 56 : 78, b: 30, l: 40 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var x = function (i) { return m.l + iw * months[i] / 36; };
    var y = function (v) { return m.t + ih - ih * Math.max(0, Math.min(105, v)) / 105; };

    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);

    var g = el("g", { "class": "c-grid" });
    [0, 25, 50, 75, 100].forEach(function (v) {
      var yy = Math.round(y(v)) + 0.5;
      g.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: yy, y2: yy, "class": v === 0 ? "c-base" : "c-line" }));
      g.appendChild(el("text", { x: m.l - 8, y: yy + 4, "text-anchor": "end", "class": "c-tick" }, v + "%"));
    });
    months.forEach(function (mo, i) {
      g.appendChild(el("text", { x: x(i), y: H - 8, "text-anchor": "middle", "class": "c-tick" }, mo === 0 ? "Now" : mo + " mo"));
    });
    svg.appendChild(g);

    function path(vals, cls) {
      var d = "";
      for (var k = 0; k < vals.length; k++) d += (k ? "L" : "M") + x(k).toFixed(1) + "," + y(vals[k]).toFixed(1);
      svg.appendChild(el("path", { d: d, "class": cls }));
      for (k = 1; k < vals.length; k++) {
        svg.appendChild(el("circle", { cx: x(k), cy: y(vals[k]), r: 3.5, "class": cls === "c-up" ? "c-dot-up" : "c-dot-now" }));
      }
    }
    path(one, "c-now");
    path(sus, "c-up");

    var lx = x(3) + 8;
    svg.appendChild(el("text", { x: lx, y: y(sus[3]) + 4, "class": "c-end c-end--up" }, sus[3].toFixed(0) + "%"));
    svg.appendChild(el("text", { x: lx, y: y(one[3]) + 4, "class": "c-end" }, one[3].toFixed(0) + "%"));
  }

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var val = $("liveVal"), d = $("liveDelta");
    if (!val) return;
    if (!result.ok) {
      val.textContent = "\u2014";
      if (d) { d.textContent = "enter donor counts"; d.className = "livebar__d"; }
      return;
    }
    var abs = Math.abs(result.net3);
    val.textContent = (result.net3 >= 0 ? "+" : "\u2212") + (abs >= 10000 ? "$" + (abs / 1000).toFixed(1) + "k" : money0.format(abs));
    if (d) {
      d.textContent = (result.netPer3 >= 0 ? "+" : "\u2212") + money0.format(Math.abs(result.netPer3)) + " each";
      d.className = "livebar__d " + (result.net3 >= 0 ? "is-up" : "is-down");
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

  function render(result) {
    renderLiveBar(result);
    if (!result.ok) {
      setErrors(result.errors);
      renderEmpty();
      return;
    }
    setErrors({});

    var big = $("out-net3");
    if (big) big.textContent = signedMoney(result.net3);

    var delta = $("out-delta");
    if (delta) {
      delta.className = "delta " + (result.netPer3 >= 0 ? "delta--good" : "delta--bad");
      delta.innerHTML = "<b>" + signedMoney(result.netPer3) + "</b>per donor who switches";
    }

    setText("out-net1", signedMoney(result.net1));
    setText("out-survive12", pct1(result.survival.s12));
    setText("out-breakeven", money2.format(result.breakeven));

    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = result.tier.label; tierEl.className = "verdict__tier " + result.tier.tone; }
    setText("verdictHeadline", result.tier.headline);
    setText("verdictBody", result.tier.body);
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = result.tier.actions.map(function (a) { return "<li>" + a + "</li>"; }).join("");

    var share = $("shareNote");
    if (share) {
      share.hidden = false;
      share.className = "note mt-m " + (result.monthlyShare >= Calc.BENCH.mrMonthlyShare ? "note--green" : "");
      share.innerHTML = "<strong>Monthly giving would be " + pct1(result.monthlyShare) + " of this cohort's three-year giving.</strong> " +
        "Across M+R Benchmarks 2026 participants, monthly giving was 27% of online revenue in 2025 — 22% at organisations under $1M and 37% at those over $10M. " +
        "The M+R figure is a share of all online revenue, not a conversion target, so read the gap as a question rather than a verdict.";
    }

    var scenario = $("scenarioBlock");
    if (scenario) {
      scenario.hidden = false;
      var body = $("scenarioBody");
      if (body) {
        var rows = [];
        for (var i = 0; i < result.rows.length; i++) {
          var row = result.rows[i];
          rows.push(
            "<tr><td>Year " + row.year + "</td>" +
            "<td class='r'>" + money0.format(row.stay) + "</td>" +
            "<td class='r'>" + money0.format(row.monthly) + "</td>" +
            "<td class='r " + (row.net >= 0 ? "plus" : "minus") + "'>" + (row.net >= 0 ? "+" : "\u2212") + money0.format(Math.abs(row.net)) + "</td></tr>"
          );
        }
        rows.push(
          "<tr><td><b>Three years</b></td>" +
          "<td class='r'><b>" + money0.format(result.stayTotal3) + "</b></td>" +
          "<td class='r'><b>" + money0.format(result.monthlyTotal3) + "</b></td>" +
          "<td class='r " + (result.net3 >= 0 ? "plus" : "minus") + "'><b>" + signedMoney(result.net3) + "</b></td></tr>"
        );
        body.innerHTML = rows.join("");
      }

      var sbody = $("survivalBody");
      if (sbody) {
        var pts = [
          { label: "After 12 months", s: result.survival.s12, o: result.survival.one12 },
          { label: "After 24 months", s: result.survival.s24, o: result.survival.one24 },
          { label: "After 36 months", s: result.survival.s36, o: result.survival.one36 }
        ];
        sbody.innerHTML = pts.map(function (p) {
          var diff = p.s - p.o;
          return "<tr><td>" + p.label + "</td><td class='r'>" + pct1(p.o) + "</td><td class='r'>" + pct1(p.s) +
            "</td><td class='r plus'>+" + diff.toFixed(1) + " pts</td></tr>";
        }).join("");
      }

      var sum = $("scenarioSum");
      if (sum) {
        sum.innerHTML = "Across the " + int.format(Math.round(result.converted)) + " donors who switch, three years of monthly giving is worth " +
          "<b>" + money0.format(result.monthlyTotal3) + "</b>" +
          " against " + money0.format(result.stayTotal3) + " if they stayed one-time — a net gain of " + signedMoney(result.net3) + ".";
      }
      renderChart(result);
      renderSurvivalChart(result);
    }

    var summary = $("summaryBlock");
    if (summary) {
      summary.hidden = false;
      var pre = $("summaryText");
      if (pre) pre.textContent = buildSummary(result);
    }

    lastResult = result;
    renderHandoffNote(result);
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

    /* The handoff record is written when the visitor actually follows the
       link to the document generator, not on page load, so simply visiting
       this calculator cannot overwrite a retention result already saved. */
    var briefLink = $("toBoardBrief");
    if (briefLink) {
      briefLink.addEventListener("click", function () {
        if (lastResult && lastResult.ok) remember(lastResult);
      });
    }

    update();
    watchLiveBar();

    var resizeTimer;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (lastResult) { renderChart(lastResult); renderSurvivalChart(lastResult); }
      }, 120);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
