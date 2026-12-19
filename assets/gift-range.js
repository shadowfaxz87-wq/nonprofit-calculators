/* ==========================================================================
   Gift range chart calculator — page wiring
   Reads the form, calls GiftRangeCalc.compute(), writes the results.
   Stores nothing: no localStorage key, no query string, no handoff record.
   ========================================================================== */

(function () {
  "use strict";

  var Calc = window.GiftRangeCalc;
  if (!Calc) return;

  var FIELDS = ["goal", "leadShare", "prospectRatio"];

  var PRESETS = {
    base: { goal: 500000, leadShare: 20, prospectRatio: 3 },
    million: { goal: 1000000, leadShare: 15, prospectRatio: 4 },
    lead: { goal: 250000, leadShare: 25, prospectRatio: 3 }
  };

  var intFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  var money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  var money2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  function $(id) { return document.getElementById(id); }
  function setText(id, value) { var el = $(id); if (el) el.textContent = value; }
  function pct1(n) { return (Math.round(n * 10) / 10 % 1 === 0 ? String(Math.round(n * 10) / 10) : (Math.round(n * 10) / 10).toFixed(1)) + "%"; }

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
    setText("out-leadGift", "\u2014");
    var delta = $("out-delta");
    if (delta) { delta.className = "delta"; delta.innerHTML = "<b>\u2014</b>lead share of the goal"; }
    setText("out-donors", "\u2014");
    setText("out-prospects", "\u2014");
    setText("out-bottom", "\u2014");
    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = "Waiting on your numbers"; tierEl.className = "verdict__tier is-mid"; }
    setText("verdictHeadline", "Fill in the goal, the lead share and the prospect ratio to begin.");
    setText("verdictBody", "The calculator needs the campaign goal, the share of it one lead gift should carry, and how many qualified prospects it takes to close one gift.");
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = "";
    ["rangeBlock", "shareBlock", "summaryBlock", "overNote"].forEach(function (id) {
      var el = $(id);
      if (el) el.hidden = true;
    });
  }

  function buildSummary(r) {
    var lines = [];
    lines.push("Gift range chart — " + money0.format(r.inputs.goal) + " campaign goal");
    lines.push("Lead gift: " + pct1(r.leadShareEffective) + " of the goal = " + money0.format(r.leadGift) +
      " · halving ladder, " + r.levels + " levels · prospects per gift " + r.inputs.prospectRatio + ":1");
    if (r.capped) {
      lines.push("Capped at " + Calc.MAX_LEVELS + " levels: a " + pct1(r.inputs.leadShare) + " lead share would need " +
        r.naturalLevels + " levels, so the goal is spread evenly — " + money0.format(r.cappedPerLevel) +
        " a level instead of " + money0.format(r.inputLeadGift) + ".");
    }
    lines.push("");
    r.rows.forEach(function (row) {
      lines.push("  Level " + row.level + ": " + money0.format(row.amount) + " × " + intFmt.format(row.donors) +
        (row.donors === 1 ? " gift" : " gifts") + " = " + money0.format(row.total) +
        " — " + intFmt.format(row.prospects) + " prospects");
    });
    lines.push("");
    lines.push("Totals: " + intFmt.format(r.totalDonors) + " donors · " + intFmt.format(r.totalProspects) +
      " qualified prospects · " + money0.format(r.tiersTotal) + " across " + r.levels + " levels");
    lines.push("Smallest gift: " + money0.format(r.bottomGift) + " · top " + r.topTwoDonors +
      " donors carry " + pct1(r.topTwoPct) + " of the goal");
    if (r.over > 0) {
      lines.push("Rounding the last level to whole dollars takes the ladder " + money0.format(r.over) + " over the goal.");
    } else if (r.gap > 0) {
      lines.push("Rounding the last level to whole dollars leaves the ladder " + money0.format(r.gap) + " short of the goal.");
    }
    lines.push("");
    lines.push("No sector benchmark is used: the lead share and the prospect ratio are the reader's inputs. Calculated at nonprofitcalculators.com/gift-range-chart-calculator");
    return lines.join("\n");
  }

  /* --- Chart: dollars each level is planned to raise ---------------------- */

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
    var svg = $("rangeChart");
    var plot = $("rangePlot");
    if (!svg || !plot) return;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var tip = $("rangeTip");
    if (tip) tip.hidden = true;

    var rows = result.rows;
    var W = Math.max(280, Math.round(plot.clientWidth || 600));
    var narrow = W < 480;
    var H = narrow ? 240 : 272;
    var m = { t: 24, r: narrow ? 16 : 24, b: 34, l: narrow ? 50 : 62 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;

    var maxTotal = 0;
    rows.forEach(function (row) { if (row.total > maxTotal) maxTotal = row.total; });
    var top = niceTop(maxTotal);

    var x = function (i) { return m.l + iw * (i + 0.5) / rows.length; };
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
    rows.forEach(function (row, i) {
      g.appendChild(el("text", { x: x(i), y: H - 10, "text-anchor": "middle", "class": "c-tick" },
        narrow ? "L" + row.level : "Level " + row.level));
    });
    svg.appendChild(g);

    var barW = Math.min(58, iw / rows.length * 0.56);
    rows.forEach(function (row, i) {
      var topY = y(row.total);
      svg.appendChild(el("rect", {
        x: x(i) - barW / 2, y: topY, width: barW, height: Math.max(1.5, y(0) - topY),
        "class": "c-bar" + (i === rows.length - 1 ? " c-bar--last" : "")
      }));
      if (!narrow) {
        svg.appendChild(el("text", { x: x(i), y: topY - 7, "text-anchor": "middle", "class": "c-end c-end--bar" }, moneyShort(row.total)));
      }
    });

    rows.forEach(function (row, i) {
      (function (k, r) {
        var hit = el("rect", {
          x: x(k) - iw / rows.length / 2, y: m.t, width: iw / rows.length, height: ih,
          "class": "c-hit", tabindex: "0"
        });
        hit.setAttribute("aria-label", "Level " + r.level + ": " + money0.format(r.amount) + " per gift, " +
          r.donors + (r.donors === 1 ? " gift" : " gifts") + ", " + r.prospects + " prospects, level total " + money0.format(r.total));
        var show = function () { showTip(r, x(k), y(r.total), W); };
        hit.addEventListener("mouseenter", show);
        hit.addEventListener("focus", show);
        hit.addEventListener("click", show);
        hit.addEventListener("mouseleave", hideTip);
        hit.addEventListener("blur", hideTip);
        svg.appendChild(hit);
      })(i, row);
    });
  }

  function showTip(row, px, py, W) {
    var tip = $("rangeTip");
    if (!tip) return;
    tip.innerHTML = "<b>Level " + row.level + " — " + money0.format(row.amount) + " a gift</b>" +
      "<span><i class='k-up'></i>Gifts needed<em>" + intFmt.format(row.donors) + "</em></span>" +
      "<span><i class='k-now'></i>Qualified prospects<em>" + intFmt.format(row.prospects) + "</em></span>" +
      "<span class='d'>Level total<em>" + money0.format(row.total) + "</em></span>";
    tip.hidden = false;
    var tw = tip.offsetWidth;
    var left = px + 14;
    if (left + tw > W) left = px - tw - 14;
    tip.style.left = Math.max(0, left) + "px";
    tip.style.top = Math.max(0, py - 10) + "px";
  }

  function hideTip() {
    var tip = $("rangeTip");
    if (tip) tip.hidden = true;
  }

  /* --- Live result bar (small screens) ------------------------------------ */

  function renderLiveBar(result) {
    var val = $("liveVal"), d = $("liveDelta");
    if (!val) return;
    if (!result.ok) {
      val.textContent = "\u2014";
      if (d) { d.textContent = "enter the goal and lead share"; d.className = "livebar__d"; }
      return;
    }
    val.textContent = intFmt.format(result.totalDonors) + " donors";
    if (d) {
      d.textContent = intFmt.format(result.totalProspects) + " prospects at " + result.inputs.prospectRatio + ":1";
      d.className = "livebar__d is-up";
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
    /* The short three-field form leaves the results on screen at phone height, so the bar waits until the results take up the lower half of the screen. */
    new IntersectionObserver(function (es) { es.forEach(function (e) { resultsIn = e.isIntersecting; }); sync(); }, { rootMargin: "0px 0px -50% 0px" }).observe(results);
    window.addEventListener("resize", sync);
  }

  function renderOverNote(result) {
    var note = $("overNote");
    if (!note) return;
    var parts = [];
    if (result.over > 0) {
      parts.push("<strong>Rounding to whole dollars.</strong> With whole-dollar gifts the ladder lands " +
        money0.format(result.over) + " over the " + money0.format(result.inputs.goal) + " goal after rounding. Trim the last gift by a dollar or leave it as a cushion.");
    } else if (result.gap > 0) {
      parts.push("<strong>Rounding to whole dollars.</strong> With whole-dollar gifts the ladder lands " +
        money0.format(result.gap) + " short of the " + money0.format(result.inputs.goal) + " goal after rounding. Add a dollar to the last gift or leave the rounding as it is.");
    }
    if (result.capped) {
      parts.push("<strong>Capped at " + Calc.MAX_LEVELS + " levels — spread evenly.</strong> A " + pct1(result.inputs.leadShare) +
        " lead share would need " + result.naturalLevels + " halving levels to close the goal. At the " + Calc.MAX_LEVELS +
        "-level cap the goal is spread across every level — " + money0.format(result.cappedPerLevel) +
        " a level — so the top gift is " + money0.format(result.leadGift) + " (" + pct1(result.leadShareEffective) +
        " of the goal) rather than the " + money0.format(result.inputLeadGift) + " a " + pct1(result.inputs.leadShare) +
        " lead gift would give.");
    }
    if (!parts.length) {
      note.hidden = true;
      note.innerHTML = "";
      return;
    }
    note.hidden = false;
    note.innerHTML = parts.join(" ");
  }

  function render(result) {
    renderLiveBar(result);
    if (!result.ok) {
      setErrors(result.errors);
      renderEmpty();
      return;
    }
    setErrors({});

    setText("out-leadGift", money0.format(result.leadGift));
    var delta = $("out-delta");
    if (delta) {
      delta.className = "delta delta--good";
      delta.innerHTML = "<b>" + pct1(result.leadShareEffective) + "</b>of a " + money0.format(result.inputs.goal) + " goal";
    }
    setText("out-donors", intFmt.format(result.totalDonors));
    setText("out-donorsLabel", "across " + result.levels + " gift levels");
    setText("out-prospects", intFmt.format(result.totalProspects));
    setText("out-prospectsLabel", "at " + result.inputs.prospectRatio + ":1, rounded up per level");
    setText("out-bottom", money0.format(result.bottomGift));
    var span = result.bottomGift > 0 ? result.leadGift / result.bottomGift : 0;
    setText("out-bottomLabel", (Math.round(span * 10) / 10) + "× below the lead gift");

    var tierEl = $("verdictTier");
    if (tierEl) { tierEl.textContent = result.tier.label; tierEl.className = "verdict__tier " + result.tier.tone; }
    setText("verdictHeadline", result.tier.headline);
    setText("verdictBody", result.tier.body);
    var actions = $("verdictActions");
    if (actions) actions.innerHTML = result.tier.actions.map(function (a) { return "<li>" + a + "</li>"; }).join("");

    var block = $("rangeBlock");
    if (block) {
      block.hidden = false;
      var body = $("rangeBody");
      if (body) {
        var html = result.rows.map(function (row) {
          return "<tr><td>Level " + row.level + "</td>" +
            "<td class='r'>" + money0.format(row.amount) + "</td>" +
            "<td class='r'>" + intFmt.format(row.donors) + "</td>" +
            "<td class='r'>" + intFmt.format(row.prospects) + "</td>" +
            "<td class='r'>" + money0.format(row.total) + "</td></tr>";
        });
        html.push("<tr><td><b>Total</b></td><td></td>" +
          "<td class='r'><b>" + intFmt.format(result.totalDonors) + "</b></td>" +
          "<td class='r'><b>" + intFmt.format(result.totalProspects) + "</b></td>" +
          "<td class='r'><b>" + money0.format(result.tiersTotal) + "</b></td></tr>");
        body.innerHTML = html.join("");
      }
      var sum = $("scenarioSum");
      if (sum) {
        sum.innerHTML = "Filling a " + money0.format(result.inputs.goal) + " goal on the halving ladder takes <b>" +
          intFmt.format(result.totalDonors) + " donors</b> and " + intFmt.format(result.totalProspects) +
          " qualified prospects at " + result.inputs.prospectRatio + ":1, across " + result.levels +
          " levels. The top " + result.topTwoDonors + " donors carry " + pct1(result.topTwoPct) +
          " of it, and the smallest gift is " + money0.format(result.bottomGift) + ".";
      }
      renderChart(result);
    }

    renderOverNote(result);

    var shareBlock = $("shareBlock");
    if (shareBlock) {
      shareBlock.hidden = false;
      var shareBody = $("shareBody");
      if (shareBody) {
        shareBody.innerHTML = result.scenarios.map(function (s) {
          var tag = s.current ? " <span class='pb-tag'>your share</span>" : "";
          return "<tr><td>" + s.shareLabel + tag + "</td>" +
            "<td class='r'>" + s.levels + "</td>" +
            "<td class='r'>" + intFmt.format(s.totalDonors) + "</td>" +
            "<td class='r'>" + intFmt.format(s.totalProspects) + "</td>" +
            "<td class='r'>" + money0.format(s.bottomGift) + "</td></tr>";
        }).join("");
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
