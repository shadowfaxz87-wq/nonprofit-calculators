/* ==========================================================================
   Donor retention calculator — page wiring
   Reads the form, calls RetentionCalc.compute(), writes the results.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.RetentionCalc;

  var FIELDS = [
    "lastYear", "retained", "newDonors", "avgGift", "giftsPerYear",
    "monthlyShare", "priorNewDonors", "priorNewRetained"
  ];

  var PRESETS = {
    sector: {
      lastYear: 1200, retained: 520, newDonors: 480, avgGift: 141, giftsPerYear: 1.6,
      monthlyShare: 18, priorNewDonors: 480, priorNewRetained: 96
    },
    online: {
      lastYear: 2000, retained: 960, newDonors: 640, avgGift: 141, giftsPerYear: 1.3,
      monthlyShare: 0, priorNewDonors: 800, priorNewRetained: 192
    }
  };

  var int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function $(id) { return document.getElementById(id); }

  function pct1(n) { return n.toFixed(1) + "%"; }
  function signed(n) { return (n >= 0 ? "+" : "\u2212") + Math.abs(n).toFixed(1); }

  /* The board-brief generator reads this on the next page, so the numbers a
     visitor just calculated do not have to be typed twice. Local to their own
     browser; nothing is transmitted. */
  var CALC_KEY = "nc.calc.donor-retention.v1";

  function remember(result) {
    try {
      window.localStorage.setItem(CALC_KEY, JSON.stringify({
        donors: result.inputs.lastYear,
        retained: result.inputs.retained,
        newDonors: result.inputs.newDonors,
        avgGift: result.inputs.avgGift,
        gifts: result.inputs.giftsPerYear,
        retention: result.retention,
        ltv: result.ltv,
        monthlyShare: result.inputs.monthlyShare,
        priorNewDonors: result.inputs.priorNewDonors,
        priorNewRetained: result.inputs.priorNewRetained,
        at: new Date().toISOString().slice(0, 10)
      }));
    } catch (e) { /* private mode: the brief simply falls back to typing */ }
  }

  /* Read what the last real calculation saved. Returns null when there is
     nothing usable, so the page falls back to its demo values. */
  function readSaved() {
    try {
      var raw = window.localStorage.getItem(CALC_KEY);
      if (!raw) return null;
      var saved = JSON.parse(raw);
      if (!saved || typeof saved !== "object") return null;
      var donors = Number(saved.donors);
      if (!isFinite(donors) || donors <= 0) return null;
      return saved;
    } catch (e) { return null; }
  }

  /* Put the saved inputs back into the form on load, so a reload does not
     replace them with the demo values and the saved board brief keeps
     matching what the reader last entered. Fields missing from an older
     record stay at their HTML defaults. */
  function restoreSaved(saved) {
    var map = {
      lastYear: saved.donors,
      retained: saved.retained,
      newDonors: saved.newDonors,
      avgGift: saved.avgGift,
      giftsPerYear: saved.gifts,
      monthlyShare: saved.monthlyShare,
      priorNewDonors: saved.priorNewDonors,
      priorNewRetained: saved.priorNewRetained
    };
    var restored = false;
    Object.keys(map).forEach(function (key) {
      var value = map[key];
      if (value === undefined || value === "") return;
      var el = $("f-" + key);
      /* A saved null is a field the reader left empty (the optional monthly
         share or first-year pair). Put the blank back rather than letting
         the HTML demo value reappear on reload. */
      if (el) { el.value = (value === null) ? "" : value; restored = true; }
    });
    return restored;
  }

  /* The link is deliberately plain. The numbers travel in this browser's local
     storage, not in the address: a query string would put a donor count into
     the host's access log, which is exactly what this site promises not to do. */
  function placeBriefLink() {
    var link = $("toBoardBrief");
    if (!link) return;
    if (link.getAttribute("data-href-original") === null) {
      link.setAttribute("data-href-original", link.getAttribute("href") || "board-brief-generator.html");
    }
    link.href = link.getAttribute("data-href-original");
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

  function placeRuler(retention) {
    var you = $("rulerYou");
    var fill = $("rulerFill");
    var label = $("rulerYouLabel");
    var pos = Math.max(0, Math.min(100, retention));
    if (you) you.style.left = pos + "%";
    if (fill) fill.style.width = pos + "%";
    if (label) {
      label.textContent = "You " + pos.toFixed(1) + "%";
      label.style.left = pos + "%";
      label.classList.remove("edge-l", "edge-r");
      if (pos < 12) label.classList.add("edge-l");
      if (pos > 88) label.classList.add("edge-r");
    }
  }

  function renderEmpty() {
    var big = $("out-retention");
    if (big) big.innerHTML = "\u2014";
    var delta = $("out-delta");
    if (delta) { delta.className = "delta"; delta.innerHTML = "<b>\u2014</b>vs FEP 43.3%"; }
    setText("out-churn", "\u2014");
    setText("out-lifetime", "\u2014");
    setText("out-ltv", "\u2014");
    setText("verdictTier", "Waiting on your numbers");
    setText("verdictHeadline", "Fill in the two donor counts to begin.");
    setText("verdictBody", "The calculator needs last year's donor count and how many of them gave again this year. Everything else can stay as it is.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    var scenario = $("scenarioBlock");
    if (scenario) scenario.hidden = true;
    var summary = $("summaryBlock");
    if (summary) summary.hidden = true;
    var sustainer = $("sustainerBlock");
    if (sustainer) sustainer.hidden = true;
    var newRet = $("newRetentionBlock");
    if (newRet) newRet.hidden = true;
  }

  function renderSustainer(s, retention) {
    var block = $("sustainerBlock");
    if (!block) return;
    if (!s) { block.hidden = true; return; }
    block.hidden = false;

    var contribution = (s.share / 100) * Calc.BENCH.mrSustainer12;
    var text;

    if (s.inconsistent) {
      text = "<strong>The monthly share and the rate do not fit.</strong> At a " + pct1(s.share) +
        " monthly share, sustainers would already contribute " + contribution.toFixed(1) +
        " points of retention at the sector's 71% twelve-month rate. Your blended " + pct1(retention) +
        " sits under that, so your monthly donors are churning faster than the sector's — the opposite of what monthly giving is for.";
    } else if (s.impossible) {
      text = "<strong>Check the monthly share.</strong> With " + pct1(s.share) +
        " of the file on monthly giving, the arithmetic asks your one-time donors to retain above 100%. Either the share is lower than entered, or your sustainers are retaining better than the sector's 71%.";
    } else {
      text = "<strong>About " + int.format(s.count) + " sustainers.</strong> If they hold at the sector's 71% for twelve months, " +
        "your one-time donors are coming back at roughly " + pct1(s.impliedOneTime) +
        " to produce a blended " + pct1(retention) +
        ". That figure is derived, from two published inputs — a reading of your rate, not a measurement of your file.";
    }
    block.innerHTML = text;
  }

  function renderNewRetention(nr) {
    var block = $("newRetentionBlock");
    if (!block) return;
    if (!nr) { block.hidden = true; return; }
    block.hidden = false;
    var dir = nr.gap >= 0 ? "above" : "below";
    block.innerHTML = "<strong>First-year retention: " + pct1(nr.value) + ".</strong> Of the " +
      int.format(nr.donors) + " donors whose first gift came last year, " + int.format(nr.returned) +
      " gave again — " + Math.abs(nr.gap).toFixed(1) + " points " + dir +
      " the FEP's 18.9% for new donors. This is the number that decides next year's total, because it is the one you can still change.";
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("Donor retention: " + pct1(r.retention) + "  (FEP 2025 sector average 43.3%; " + signed(r.fepGap) + " pp)");
    lines.push("Churn: " + pct1(r.churn) + " of last year's donors did not give again");
    lines.push("Expected donor lifetime: " + (r.lifetime ? r.lifetime.toFixed(1) + " years" : "no churn"));
    lines.push("Donor lifetime value: " + (r.ltv === null || !isFinite(r.ltv) ? "not defined at 0% churn" : money0.format(r.ltv)) + "  (average annual giving " + money2.format(r.annualValue) + ")");
    lines.push("+5 points of retention, three years: +" + money0.format(r.scenario.deltaRevenue) +
               " on this year's " + int.format(r.donorsThisYear) + "-donor base");
    if (r.newRetention) {
      lines.push("First-year retention: " + pct1(r.newRetention.value) + "  (FEP new donors 18.9%)");
    }
    lines.push("");
    lines.push("Benchmarks: FEP Q4 2025, M+R Benchmarks 2026. Calculated at nonprofitcalculators.com/donor-retention-calculator");
    return lines.join("\n");
  }


  /* --- Scenario chart ----------------------------------------------------
     Inline SVG, no library. Plots only what compute() returned:
     scenario.base.rows / scenario.improved.rows (revenue per year),
     summed year by year into cumulative giving. No new figures. */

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
    // top of the axis = 4 equal, round steps
    if (v <= 0) return 4;
    var raw = v / 4, p = Math.pow(10, Math.floor(Math.log10(raw)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * p >= raw) return steps[i] * p * 4;
    return 40 * p;
  }

  function cumulative(rows) {
    var out = [0], t = 0;
    for (var i = 0; i < rows.length; i++) { t += rows[i].revenue; out.push(t); }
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

    var now = cumulative(result.scenario.base.rows);
    var up = cumulative(result.scenario.improved.rows);
    var n = now.length - 1;

    var rateNow = result.retention;
    var rateUp = Math.min(result.retention + Calc.IMPROVEMENT_PP, 100);
    setText("chartRateNow", pct1(rateNow));
    setText("chartRateUp", pct1(rateUp) + (result.scenario.capped ? ", capped" : ""));

    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 230 : 264;
    var m = { t: 18, r: narrow ? 92 : 132, b: 30, l: narrow ? 44 : 54 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var top = niceMax(Math.max(up[n], now[n]) * 1.04);
    var x = function (i) { return m.l + iw * i / n; };
    var y = function (v) { return m.t + ih - ih * v / top; };

    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);

    // grid + y ticks (recessive)
    var g = el("g", { "class": "c-grid" });
    for (var t = 0; t <= 4; t++) {
      var v = top * t / 4, yy = Math.round(y(v)) + 0.5;
      g.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: yy, y2: yy, "class": t === 0 ? "c-base" : "c-line" }));
      g.appendChild(el("text", { x: m.l - 8, y: yy + 4, "text-anchor": "end", "class": "c-tick" }, t === 0 ? "$0" : moneyShort(v)));
    }
    for (var i = 0; i <= n; i++) {
      g.appendChild(el("text", { x: x(i), y: H - 8, "text-anchor": i === 0 ? "start" : (i === n ? "middle" : "middle"), "class": "c-tick" }, i === 0 ? "Start" : "Year " + i));
    }
    svg.appendChild(g);

    // gap band between the two lines
    var band = "M" + x(0) + "," + y(up[0]);
    for (i = 1; i <= n; i++) band += "L" + x(i) + "," + y(up[i]);
    for (i = n; i >= 0; i--) band += "L" + x(i) + "," + y(now[i]);
    svg.appendChild(el("path", { d: band + "Z", "class": "c-band" }));

    function line(vals, cls) {
      var d = "";
      for (var k = 0; k <= n; k++) d += (k ? "L" : "M") + x(k).toFixed(1) + "," + y(vals[k]).toFixed(1);
      svg.appendChild(el("path", { d: d, "class": cls }));
    }
    line(now, "c-now");
    line(up, "c-up");

    for (i = 1; i <= n; i++) {
      svg.appendChild(el("circle", { cx: x(i), cy: y(now[i]), r: 3.5, "class": "c-dot-now" }));
      svg.appendChild(el("circle", { cx: x(i), cy: y(up[i]), r: 3.5, "class": "c-dot-up" }));
    }

    // end labels, kept apart
    var yUp = y(up[n]), yNow = y(now[n]);
    if (yNow - yUp < 30) { var mid = (yUp + yNow) / 2; yUp = mid - 15; yNow = mid + 15; }
    var lx = x(n) + 10;
    svg.appendChild(el("text", { x: lx, y: yUp - 1, "class": "c-end c-end--up" }, money0.format(up[n])));
    svg.appendChild(el("text", { x: lx, y: yUp + 12, "class": "c-end-sub" }, "at +5 pts"));
    svg.appendChild(el("text", { x: lx, y: yNow + 7, "class": "c-end" }, money0.format(now[n])));
    svg.appendChild(el("text", { x: lx, y: yNow + 20, "class": "c-end-sub" }, "giving now"));

    // hover / focus targets: one column per year
    for (i = 1; i <= n; i++) {
      (function (k) {
        var hit = el("rect", { x: x(k) - iw / n / 2, y: m.t, width: iw / n, height: ih, "class": "c-hit", tabindex: "0" });
        hit.setAttribute("aria-label", "Year " + k + ": " + money0.format(now[k]) + " giving now, " + money0.format(up[k]) + " at +5 points");
        var show = function () { showTip(k, x(k), y(up[k]), now[k], up[k], W); };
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

  function showTip(k, px, py, vNow, vUp, W) {
    var tip = $("scenarioTip"), cross = $("scenarioCross");
    if (!tip) return;
    if (cross) { cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("visibility", "visible"); }
    tip.innerHTML = "<b>Year " + k + ", cumulative</b>" +
      "<span><i class='k-up'></i>At +5 pts<em>" + money0.format(vUp) + "</em></span>" +
      "<span><i class='k-now'></i>Giving now<em>" + money0.format(vNow) + "</em></span>" +
      "<span class='d'>Difference<em>+" + money0.format(vUp - vNow) + "</em></span>";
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

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var rate = $("liveRate"), d = $("liveDelta");
    if (!rate) return;
    if (!result.ok) { rate.textContent = "—"; if (d) { d.textContent = "enter donor counts"; d.className = "livebar__d"; } return; }
    rate.textContent = pct1(result.retention);
    if (d) {
      d.textContent = signed(result.fepGap) + " pp vs FEP 43.3%";
      d.className = "livebar__d " + (result.fepGap >= 0 ? "is-up" : "is-down");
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

    var big = $("out-retention");
    if (big) big.innerHTML = result.retention.toFixed(1) + "<sup>%</sup>";

    var delta = $("out-delta");
    if (delta) {
      var gap = result.fepGap;
      var word;
      if (Math.abs(gap) < 0.05) word = "level with FEP 43.3%";
      else word = (gap > 0 ? "above" : "below") + " FEP 43.3%";
      delta.className = "delta " + (gap >= 0 ? "delta--good" : "delta--bad");
      delta.innerHTML = "<b>" + signed(gap) + " pp</b>" + word;
    }

    setText("out-churn", result.churn.toFixed(1) + "%");
    setText("out-lifetime", result.lifetime ? result.lifetime.toFixed(1) : "\u221e");
    /* At 100% retention there is no finite expected lifetime, so lifetime
       value is undefined rather than zero — showing $0 would say the
       opposite of what the rate means. */
    setText("out-ltv", result.ltv === null || !isFinite(result.ltv) ? "\u2014" : money0.format(result.ltv));

    placeBriefLink();

    placeRuler(result.retention);

    setText("verdictTier", result.tier.label);
    var tierEl = $("verdictTier");
    if (tierEl) tierEl.className = "verdict__tier " + result.tier.tone;
    setText("verdictHeadline", result.tier.headline);
    setText("verdictBody", result.tier.body);
    var actions = $("verdictActions");
    if (actions) {
      actions.innerHTML = result.tier.actions.map(function (a) { return "<li>" + a + "</li>"; }).join("");
    }

    var scenario = $("scenarioBlock");
    if (scenario) {
      scenario.hidden = false;
      var body = $("scenarioBody");
      if (body) {
        var rows = [];
        for (var i = 0; i < Calc.HORIZON; i++) {
          var b = result.scenario.base.rows[i];
          var im = result.scenario.improved.rows[i];
          rows.push(
            "<tr><td>Year " + b.year + (b.year === 1 ? " (next year)" : "") + "</td>" +
            "<td class='r col-donors'>" + int.format(Math.round(b.donors)) + "</td>" +
            "<td class='r'>" + money0.format(b.revenue) + "</td>" +
            "<td class='r'>" + money0.format(im.revenue) + "</td>" +
            "<td class='r plus'>+" + money0.format(im.revenue - b.revenue) + "</td></tr>"
          );
        }
        rows.push(
          "<tr><td><b>Three years</b></td><td class='r col-donors'></td>" +
          "<td class='r'><b>" + money0.format(result.scenario.base.total) + "</b></td>" +
          "<td class='r'><b>" + money0.format(result.scenario.improved.total) + "</b></td>" +
          "<td class='r plus'><b>+" + money0.format(result.scenario.deltaRevenue) + "</b></td></tr>"
        );
        body.innerHTML = rows.join("");
      }
      var sum = $("scenarioSum");
      if (sum) {
        sum.innerHTML = "Five points of retention, held for three years, is worth " +
          "<b>" + money0.format(result.scenario.deltaRevenue) + "</b>" +
          "in additional giving on this file — and about " + int.format(Math.round(result.scenario.deltaDonors)) +
          " more donors still giving in year three.";
      }
      renderChart(result);
    }

    renderSustainer(result.sustainer, result.retention);
    renderNewRetention(result.newRetention);

    var summary = $("summaryBlock");
    if (summary) {
      summary.hidden = false;
      var pre = $("summaryText");
      if (pre) pre.textContent = buildSummary(result);
    }
  }

  /* save=true only when the change came from the reader (typing, a preset
     or Clear). Loading and restoring the page never writes, so the demo
     values cannot overwrite a saved calculation. */
  function update(save) {
    var result = Calc.compute(getValues());
    render(result);
    if (save && result.ok) remember(result);
  }

  function applyPreset(name) {
    var preset = PRESETS[name];
    if (!preset) return;
    FIELDS.forEach(function (key) {
      var el = $("f-" + key);
      if (!el) return;
      el.value = (preset[key] === undefined) ? "" : preset[key];
    });
    update(true);
  }

  function clearAll() {
    FIELDS.forEach(function (key) {
      var el = $("f-" + key);
      if (el) el.value = "";
    });
    update(true);
  }

  function copySummary(button) {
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
    var saved = readSaved();
    var restored = saved ? restoreSaved(saved) : false;
    if (restored) {
      var note = $("restoreNote");
      if (note) note.hidden = false;
    }

    function onEdit() { update(true); }

    FIELDS.forEach(function (key) {
      var el = $("f-" + key);
      if (el) {
        el.addEventListener("input", onEdit);
        el.addEventListener("change", onEdit);
        el.addEventListener("blur", onEdit);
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
    if (copyBtn) copyBtn.addEventListener("click", function () { copySummary(copyBtn); });

    update(false);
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
