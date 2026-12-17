/* ==========================================================================
   Lapsed donor recovery calculator — page wiring
   Reads the form, calls LapsedDonorCalc.compute(), writes the results.
   Stores nothing: no localStorage key, no query string, no handoff record.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.LapsedDonorCalc;
  if (!Calc) return;

  var FIELDS = [
    "lybunt", "lybuntGift", "sybunt", "sybuntGift", "lybuntRate", "sybuntRate",
    "contacts", "costPerContact", "fixedCost"
  ];

  var PRESETS = {
    base: {
      lybunt: 800, lybuntGift: 220, sybunt: 1200, sybuntGift: 150,
      lybuntRate: 3, sybuntRate: 1.5, contacts: 2, costPerContact: 0.9, fixedCost: 500
    },
    mail: {
      lybunt: 800, lybuntGift: 220, sybunt: 1200, sybuntGift: 150,
      lybuntRate: 3, sybuntRate: 1.5, contacts: 2, costPerContact: 0.9, fixedCost: 500
    },
    email: {
      lybunt: 800, lybuntGift: 220, sybunt: 1200, sybuntGift: 150,
      lybuntRate: 3, sybuntRate: 1.5, contacts: 3, costPerContact: 0.02, fixedCost: 150
    },
    optimistic: {
      lybunt: 800, lybuntGift: 220, sybunt: 1200, sybuntGift: 150,
      lybuntRate: 8, sybuntRate: 4, contacts: 2, costPerContact: 0.9, fixedCost: 500
    }
  };

  var intFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function $(id) { return document.getElementById(id); }
  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }
  /* A net of a few cents rounds to "-$0" in the currency formatter, which
     reads as an error; anything under half a dollar is shown as $0. */
  function netText(n) { return Math.abs(n) < 0.5 ? money0.format(0) : money0.format(n); }
  function perDonorText(n) { return isFinite(n) ? money2.format(n) : "\u2014"; }
  function pct1(n) {
    var r = Math.round(n * 10) / 10;
    return (r % 1 === 0 ? String(r) : r.toFixed(1)) + "%";
  }
  function multiple(n) {
    if (!isFinite(n)) return "—";
    return "$" + n.toFixed(2);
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
    setText("out-revenue", "\u2014");
    var delta = $("out-delta");
    if (delta) { delta.className = "delta"; delta.innerHTML = "<b>\u2014</b>per $1 of campaign cost"; }
    ["out-reactivated", "out-cost", "out-net", "out-perdonor", "out-roi", "out-breakeven"].forEach(function (id) { setText(id, "\u2014"); });
    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = "Waiting on your numbers"; tierEl.className = "verdict__tier is-mid"; }
    setText("verdictHeadline", "Fill in the lapsed counts to begin.");
    setText("verdictBody", "The calculator needs the LYBUNT and SYBUNT counts with their average gifts, the reactivation rate you are planning on, and what the appeal costs to send.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    ["benchmarkNote", "curveBlock", "stepBlock", "threeYearBlock", "summaryBlock"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
  }

  function buildSummary(r) {
    var L = [];
    L.push("LAPSED DONOR RECOVERY — LYBUNT / SYBUNT");
    L.push("");
    L.push("LYBUNT (gave last year, not this year): " + intFmt.format(r.inputs.lybunt) + " donors at " + money2.format(r.inputs.lybuntGift) +
      " · " + pct1(r.inputs.lybuntRate) + " reactivate = " + intFmt.format(r.lybuntReactivated) + " donors, " + money0.format(r.lybuntRevenue));
    L.push("SYBUNT (gave earlier, not last year):      " + intFmt.format(r.inputs.sybunt) + " donors at " + money2.format(r.inputs.sybuntGift) +
      " · " + pct1(r.inputs.sybuntRate) + " reactivate = " + intFmt.format(r.sybuntReactivated) + " donors, " + money0.format(r.sybuntRevenue));
    L.push("");
    L.push("Reactivated donors: " + intFmt.format(r.reactivated) + " of " + intFmt.format(r.lapsedDonors) + " lapsed");
    L.push("Recovered revenue:  " + money0.format(r.revenue) + " (average gift " + money2.format(r.blendedGift) + ")");
    L.push("Campaign cost:      " + money0.format(r.cost) + " (" + intFmt.format(r.inputs.lybunt + r.inputs.sybunt) + " donors × " +
      r.inputs.contacts + " contacts × " + money2.format(r.inputs.costPerContact) + " + " + money0.format(r.inputs.fixedCost) + " fixed)");
    L.push("Net:                " + netText(r.net) + " · " + multiple(r.roi) + " recovered per $1 spent");
    L.push("Cost per reactivated donor: " + perDonorText(r.costPerDonor));
    L.push("Break-even LYBUNT rate: " + (!isFinite(r.breakEvenRate) ? "—" : (r.breakEvenRate > 100 ? "over 100%" : pct1(r.breakEvenRate))) + " with the SYBUNT rate held at the same ratio");
    L.push("");
    L.push("Three-year view if reactivated donors then behave like the FEP's repeat donors (" + pct1(Calc.REPEAT_RETENTION) + " give again), same average gift, no further campaign cost: " +
      money0.format(r.threeYear.y1) + " + " + money0.format(r.threeYear.y2) + " + " + money0.format(r.threeYear.y3) + " = " + money0.format(r.threeYear.total) + ".");
    L.push("");
    L.push("Starting rate: FEP Q4 2025 recapture rate of 3.0% (previously inactive donors who resumed giving). LYBUNT and SYBUNT are donor-file report names. Calculated at nonprofitcalculators.com/lapsed-donor-calculator — not a forecast.");
    return L.join("\n");
  }

  /* --- Chart: revenue against cost across LYBUNT rates -------------------- */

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
    var svg = $("lapsedChart");
    var plot = $("lapsedPlot");
    if (!svg || !plot) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tip = $("lapsedTip");
    if (tip) tip.hidden = true;

    var curve = result.curve;
    var maxRate = Calc.MAX_RATE;
    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 240 : 272;
    var m = { t: 26, r: narrow ? 18 : 26, b: 34, l: narrow ? 50 : 62 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;

    var maxVal = result.cost;
    curve.forEach(function (p) { if (p.revenue > maxVal) maxVal = p.revenue; });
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

    var d = "";
    curve.forEach(function (p, i) {
      d += (i ? "L" : "M") + x(p.rate).toFixed(1) + "," + y(p.revenue).toFixed(1);
    });
    svg.appendChild(el("path", { d: d, "class": "c-up" }));
    curve.forEach(function (p) {
      svg.appendChild(el("circle", { cx: x(p.rate), cy: y(p.revenue), r: 2.6, "class": "c-dot-up" }));
    });

    /* Cost is flat: it does not move with the reactivation rate. */
    var cyCost = Math.round(y(result.cost)) + 0.5;
    svg.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: cyCost, y2: cyCost, "class": "c-now" }));

    var cur = null;
    curve.forEach(function (p) { if (p.current) cur = p; });
    if (cur) {
      var cx = x(cur.rate), cy = y(cur.revenue);
      svg.appendChild(el("line", { x1: cx, x2: cx, y1: m.t, y2: m.t + ih, "class": "c-payback-line" }));
      svg.appendChild(el("circle", { cx: cx, cy: cy, r: 5, "class": "c-payback-dot" }));
      var labelRight = cur.rate <= maxRate * 0.72;
      var lx = labelRight ? cx + 9 : cx - 9;
      var anchor = labelRight ? "start" : "end";
      svg.appendChild(el("text", { x: lx, y: Math.min(m.t + ih - 6, cy + 20), "text-anchor": anchor, "class": "c-payback-label" },
        cur.rateLabel + " · " + moneyShort(cur.revenue)));
    }

    curve.forEach(function (p) {
      (function (pt) {
        var step = iw / maxRate;
        var hitW = Math.max(12, step * 4);
        var hit = el("rect", {
          x: x(pt.rate) - hitW / 2, y: m.t, width: hitW, height: ih, "class": "c-hit", tabindex: "0"
        });
        hit.setAttribute("aria-label", pt.rateLabel + " LYBUNT reactivation: " + pt.reactivated +
          " donors reactivated, " + money0.format(pt.revenue) + " recovered, " +
          "net " + money0.format(pt.net));
        var show = function () { showTip(pt, x(pt.rate), y(pt.revenue), W); };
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
    var tip = $("lapsedTip");
    if (!tip) return;
    tip.innerHTML = "<b>" + point.rateLabel + " LYBUNT reactivation</b>" +
      "<span><i class='k-up'></i>Recovered<em>" + money0.format(point.revenue) + "</em></span>" +
      "<span><i class='k-now'></i>Campaign cost<em>" + money0.format(point.cost) + "</em></span>" +
      "<span><i class='k-now'></i>Reactivated<em>" + intFmt.format(point.reactivated) + "</em></span>" +
      "<span class='d'>" + (point.net >= 0 ? "Net" : "Short") + "<em>" + money0.format(Math.abs(point.net)) + "</em></span>";
    tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = px + 14;
    if (left + tw > W) left = px - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, py - 10) + "px";
  }

  function hideTip() {
    var tip = $("lapsedTip");
    if (tip) tip.hidden = true;
  }

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var val = $("liveVal"), d = $("liveDelta");
    if (!val) return;
    if (!result.ok) {
      val.textContent = "\u2014";
      if (d) { d.textContent = "enter your lapsed counts"; d.className = "livebar__d"; }
      return;
    }
    val.textContent = money0.format(result.revenue);
    if (d) {
      d.textContent = multiple(result.roi) + " per $1 spent";
      d.className = "livebar__d " + (result.net >= 0 ? "is-up" : "is-down");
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
    note.innerHTML = "<strong>One published figure, named.</strong> The LYBUNT rate starts at " + pct1(Calc.RECAPTURE) +
      " because the FEP Q4 2025 report puts its recapture rate at 3.0% — the share of previously inactive individuals who resumed giving in the year, " +
      "down 0.2 points year on year across its panel of 15,102 organisations. That is a panel-wide rate for everyone who had stopped giving, " +
      "not the response rate of a targeted lapsed appeal, so the slider is meant to be replaced with your own last result. " +
      "The SYBUNT rate is set at half the LYBUNT rate as a stated working assumption: no primary source we could open publishes a separate rate for older lapsed names.";
  }

  function render(result) {
    renderLiveBar(result);
    if (!result.ok) {
      setErrors(result.errors);
      renderEmpty();
      return;
    }
    setErrors({});

    var legendSub = $("lapsedLegendSub");
    if (legendSub) legendSub.textContent = "at " + pct1(result.inputs.lybuntRate) + " \u00b7 " + money0.format(result.revenue);

    var sliderOut = $("lybuntRateVal");
    if (sliderOut) sliderOut.textContent = pct1(result.inputs.lybuntRate);

    setText("out-revenue", money0.format(result.revenue));
    var delta = $("out-delta");
    if (delta) {
      delta.className = "delta " + (result.net >= 0 ? "delta--good" : "");
      delta.innerHTML = "<b>" + multiple(result.roi) + "</b>per $1 of campaign cost";
    }
    setText("out-reactivated", intFmt.format(result.reactivated));
    setText("out-reactivatedLabel", intFmt.format(result.lybuntReactivated) + " LYBUNT · " + intFmt.format(result.sybuntReactivated) + " SYBUNT");
    setText("out-cost", money0.format(result.cost));
    setText("out-costLabel", intFmt.format(result.lapsedDonors) + " donors × " + result.inputs.contacts + " contacts");
    setText("out-net", netText(result.net));
    setText("out-netLabel", result.net >= 0 ? "recovered over cost" : "short of breaking even");
    setText("out-perdonor", perDonorText(result.costPerDonor));
    setText("out-perdonorLabel", result.reactivated > 0 ? "average gift " + money2.format(result.blendedGift) : "no donor reactivated");
    setText("out-roi", multiple(result.roi));
    setText("out-roiLabel", "recovered per $1 spent");
    setText("out-breakeven", !isFinite(result.breakEvenRate) ? "\u2014" : (result.breakEvenRate > 100 ? "over 100%" : pct1(result.breakEvenRate)));
    setText("out-breakevenLabel", "with SYBUNT at the same ratio");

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
            "<td class='r'>" + intFmt.format(p.reactivated) + "</td>" +
            "<td class='r'>" + money0.format(p.revenue) + "</td>" +
            "<td class='r'>" + money0.format(p.cost) + "</td>" +
            "<td class='r'>" + money0.format(p.net) + "</td>" +
            "<td class='r'>" + multiple(p.roi) + "</td></tr>";
        }).join("");
      }
      renderChart(result);
    }

    var stepBlock = $("stepBlock");
    if (stepBlock) {
      stepBlock.hidden = false;
      var stepSum = $("stepSum");
      if (stepSum) {
        stepSum.innerHTML = "<b>" + (!isFinite(result.breakEvenRate) ? "—" : (result.breakEvenRate > 100 ? "over 100%" : pct1(result.breakEvenRate))) +
          "</b> is the LYBUNT rate at which the campaign pays for itself, with the SYBUNT rate held at the same ratio. At the " +
          pct1(result.inputs.lybuntRate) + " modelled above, the appeal returns " + multiple(result.roi) +
          " per $1 spent and " + perDonorText(result.costPerDonor) + " per reactivated donor.";
      }
    }

    var threeYear = $("threeYearBlock");
    if (threeYear) {
      threeYear.hidden = false;
      var body3 = $("threeYearBody");
      if (body3) {
        body3.innerHTML =
          "<tr><td>Year 1 — the appeal as modelled</td><td class='r'>" + money0.format(result.threeYear.y1) + "</td></tr>" +
          "<tr><td>Year 2 — " + pct1(Calc.REPEAT_RETENTION) + " of the reactivated donors give again</td><td class='r'>" + money0.format(result.threeYear.y2) + "</td></tr>" +
          "<tr><td>Year 3 — the same rate applied again</td><td class='r'>" + money0.format(result.threeYear.y3) + "</td></tr>";
      }
      var sum3 = $("threeYearSum");
      if (sum3) {
        sum3.innerHTML = "<b>" + money0.format(result.threeYear.total) + "</b> over three years, " +
          money0.format(result.threeYear.net) + " net of the one campaign's cost. It is an upper bound: it applies the FEP's " +
          pct1(Calc.REPEAT_RETENTION) + " repeat-donor retention to donors who have just lapsed once, and assumes they give the same average gift with no further appeals.";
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
