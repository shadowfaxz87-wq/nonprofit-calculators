/* ==========================================================================
   Fundraising event ROI calculator — page wiring
   Reads the form, calls EventROICalc.compute(), writes the results.
   Stores nothing: no localStorage key, no query string, no handoff record.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.EventROICalc;
  if (!Calc) return;

  var FIELDS = ["attendees", "ticketPrice", "sponsorship", "otherRevenue",
    "venue", "catering", "production", "materials", "otherDirect",
    "staffHours", "staffRate", "revenueGrowth", "costGrowth"];

  var PRESETS = {
    loaded: {
      attendees: 180, ticketPrice: 150, sponsorship: 12000, otherRevenue: 6000,
      venue: 4500, catering: 9000, production: 3500, materials: 2000, otherDirect: 1500,
      staffHours: 120, staffRate: 35, revenueGrowth: 0, costGrowth: 0
    },
    cash: {
      attendees: 180, ticketPrice: 150, sponsorship: 12000, otherRevenue: 6000,
      venue: 4500, catering: 9000, production: 3500, materials: 2000, otherDirect: 1500,
      staffHours: 0, staffRate: 0, revenueGrowth: 0, costGrowth: 0
    }
  };

  var int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function $(id) { return document.getElementById(id); }
  function pct1(n) { return n.toFixed(1) + "%"; }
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
    setText("out-staff", "\u2014");
    setText("out-beTickets", "\u2014");
    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = "Waiting on your numbers"; tierEl.className = "verdict__tier is-mid"; }
    setText("verdictHeadline", "Fill in the revenue, the costs and the staff hours to begin.");
    setText("verdictBody", "The calculator needs the guests, the ticket price and the other income on one side, and the cash costs together with the staff hours the event took on the other.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    ["ratioNote", "scenarioBlock", "breakEvenBlock", "summaryBlock"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("Fundraising event: " + int.format(r.inputs.attendees) + " guests at " + money2.format(r.inputs.ticketPrice) +
      ", " + money0.format(r.inputs.sponsorship) + " sponsorship, " + money0.format(r.inputs.otherRevenue) + " other revenue");
    lines.push("Gross revenue: " + money0.format(r.gross) + "  (tickets " + money0.format(r.ticketRevenue) + ")");
    lines.push("Cash costs: " + money0.format(r.direct));
    lines.push("Staff time: " + money0.format(r.staffValue) + "  (" + int.format(r.inputs.staffHours) + " hours at " + money2.format(r.inputs.staffRate) + "/hour)");
    lines.push("Net before staff time: " + (r.netCash >= 0 ? "+" : "\u2212") + money0.format(Math.abs(r.netCash)));
    lines.push("Net after staff time: " + (r.net >= 0 ? "+" : "\u2212") + money0.format(Math.abs(r.net)));
    lines.push("Cost per dollar raised: " + (r.costPerDollar !== null ? "$" + r.costPerDollar.toFixed(2) : "\u2014") +
      "  (cash only: " + (r.cashCostPerDollar !== null ? "$" + r.cashCostPerDollar.toFixed(2) : "\u2014") + ")");
    lines.push("Break-even at " + money2.format(r.inputs.ticketPrice) + " a ticket: " +
      (r.beTickets !== null ? Math.ceil(r.beTickets).toLocaleString("en-US") + " tickets" : "\u2014") +
      "  (break-even price at " + int.format(r.inputs.attendees) + " guests: " + (r.bePrice !== null ? money2.format(r.bePrice) : "\u2014") + ")");
    lines.push("Three years on your growth lines: " + signedMoney(r.totals.net) + " cumulative net, " +
      (r.totals.costPerDollar !== null ? "$" + r.totals.costPerDollar.toFixed(2) : "\u2014") + " per dollar raised across the three");
    lines.push("");
    lines.push("No sector benchmark is used: no primary source publishes an event cost ratio. Calculated at nonprofitcalculators.com/event-roi-calculator");
    return lines.join("\n");
  }

  /* --- Chart: net per year, cumulative net over the line ------------------ */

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

  function renderChart(result) {
    var svg = $("eventChart");
    var plot = $("eventPlot");
    if (!svg || !plot) return;
    lastResult = result;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tip = $("eventTip");
    if (tip) tip.hidden = true;

    var rows = result.rows;
    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 236 : 268;
    var m = { t: 22, r: narrow ? 64 : 78, b: 30, l: narrow ? 48 : 58 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;

    var values = [0];
    rows.forEach(function (row) { values.push(row.net, row.cumulative); });
    var hi0 = Math.max.apply(null, values);
    var lo0 = Math.min.apply(null, values);
    var span = (hi0 - lo0) || Math.abs(hi0) || 1;
    var hi = hi0 + span * 0.10;
    var lo = lo0 < 0 ? lo0 - span * 0.10 : 0;

    var x = function (i) { return m.l + iw * (i + 0.5) / rows.length; };
    var y = function (v) { return m.t + ih - ih * (v - lo) / (hi - lo); };

    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);

    var g = el("g", { "class": "c-grid" });
    for (var t = 0; t <= 4; t++) {
      var v = lo + (hi - lo) * t / 4;
      var yy = Math.round(y(v)) + 0.5;
      g.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: yy, y2: yy, "class": "c-line" }));
      g.appendChild(el("text", { x: m.l - 8, y: yy + 4, "text-anchor": "end", "class": "c-tick" }, moneyShort(v)));
    }
    var zeroY = Math.round(y(0)) + 0.5;
    g.appendChild(el("line", { x1: m.l, x2: m.l + iw, y1: zeroY, y2: zeroY, "class": "c-base" }));
    rows.forEach(function (row, i) {
      g.appendChild(el("text", { x: x(i), y: H - 8, "text-anchor": "middle", "class": "c-tick" }, "Year " + row.year));
    });
    svg.appendChild(g);

    var barW = Math.min(56, iw / rows.length * 0.44);
    rows.forEach(function (row, i) {
      var top = Math.min(y(row.net), zeroY);
      var bottom = Math.max(y(row.net), zeroY);
      svg.appendChild(el("rect", {
        x: x(i) - barW / 2, y: top, width: barW, height: Math.max(1.5, bottom - top),
        "class": row.net >= 0 ? "c-bar" : "c-bar c-bar--neg"
      }));
    });

    var d = "";
    rows.forEach(function (row, i) {
      d += (i ? "L" : "M") + x(i).toFixed(1) + "," + y(row.cumulative).toFixed(1);
    });
    svg.appendChild(el("path", { d: d, "class": "c-up" }));
    rows.forEach(function (row, i) {
      svg.appendChild(el("circle", { cx: x(i), cy: y(row.cumulative), r: 3.5, "class": "c-dot-up" }));
    });

    var last = rows[rows.length - 1];
    svg.appendChild(el("text", { x: x(rows.length - 1) + barW / 2 + 10, y: y(last.cumulative) + 4, "class": "c-end c-end--up" }, signedMoney(last.cumulative)));
    svg.appendChild(el("text", { x: x(rows.length - 1) + barW / 2 + 10, y: y(last.cumulative) + 18, "class": "c-end-sub" }, "cumulative"));

    rows.forEach(function (row, i) {
      (function (k, r) {
        var hit = el("rect", {
          x: x(k) - iw / rows.length / 2, y: m.t, width: iw / rows.length, height: ih,
          "class": "c-hit", tabindex: "0"
        });
        hit.setAttribute("aria-label", "Year " + r.year + ": revenue " + money0.format(r.revenue) + ", cost " + money0.format(r.cost) +
          ", net " + signedMoney(r.net) + ", cumulative " + signedMoney(r.cumulative));
        var show = function () { showTip(r, x(k), y(r.cumulative), W); };
        hit.addEventListener("mouseenter", show);
        hit.addEventListener("focus", show);
        hit.addEventListener("click", show);
        hit.addEventListener("mouseleave", hideTip);
        hit.addEventListener("blur", hideTip);
        svg.appendChild(hit);
      })(i, row);
    });

    setText("chartGrowthSubInline", growthLabel(result));
  }

  function growthLabel(r) {
    var rev = r.inputs.revenueGrowth;
    var cost = r.inputs.costGrowth;
    if (rev === 0 && cost === 0) return "flat revenue and flat costs";
    return "revenue " + (rev > 0 ? "+" : "") + rev + "% a year, costs " + (cost > 0 ? "+" : "") + cost + "% a year";
  }

  function showTip(row, px, py, W) {
    var tip = $("eventTip");
    if (!tip) return;
    tip.innerHTML = "<b>Year " + row.year + "</b>" +
      "<span><i class='k-up'></i>Net after staff<em>" + signedMoney(row.net) + "</em></span>" +
      "<span><i class='k-now'></i>Revenue<em>" + money0.format(row.revenue) + "</em></span>" +
      "<span><i class='k-now'></i>Total cost<em>" + money0.format(row.cost) + "</em></span>" +
      "<span class='d'>Cumulative net<em>" + signedMoney(row.cumulative) + "</em></span>";
    tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = px + 14;
    if (left + tw > W) left = px - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, py - 10) + "px";
  }

  function hideTip() {
    var tip = $("eventTip");
    if (tip) tip.hidden = true;
  }

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var val = $("liveVal"), d = $("liveDelta");
    if (!val) return;
    if (!result.ok) {
      val.textContent = "\u2014";
      if (d) { d.textContent = "enter the event numbers"; d.className = "livebar__d"; }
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

  function renderRatioNote(result) {
    var note = $("ratioNote");
    if (!note) return;
    note.hidden = false;
    var total = result.costPerDollar;
    var cash = result.cashCostPerDollar;
    note.innerHTML = "<strong>Two cost ratios, one event.</strong> On cash alone the event spends " + (cash !== null ? "$" + cash.toFixed(2) : "\u2014") +
      " to raise a dollar; with staff time at " + int.format(result.inputs.staffHours) + " hours \u00d7 " + money2.format(result.inputs.staffRate) +
      " it spends " + (total !== null ? "$" + total.toFixed(2) : "\u2014") + ". The gap is " + money0.format(result.staffValue) +
      ". No primary source publishes a benchmark for either ratio, so this page compares you only with your own numbers.";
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
    setText("out-staff", money0.format(result.staffValue));
    setText("out-beTickets", result.beTickets !== null ? int.format(Math.ceil(result.beTickets)) : "\u2014");
    setText("out-beTicketsLabel",
      result.beTickets !== null
        ? "at " + money2.format(result.inputs.ticketPrice) + " a ticket · you have " + int.format(result.inputs.attendees)
        : "set a ticket price to see this");
    setText("out-netCash", signedMoney(result.netCash));
    setText("out-netCashLabel", "before " + money0.format(result.staffValue) + " of staff time");

    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = result.tier.label; tierEl.className = "verdict__tier " + result.tier.tone; }
    setText("verdictHeadline", result.tier.headline);
    setText("verdictBody", result.tier.body);
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = result.tier.actions.map(function (a) { return "<li>" + a + "</li>"; }).join("");

    renderRatioNote(result);

    var scenario = $("scenarioBlock");
    if (scenario) {
      scenario.hidden = false;
      var body = $("eventBody");
      if (body) {
        var rows = result.rows.map(function (row) {
          return "<tr><td>Year " + row.year + "</td>" +
            "<td class='r'>" + money0.format(row.revenue) + "</td>" +
            "<td class='r'>" + money0.format(row.cost) + "</td>" +
            "<td class='r " + (row.net >= 0 ? "plus" : "minus") + "'>" + signedMoney(row.net) + "</td>" +
            "<td class='r " + (row.cumulative >= 0 ? "plus" : "minus") + "'>" + signedMoney(row.cumulative) + "</td></tr>";
        });
        rows.push("<tr><td><b>Three years</b></td>" +
          "<td class='r'><b>" + money0.format(result.totals.revenue) + "</b></td>" +
          "<td class='r'><b>" + money0.format(result.totals.cost) + "</b></td>" +
          "<td class='r " + (result.totals.net >= 0 ? "plus" : "minus") + "'><b>" + signedMoney(result.totals.net) + "</b></td>" +
          "<td class='r'>" + (result.totals.costPerDollar !== null ? "$" + result.totals.costPerDollar.toFixed(2) : "\u2014") + " per $1</td></tr>");
        body.innerHTML = rows.join("");
      }

      var sum = $("scenarioSum");
      if (sum) {
        sum.innerHTML = "Repeating the event on " + growthLabel(result) + ", three years come to <b>" +
          signedMoney(result.totals.net) + "</b> of net after staff time, on " + money0.format(result.totals.revenue) +
          " raised and " + money0.format(result.totals.cost) + " spent" +
          (result.totals.costPerDollar !== null ? " — " + "$" + result.totals.costPerDollar.toFixed(2) + " per dollar across the three" : "") + ".";
      }
      renderChart(result);
    }

    var beBlock = $("breakEvenBlock");
    if (beBlock) {
      beBlock.hidden = false;
      var beBody = $("breakEvenBody");
      if (beBody) {
        beBody.innerHTML = result.priceSteps.map(function (step) {
          var tag = step.multiple === 1 ? " <span class='pb-tag'>your price</span>" : "";
          var tickets = step.tickets === null ? "\u2014" : int.format(Math.ceil(step.tickets));
          var ticketsCash = step.ticketsCash === null ? "\u2014" : int.format(Math.ceil(step.ticketsCash));
          var vsYou = step.tickets === null ? "\u2014" : (step.tickets > result.inputs.attendees
            ? "+" + int.format(Math.ceil(step.tickets - result.inputs.attendees)) + " more"
            : "covered");
          return "<tr><td>" + money2.format(step.price) + tag + "</td><td class='r'>" + ticketsCash +
            "</td><td class='r'>" + tickets + "</td><td class='r'>" + vsYou + "</td></tr>";
        }).join("");
      }
      setText("bePriceNote", result.bePrice !== null
        ? "Or hold attendance at " + int.format(result.inputs.attendees) + " guests and the price has to be " + money2.format(result.bePrice) + " a ticket."
        : "Break-even price needs a guest count above zero.");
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
