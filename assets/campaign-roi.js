/* ==========================================================================
   Email & year-end campaign calculator — page wiring
   Reads the form, calls CampaignROICalc.compute(), writes the results.
   Stores nothing: no localStorage key, no query string, no handoff record.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.CampaignROICalc;
  if (!Calc) return;

  var FIELDS = ["listSize", "emails", "openRate", "clickRate", "giftConv",
    "avgGift", "sendCost", "productionCost", "staffHours", "staffRate"];

  var PRESETS = {
    mr: {
      listSize: 12000, emails: 8, openRate: 30, clickRate: 0.59, giftConv: 8.5,
      avgGift: 128, sendCost: 120, productionCost: 800, staffHours: 16, staffRate: 35
    },
    half: {
      listSize: 12000, emails: 8, openRate: 30, clickRate: 0.295, giftConv: 8.5,
      avgGift: 128, sendCost: 120, productionCost: 800, staffHours: 16, staffRate: 35
    },
    free: {
      listSize: 12000, emails: 8, openRate: 30, clickRate: 0.59, giftConv: 8.5,
      avgGift: 128, sendCost: 0, productionCost: 0, staffHours: 0, staffRate: 0
    }
  };

  var int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function $(id) { return document.getElementById(id); }
  function pct(n, places) { return n.toFixed(places === undefined ? 1 : places) + "%"; }
  function signedMoney(n) { return (n >= 0 ? "+" : "\u2212") + money0.format(Math.abs(n)); }
  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }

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
    setText("out-net", "\u2014");
    var delta = $("out-delta");
    if (delta) { delta.className = "delta"; delta.innerHTML = "<b>\u2014</b>cost per dollar raised"; }
    setText("out-gross", "\u2014");
    setText("out-donors", "\u2014");
    setText("out-perThousand", "\u2014");
    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = "Waiting on your numbers"; tierEl.className = "verdict__tier is-mid"; }
    setText("verdictHeadline", "Fill in the list, the rates and the cost to begin.");
    setText("verdictBody", "The calculator needs your list size, the number of emails in the campaign, the click-through and gift-conversion rates, the average gift and what the campaign costs to send and produce.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    ["benchmarkNote", "scenarioBlock", "summaryBlock"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("Email campaign: " + int.format(r.inputs.listSize) + " subscribers \u00d7 " + int.format(r.inputs.emails) +
      " emails = " + int.format(r.sends) + " sends");
    lines.push("Opens: " + int.format(r.opens) + "  (" + pct(r.inputs.openRate, 1) + ", your figure \u2014 M+R publishes no open rate)");
    lines.push("Clicks: " + int.format(r.clicks) + "  (" + pct(r.inputs.clickRate, 2) + " click-through" +
      (r.clickToOpen !== null ? ", " + pct(r.clickToOpen, 1) + " of opens" : "") + ")");
    lines.push("Gifts: " + (r.donors >= 10 ? int.format(Math.round(r.donors)) : r.donors.toFixed(1)) + "  at " + money2.format(r.inputs.avgGift) + "  (response " + r.responseRate.toFixed(3) + "%)");
    lines.push("Raised: " + money0.format(r.gross) + "   Cost: " + money0.format(r.cost) +
      "   Net: " + (r.net >= 0 ? "+" : "\u2212") + money0.format(Math.abs(r.net)));
    lines.push("Cost per dollar raised: " + (r.costPerDollar !== null ? "$" + r.costPerDollar.toFixed(2) : "\u2014"));
    lines.push("Revenue per 1,000 emails: " + money2.format(r.perThousand) + "  (M+R 2026 median $54)");
    lines.push("Revenue per subscriber: " + money2.format(r.perSubscriber) + " from this " + int.format(r.inputs.emails) + "-email campaign  (M+R 2026 median $2.40 a subscriber a year is a whole-year email programme, not a campaign figure)");
    lines.push("Break-even click-through rate: " + (r.beClickRate !== null ? pct(r.beClickRate, 2) : "\u2014") +
      "  (break-even average gift at these gifts: " + (r.beAvgGift !== null ? money2.format(r.beAvgGift) : "\u2014") + ")");
    lines.push("");
    lines.push("Benchmark: M+R Benchmarks 2026 (data year 2025). Calculated at nonprofitcalculators.com/campaign-roi-calculator");
    return lines.join("\n");
  }

  /* --- Chart: money as the click-through rate moves ---------------------- */

  var SVGNS = "http://www.w3.org/2000/svg";
  var lastResult = null;

  function moneyShort(n) {
    var a = Math.abs(n);
    var sign = n < 0 ? "\u2212" : "";
    if (a >= 1e9) return sign + "$" + (a / 1e9).toFixed(a >= 1e10 ? 0 : 1) + "B";
    if (a >= 1e6) return sign + "$" + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
    if (a >= 1e3) return sign + "$" + (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "K";
    return sign + "$" + Math.round(a);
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

  function renderChart(result) {
    var svg = $("campaignChart");
    var plot = $("campaignPlot");
    if (!svg || !plot) return;
    lastResult = result;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tip = $("campaignTip");
    if (tip) tip.hidden = true;

    var trend = result.trend;
    var xLo = result.trendRange.lo;
    var xHi = result.trendRange.hi;
    var peak = Math.max.apply(null, trend.map(function (p) { return p.gross; }));

    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 236 : 268;
    var m = { t: 20, r: narrow ? 58 : 72, b: 42, l: narrow ? 46 : 56 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var top = niceMax(Math.max(peak, result.cost) * 1.08);
    var x = function (ctr) { return m.l + iw * (ctr - xLo) / (xHi - xLo || 1); };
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
    [xLo, (xLo + xHi) / 2, xHi].forEach(function (ctr) {
      g.appendChild(el("text", { x: x(ctr), y: H - 26, "text-anchor": ctr === xLo ? "start" : (ctr === xHi ? "end" : "middle"), "class": "c-tick" }, pct(ctr, 2)));
    });
    g.appendChild(el("text", { x: m.l + iw / 2, y: H - 9, "text-anchor": "middle", "class": "c-tick" }, "click-through rate"));
    svg.appendChild(g);

    /* cost line: horizontal, the money the campaign spends whatever it raises */
    svg.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: y(result.cost), y2: y(result.cost), "class": "c-cac" }));
    svg.appendChild(el("text", { x: m.l + iw - 4, y: y(result.cost) - 7, "text-anchor": "end", "class": "c-cac-label" }, "Cost " + money0.format(result.cost)));

    var d = "";
    trend.forEach(function (p, i) {
      d += (i ? "L" : "M") + x(p.ctr).toFixed(1) + "," + y(p.gross).toFixed(1);
    });
    svg.appendChild(el("path", { d: d, "class": "c-up" }));

    /* your click rate */
    var yourX = x(result.inputs.clickRate);
    svg.appendChild(el("line", { x1: yourX, x2: yourX, y1: m.t, y2: m.t + ih, "class": "c-payback-line" }));
    svg.appendChild(el("circle", { cx: yourX, cy: y(result.gross), r: 4.5, "class": "c-payback-dot" }));
    var anchor = yourX > m.l + iw * 0.7 ? "end" : "start";
    svg.appendChild(el("text", {
      x: yourX + (anchor === "end" ? -7 : 7), y: m.t + 12,
      "text-anchor": anchor, "class": "c-payback-label"
    }, "You " + pct(result.inputs.clickRate, 2)));

    /* break-even click rate where the revenue line crosses the cost line */
    if (result.beClickRate !== null && result.beClickRate >= xLo && result.beClickRate <= xHi) {
      var bx = x(result.beClickRate);
      svg.appendChild(el("line", { x1: bx, x2: bx, y1: y(result.cost), y2: m.t + ih, "class": "c-cac" }));
      svg.appendChild(el("circle", { cx: bx, cy: y(result.cost), r: 3.5, "class": "c-payback-dot" }));
      svg.appendChild(el("text", {
        x: bx + (bx > m.l + iw * 0.7 ? -8 : 8), y: y(result.cost) - 9,
        "text-anchor": bx > m.l + iw * 0.7 ? "end" : "start", "class": "c-cac-label"
      }, "Break-even " + pct(result.beClickRate, 2)));
    }

    trend.forEach(function (p, i) {
      (function (point, k) {
        var hit = el("rect", {
          x: x(point.ctr) - iw / (trend.length - 1) / 2, y: m.t, width: iw / (trend.length - 1), height: ih,
          "class": "c-hit", tabindex: "0"
        });
        hit.setAttribute("aria-label", pct(point.ctr, 2) + " click-through: " + money0.format(point.gross) + " raised, net " + signedMoney(point.net));
        var show = function () { showTip(point, x(point.ctr), y(point.gross), W); };
        hit.addEventListener("mouseenter", show);
        hit.addEventListener("focus", show);
        hit.addEventListener("click", show);
        hit.addEventListener("mouseleave", hideTip);
        hit.addEventListener("blur", hideTip);
        svg.appendChild(hit);
      })(p, i);
    });

    setText("chartRangeSub", pct(xLo, 2) + " to " + pct(xHi, 2) + " click-through. The dashed line is the cost, the green line what the campaign raises at each rate, and the point where they cross is break-even — holding " + pct(result.inputs.giftConv, 1) + " gift conversion and " + money2.format(result.inputs.avgGift) + " a gift.");
  }

  function showTip(point, px, py, W) {
    var tip = $("campaignTip");
    if (!tip) return;
    tip.innerHTML = "<b>" + pct(point.ctr, 2) + " click-through</b>" +
      "<span><i class='k-up'></i>Raised<em>" + money0.format(point.gross) + "</em></span>" +
      "<span><i class='k-now'></i>Cost<em>" + money0.format(lastResult ? lastResult.cost : 0) + "</em></span>" +
      "<span class='d'>Net<em>" + signedMoney(point.net) + "</em></span>";
    tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = px + 14;
    if (left + tw > W) left = px - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, py - 10) + "px";
  }

  function hideTip() {
    var tip = $("campaignTip");
    if (tip) tip.hidden = true;
  }

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var val = $("liveVal"), d = $("liveDelta");
    if (!val) return;
    if (!result.ok) {
      val.textContent = "\u2014";
      if (d) { d.textContent = "enter list and rates"; d.className = "livebar__d"; }
      return;
    }
    val.textContent = signedMoney(result.net);
    if (d) {
      d.textContent = (result.costPerDollar !== null ? "$" + result.costPerDollar.toFixed(2) : "\u2014") + " per $1";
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
    new IntersectionObserver(function (es) { es.forEach(function (e) { formIn = e.isIntersecting; }); sync(); }, { rootMargin: "0px 0px -35% 0px" }).observe(form);
    new IntersectionObserver(function (es) { es.forEach(function (e) { resultsIn = e.isIntersecting; }); sync(); }, { rootMargin: "0px 0px -20% 0px" }).observe(results);
    window.addEventListener("resize", sync);
  }

  /* --- Benchmark comparison note ----------------------------------------- */

  function renderBenchmarkNote(result) {
    var note = $("benchmarkNote");
    if (!note) return;
    note.hidden = false;
    var c = result.comparison;
    function word(ratio) {
      if (Math.abs(ratio - 1) < 0.02) return "level with";
      return ratio.toFixed(2) + "\u00d7 " + (ratio > 1 ? "above" : "below");
    }
    note.innerHTML = "<strong>Against the M+R medians.</strong> Revenue per 1,000 emails is " + money2.format(result.perThousand) +
      " against $54 (" + word(c.perThousand) + "), and the response rate is " + result.responseRate.toFixed(3) +
      "% against 0.05% (" + word(c.response) + "). This " + result.inputs.emails + "-email campaign raises " + money2.format(result.perSubscriber) +
      " per subscriber; M+R's $2.40 a subscriber is a whole-year email programme (50 messages a year, 31 of them fundraising), not a single campaign, so the campaign figure is not turned into a multiple of it. " +
      "Read differently: if this is your December campaign and 37% of online revenue arrives in December (M+R 2026), " + money0.format(result.gross) +
      " would imply about " + money0.format(c.impliedAnnual) + " of annual online revenue at a median programme.";
  }

  function render(result) {
    renderLiveBar(result);
    if (!result.ok) {
      setErrors(result.errors);
      renderEmpty();
      return;
    }
    setErrors({});

    setText("out-net", signedMoney(result.net));

    var delta = $("out-delta");
    if (delta) {
      delta.className = "delta " + (result.net >= 0 ? "delta--good" : "delta--bad");
      delta.innerHTML = "<b>" + (result.costPerDollar !== null ? "$" + result.costPerDollar.toFixed(2) : "\u2014") + "</b>cost per dollar raised";
    }

    setText("out-gross", money0.format(result.gross));
    setText("out-grossLabel", "from " + int.format(result.clicks) + " clicks");
    setText("out-donors", result.donors >= 10 ? int.format(Math.round(result.donors)) : result.donors.toFixed(1));
    setText("out-donorsLabel", "response " + result.responseRate.toFixed(3) + "% of sends");
    setText("out-perThousand", money2.format(result.perThousand));
    setText("out-perThousandLabel", "M+R 2026 median $54");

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

      var funnel = $("funnelBody");
      if (funnel) {
        var rows = [];
        rows.push("<tr><td>Sent</td><td class='r'>" + int.format(result.sends) + "</td><td class='r'>100%</td><td class='r'>" +
          int.format(result.inputs.listSize) + " \u00d7 " + int.format(result.inputs.emails) + "</td></tr>");
        rows.push("<tr><td>Opened</td><td class='r'>" + int.format(result.opens) + "</td><td class='r'>" + pct(result.inputs.openRate, 1) +
          "</td><td class='r'>no benchmark published</td></tr>");
        rows.push("<tr><td>Clicked</td><td class='r'>" + int.format(result.clicks) + "</td><td class='r'>" + pct(result.inputs.clickRate, 2) +
          "</td><td class='r'>M+R median 0.59%</td></tr>");
        rows.push("<tr><td>Gave</td><td class='r'>" + (result.donors >= 10 ? int.format(Math.round(result.donors)) : result.donors.toFixed(1)) +
          "</td><td class='r'>" + result.responseRate.toFixed(3) + "%</td><td class='r'>M+R median 0.05%</td></tr>");
        rows.push("<tr><td><b>Raised</b></td><td class='r'><b>" + money0.format(result.gross) + "</b></td><td class='r'>" +
          money2.format(result.perThousand) + " per 1,000</td><td class='r'>M+R median $54 per 1,000</td></tr>");
        funnel.innerHTML = rows.join("");
      }

      var trendBody = $("trendBody");
      if (trendBody) {
        trendBody.innerHTML = [0.5, 1, 1.5, 2].map(function (mult) {
          var ctr = result.inputs.clickRate * mult;
          var clicks = result.sends * ctr / 100;
          var gross = clicks * result.inputs.giftConv / 100 * result.inputs.avgGift;
          var net = gross - result.cost;
          var tag = mult === 1 ? " <span class='pb-tag'>your input</span>" : "";
          return "<tr><td>" + ctr.toFixed(2) + "%" + tag + "</td><td class='r'>" + int.format(Math.round(clicks)) +
            "</td><td class='r'>" + money0.format(gross) + "</td><td class='r " + (net >= 0 ? "plus" : "minus") + "'>" +
            signedMoney(net) + "</td></tr>";
        }).join("");
      }

      var sum = $("scenarioSum");
      if (sum) {
        sum.innerHTML = "<b>" + money0.format(result.gross) + "</b> raised from " + int.format(result.sends) +
          " emails that cost " + money0.format(result.cost) + ". Break-even needs " +
          (result.giftsNeeded >= 10 ? int.format(Math.round(result.giftsNeeded)) : result.giftsNeeded.toFixed(1)) +
          " gifts, which at " + pct(result.inputs.giftConv, 1) + " of clickers means a click-through rate of " +
          (result.beClickRate !== null ? pct(result.beClickRate, 2) : "\u2014") + ".";
      }

      renderChart(result);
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
      if (!el2) return;
      el2.value = (preset[key] === undefined) ? "" : preset[key];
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
