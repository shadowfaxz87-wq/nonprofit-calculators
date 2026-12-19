/* ==========================================================================
   Document generator — page wiring
   Reads the form, calls GeneratorDoc, writes the preview, gates the export.
   ========================================================================== */

(function () {
  "use strict";

  var Doc = window.GeneratorDoc;
  var Gate = window.NCExports;
  if (!Doc || !Gate) return;

  var CALC_KEY = "nc.calc.donor-retention.v1";
  var startedAt = Date.now();

  var EXAMPLE = {
    org: "Riverbend Food Bank",
    period: "FY2026",
    meeting: "January 2027 board meeting",
    preparer: "Jordan Lee",
    preparerTitle: "Development Director",
    donors: 1200,
    retained: 520,
    newDonors: 480,
    avgGift: 141,
    gifts: 1.6,
    crm: "our donor database"
  };

  var TABS = {
    brief: { tab: "tab-brief", panel: "panel-brief", label: "— board brief", note: "The one-pager that goes in the board pack — headline, what it costs, and what you are asking for." },
    letter: { tab: "tab-letter", panel: "panel-letter", label: "— donor letter", note: "One email, one ask. First gift, a year of silence, or a monthly upgrade." }
  };

  var current = { ok: false, text: "", kind: "brief", scenario: "thanks" };
  var activeTab = "brief";

  function $(id) { return document.getElementById(id); }
  function val(id) { var el = $(id); return el ? el.value : ""; }

  function esc(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  /* --- Inputs ------------------------------------------------------------ */

  function boardInput() {
    return {
      org: val("b-org"), period: val("b-period"), meeting: val("b-meeting"),
      preparer: val("b-preparer"), preparerTitle: val("b-preparerTitle"),
      donors: val("b-donors"), retained: val("b-retained"), newDonors: val("b-newDonors"),
      avgGift: val("b-avgGift"), gifts: val("b-gifts"),
      ask: val("b-ask"), crm: val("b-crm")
    };
  }

  function letterInput() {
    return {
      scenario: val("l-scenario"), org: val("l-org"), donor: val("l-donor"),
      signer: val("l-signer"), signerTitle: val("l-signerTitle"), contact: val("l-contact"),
      link: val("l-link"), gift: val("l-gift"), impact: val("l-impact"),
      monthly: val("l-monthly"), months: val("l-months"),
      receipt: !!($("l-receipt") && $("l-receipt").checked)
    };
  }

  /* --- Preview ----------------------------------------------------------- */

  function paperForBrief(doc) {
    var html = ['<div class="paper__head">'];
    html.push('<p class="paper__org">' + esc(doc.meta[0]) + "</p>");
    html.push('<h2 class="paper__title">' + esc(doc.title) + "</h2>");
    if (doc.meta[1]) html.push('<p class="paper__meta">' + esc(doc.meta[1]) + "</p>");
    html.push("</div>");
    html.push('<div class="paper__body">');

    var section = 0;
    var inList = false;
    doc.blocks.forEach(function (b) {
      if (b.type === "h") {
        if (inList) { html.push("</ol>"); inList = false; }
        section += 1;
        html.push('<h3 class="paper__h"><span class="paper__num">' + section + "</span>" + esc(b.text) + "</h3>");
      } else if (b.type === "p") {
        if (inList) { html.push("</ol>"); inList = false; }
        html.push("<p>" + esc(b.text) + "</p>");
      } else if (b.type === "note") {
        if (inList) { html.push("</ol>"); inList = false; }
        html.push('<p class="paper__note">' + esc(b.text) + "</p>");
      } else if (b.type === "ol") {
        html.push('<ol class="paper__ol">');
        inList = true;
        b.items.forEach(function (item) { html.push("<li>" + esc(item) + "</li>"); });
      }
    });
    if (inList) html.push("</ol>");
    html.push("</div>");
    html.push('<p class="paper__stamp">Draft · ' + esc(doc.askLabel) + "</p>");
    return html.join("");
  }

  /* Anything that still carries the sample charity's web address is marked
     in the draft, so an example donate link or email cannot slip into a
     letter to a real donor unnoticed. */
  var SAMPLE_CHARITY = "riverbendfoodbank.org";
  function sampleMark(escaped) {
    return escaped.replace(/riverbendfoodbank\.org/gi, function (m) {
      return '<mark class="paper__sample">' + m + "</mark>";
    });
  }

  function paperForLetter(doc, markSample) {
    var mark = function (text) { return markSample ? sampleMark(esc(text)) : esc(text); };
    var html = ['<div class="paper__head">'];
    html.push('<p class="paper__org">Subject line</p>');
    html.push('<h2 class="paper__title paper__title--subject">' + mark(doc.subject) + "</h2>");
    html.push("</div>");
    if (markSample) {
      html.push('<p class="paper__warn">This draft still contains the example charity\'s web address (' +
        esc(SAMPLE_CHARITY) + "). Replace the contact line and the donation link with your own before sending.</p>");
    }
    html.push('<div class="paper__body paper__body--letter">');
    doc.blocks.forEach(function (b) {
      if (b.type === "p") html.push("<p>" + mark(b.text) + "</p>");
      else if (b.type === "sign") {
        html.push('<p class="paper__sign">' + b.lines.map(mark).join("<br>") + "</p>");
      }
    });
    html.push("</div>");
    return html.join("");
  }

  function emptyPaper(message) {
    return '<div class="paper__head"><p class="paper__org">Draft</p>' +
      '<h2 class="paper__title">Nothing to write yet.</h2></div>' +
      '<div class="paper__body"><p class="paper__empty">' + esc(message) + "</p></div>";
  }

  function render() {
    var paper = $("docPaper");
    if (!paper) return;

    var doc;
    if (activeTab === "brief") {
      doc = Doc.buildBoardBrief(boardInput());
      if (!doc.ok) {
        current = { ok: false, text: "", kind: "brief", scenario: "thanks" };
        paper.innerHTML = emptyPaper("Enter last year's donors, how many of them gave again, an average gift and a giving frequency to see the brief.");
        updateExportUI();
        return;
      }
      current = { ok: true, text: doc.text, kind: "brief", scenario: "thanks", numbers: doc.numbers };
      paper.innerHTML = paperForBrief(doc);
    } else {
      var letter = letterInput();
      doc = Doc.buildLetter(letter);
      current = { ok: true, text: doc.text, kind: "letter", scenario: doc.scenario };
      var orgChanged = String(letter.org || "").trim().toLowerCase() !== "riverbend food bank";
      var sampleLeft = orgChanged &&
        /riverbendfoodbank\.org/i.test(String(letter.contact || "") + " " + String(letter.link || ""));
      paper.innerHTML = paperForLetter(doc, sampleLeft);
    }
    updateExportUI();
  }

  /* --- Export bar -------------------------------------------------------- */

  function shortDate(iso) {
    var d = new Date(iso + "T00:00:00");
    if (isNaN(d.getTime())) return iso;
    var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return d.getDate() + " " + months[d.getMonth()] + " " + d.getFullYear();
  }

  function updateExportUI() {
    var s = Gate.status();
    var count = $("exportCount");
    if (count) {
      if (s.unlocked) {
        count.textContent = "Unlimited exports · unlocked on this device";
        count.classList.add("is-unlocked");
      } else {
        count.textContent = s.remaining + " of " + s.limit + " free exports left today";
        count.classList.remove("is-unlocked");
      }
    }

    var line = $("unlockLine");
    if (line) {
      if (s.unlocked && s.unlock) {
        line.hidden = false;
        line.innerHTML = "Unlocked on this device on " + esc(shortDate(s.unlock.at)) +
          ". That address is on the monthly note list — to come off it, use the unsubscribe link in any email; this button only clears the unlock here. " +
          '<button type="button" class="linkish" id="forgetDevice">Forget this device</button>';
        var forget = $("forgetDevice");
        if (forget) forget.addEventListener("click", function () {
          Gate.forget();
          updateExportUI();
        });
      } else {
        line.hidden = true;
        line.innerHTML = "";
      }
    }

    ["btnCopy", "btnDownload", "btnPrint"].forEach(function (id) {
      var el = $(id);
      if (el) el.disabled = !current.ok;
    });
  }

  function showGate() {
    var gate = $("gate");
    if (!gate) return;
    gate.hidden = false;
    var email = $("gateEmail");
    if (email) email.focus();
  }

  function flashCopied() {
    var flag = $("copyFlag");
    if (!flag) return;
    flag.classList.add("is-on");
    setTimeout(function () { flag.classList.remove("is-on"); }, 1800);
  }

  function note(text) {
    var el = $("docNote");
    if (el) el.textContent = text;
  }

  function copyText(text) {
    var done = function () { flashCopied(); record(text); };
    var fail = function () {
      note("Your browser would not give the page the clipboard. Use Download .txt instead — it does the same thing and does not use a second export.");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text, done, fail); });
    } else {
      fallback(text, done, fail);
    }
  }

  function fallback(text, done, fail) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    var ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    document.body.removeChild(ta);
    if (ok) done(); else fail();
  }

  function slug(text) {
    return String(text || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 42) || "nonprofit";
  }

  function fileName() {
    var org = current.kind === "brief" ? val("b-org") : val("l-org");
    var d = new Date();
    var stamp = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    var base = current.kind === "brief" ? "board-brief" : "donor-letter-" + current.scenario;
    return base + "-" + slug(org) + "-" + stamp + ".txt";
  }

  function download(text) {
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = fileName();
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  function record(text) {
    Gate.record(text);
    updateExportUI();
  }

  function exportAs(action) {
    if (!current.ok) return;
    var check = Gate.allows(current.text);
    if (!check.ok) { showGate(); return; }

    if (action === "copy") {
      copyText(current.text);
    } else if (action === "download") {
      download(current.text);
      note("Saved as a plain text file. It opens in Word, Google Docs or Pages, and pastes into a board pack without formatting to fight.");
      if (check.counted) record(current.text);
    } else if (action === "print") {
      if (check.counted) record(current.text);
      note("Print dialog opened. Choose “Save as PDF” to keep a copy for the board pack.");
      window.print();
    }
  }

  /* --- Newsletter unlock ------------------------------------------------- */

  function looksLikeEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  }

  /* The same page is served as /board-brief-generator and as
     /board-brief-generator.html; links written here have to work from both. */
  function rel(path) {
    return /\/$/.test(location.pathname) ? "../" + path : path;
  }

  function subscribe(email, done) {
    var nl = (window.NC && window.NC.newsletter) || {};
    if (nl.status !== "connected" || !nl.endpoint) {
      done({ ok: false, error: "not_connected" });
      return;
    }
    fetch(nl.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, elapsed: Date.now() - startedAt, source: location.pathname })
    })
      .then(function (res) {
        return res
          .json()
          .catch(function () {
            return {};
          })
          .then(function (body) {
            done({ ok: res.status === 200 && body && body.ok, error: (body && body.error) || "failed" });
          });
      })
      .catch(function () {
        done({ ok: false, error: "network" });
      });
  }

  function initGate() {
    var form = $("gateForm");
    if (!form) return;

    var nl = (window.NC && window.NC.newsletter) || {};
    var status = $("gateStatus");
    var fine = $("gateFine");
    var submit = $("gateSubmit");

    if (nl.status === "connected" && nl.endpoint && status) {
      status.innerHTML = "<strong>One email address, and the limit is gone.</strong> It goes onto the monthly note list — the address is sent to our email provider, Resend, for that list only — and this browser stops counting exports. One email a month at most, and unsubscribing takes one click in any of them.";
      if (fine) fine.innerHTML = "Only the address is sent — to Resend, for this list alone — see <a href=\"" + rel("privacy.html") + "\">privacy &amp; cookies</a>. If you would rather not subscribe at all, write to <a href=\"mailto:hello@nonprofitcalculators.com\">hello@nonprofitcalculators.com</a> and I will unlock it by hand.";
      if (submit) submit.textContent = "Subscribe and unlock";
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var input = $("gateEmail");
      var err = $("gateErr");
      var email = input ? input.value.trim() : "";

      if (!looksLikeEmail(email)) {
        if (err) { err.hidden = false; err.textContent = "That address does not look complete. Check it and try again."; }
        if (input) input.focus();
        return;
      }
      if (err) { err.hidden = true; err.textContent = ""; }

      subscribe(email, function (result) {
        if (!result || !result.ok) {
          var message = "That did not go through. Try again in a moment";
          if (result && result.error === "unsubscribed_earlier") {
            message = "That address was unsubscribed from an earlier note, so it was left alone. Write to hello@nonprofitcalculators.com to come back";
          } else if (result && result.error === "not_connected") {
            message = "The list is not connected right now. Write to hello@nonprofitcalculators.com and it will be unlocked by hand";
          }
          if (err) { err.hidden = false; err.textContent = message + "."; }
          return;
        }
        Gate.unlock(email);
        var gate = $("gate");
        if (gate) gate.hidden = true;
        updateExportUI();
        note("Unlocked. Copy, download or print as much as you like from this browser. The address is on the monthly note list, and unsubscribing in any email does not take the unlock away.");
      });
    });
  }

  /* --- Load helpers ------------------------------------------------------ */

  function fillBoard(values) {
    var map = {
      "b-org": values.org, "b-period": values.period, "b-meeting": values.meeting,
      "b-preparer": values.preparer, "b-preparerTitle": values.preparerTitle,
      "b-donors": values.donors, "b-retained": values.retained, "b-newDonors": values.newDonors,
      "b-avgGift": values.avgGift, "b-gifts": values.gifts, "b-crm": values.crm
    };
    Object.keys(map).forEach(function (id) {
      var el = $(id);
      if (el && map[id] !== undefined && map[id] !== null && map[id] !== "") el.value = map[id];
    });
    render();
  }

  function readCalc() {
    try {
      var raw = window.localStorage.getItem(CALC_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.donors) return null;
      return parsed;
    } catch (e) { return null; }
  }

  function loadFromCalc(showNote) {
    var saved = readCalc();
    if (!saved) {
      note("There is no saved calculation in this browser yet. Enter your counts above, or run the retention calculator first and the two will stay in step.");
      return false;
    }
    fillBoard({
      donors: saved.donors, retained: saved.retained, newDonors: saved.newDonors,
      avgGift: saved.avgGift, gifts: saved.gifts
    });
    if (showNote) {
      note("Filled from your last calculation in this browser (" + saved.retention.toFixed(1) +
        "% retention). Every field is editable — nothing here is locked to the calculator.");
    }
    return true;
  }

  /* --- Tabs -------------------------------------------------------------- */

  function selectTab(name) {
    if (!TABS[name]) return;
    activeTab = name;
    Object.keys(TABS).forEach(function (key) {
      var conf = TABS[key];
      var tab = $(conf.tab);
      var panel = $(conf.panel);
      var on = key === name;
      if (tab) {
        tab.setAttribute("aria-selected", on ? "true" : "false");
        tab.tabIndex = on ? 0 : -1;
      }
      if (panel) panel.hidden = !on;
    });
    var kind = $("docKind");
    if (kind) kind.textContent = TABS[name].label;
    var noteEl = $("tabNote");
    if (noteEl) noteEl.textContent = TABS[name].note;
    var gate = $("gate");
    if (gate) gate.hidden = true;
    render();
  }

  function initTabs() {
    Object.keys(TABS).forEach(function (key) {
      var tab = $(TABS[key].tab);
      if (!tab) return;
      tab.addEventListener("click", function () { selectTab(key); });
      tab.addEventListener("keydown", function (event) {
        var order = Object.keys(TABS);
        var i = order.indexOf(key);
        if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
          event.preventDefault();
          var next = event.key === "ArrowRight" ? order[(i + 1) % order.length] : order[(i - 1 + order.length) % order.length];
          selectTab(next);
          var el = $(TABS[next].tab);
          if (el) el.focus();
        }
      });
    });
  }

  /* --- Init -------------------------------------------------------------- */

  function init() {
    initTabs();
    initGate();

    var inputs = document.querySelectorAll("#panel-brief input, #panel-brief select, #panel-letter input, #panel-letter select");
    for (var i = 0; i < inputs.length; i++) {
      inputs[i].addEventListener("input", render);
      inputs[i].addEventListener("change", render);
    }

    var copy = $("btnCopy");
    if (copy) copy.addEventListener("click", function () { exportAs("copy"); });
    var dl = $("btnDownload");
    if (dl) dl.addEventListener("click", function () { exportAs("download"); });
    var pr = $("btnPrint");
    if (pr) pr.addEventListener("click", function () { exportAs("print"); });

    var example = $("loadExample");
    if (example) example.addEventListener("click", function () {
      fillBoard(EXAMPLE);
      note("Example numbers loaded — a mid-sized food bank with 1,200 donors. Replace them with yours before anything goes to a board.");
    });

    var fromCalc = $("loadCalc");
    if (fromCalc) fromCalc.addEventListener("click", function () { loadFromCalc(true); });

    if (readCalc()) loadFromCalc(true);

    render();
    updateExportUI();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
