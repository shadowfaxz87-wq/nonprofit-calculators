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
        at: new Date().toISOString().slice(0, 10)
      }));
    } catch (e) { /* private mode: the brief simply falls back to typing */ }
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
    lines.push("Donor lifetime value: " + money0.format(r.ltv || 0) + "  (average annual giving " + money2.format(r.annualValue) + ")");
    lines.push("+5 points of retention, three years: +" + money0.format(r.scenario.deltaRevenue) +
               " on a " + int.format(r.inputs.lastYear) + "-donor base");
    if (r.newRetention) {
      lines.push("First-year retention: " + pct1(r.newRetention.value) + "  (FEP new donors 18.9%)");
    }
    lines.push("");
    lines.push("Benchmarks: FEP Q4 2025, M+R Benchmarks 2026. Calculated at nonprofitcalculators.com/donor-retention-calculator");
    return lines.join("\n");
  }

  function render(result) {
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
    setText("out-ltv", money0.format(result.ltv || 0));

    remember(result);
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
            "<tr><td>Year " + b.year + (b.year === 1 ? " (now)" : "") + "</td>" +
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
    if (copyBtn) copyBtn.addEventListener("click", function () { copySummary(copyBtn); });

    update();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
