/* ==========================================================================
   Document engine — board briefs and donor letters
   Pure functions, no DOM. Loaded by the page and by the test harness.

   Every number comes from retention-calc.js, so a brief cannot drift from
   the calculator that produced it. Benchmarks are the same FEP Q4 2025
   figures the rest of the site quotes, and they are named as benchmarks in
   the text rather than presented as the organisation's own history.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(require("./retention-calc.js"));
  } else {
    root.GeneratorDoc = factory(root.RetentionCalc);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (Calc) {
  "use strict";

  var nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

  function num(n) { return nf0.format(Math.round(n)); }
  function money(n) { return "$" + nf0.format(Math.round(n)); }
  /* Three significant figures: $270,720 reads as "about $271,000", and
     $50,324 as "about $50,300" rather than a suspiciously round $50,000. */
  function moneyK(n) {
    if (!isFinite(n) || n === 0) return money(0);
    var step = Math.pow(10, Math.max(0, Math.floor(Math.log(Math.abs(n)) / Math.LN10) - 2));
    return "$" + nf0.format(Math.round(n / step) * step);
  }
  function pct1(n) { return n.toFixed(1) + "%"; }
  function pct0(n) { return Math.round(n) + "%"; }
  function clean(s) { return (s === null || s === undefined) ? "" : String(s).trim(); }
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July",
    "August", "September", "October", "November", "December"];

  function longDate(d) {
    return d.getDate() + " " + MONTHS[d.getMonth()] + " " + d.getFullYear();
  }

  function sentence(s) {
    s = clean(s);
    if (!s) return "";
    if (!/[.!?]$/.test(s)) s += ".";
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* Period labels: "FY2026" -> previous "FY2025", next "FY2027" */
  function shiftYear(label, delta) {
    var text = clean(label);
    var m = text.match(/(\d{4})/);
    if (!m) return delta > 0 ? "next year" : "the previous year";
    var year = String(parseInt(m[1], 10) + delta);
    return text.replace(m[1], year);
  }

  /* --- Numbers ----------------------------------------------------------- */

  function computeNumbers(input) {
    var res = Calc.compute({
      lastYear: input.donors,
      retained: input.retained,
      newDonors: input.newDonors,
      avgGift: input.avgGift,
      giftsPerYear: input.gifts,
      monthlyShare: "",
      priorNewDonors: "",
      priorNewRetained: ""
    });
    if (!res.ok) return { ok: false, errors: res.errors };

    var lapsed = res.inputs.lastYear - res.inputs.retained;
    var ltv = res.ltv === null ? 0 : res.ltv;

    return {
      ok: true,
      retention: res.retention,
      churn: res.churn,
      lifetime: res.lifetime,
      ltv: ltv,
      annualValue: res.annualValue,
      gap: res.fepGap,
      donors: res.inputs.lastYear,
      retained: res.inputs.retained,
      newDonors: res.inputs.newDonors,
      avgGift: res.inputs.avgGift,
      gifts: res.inputs.giftsPerYear,
      lapsed: lapsed,
      foregone: lapsed * ltv,
      recaptured: lapsed * Calc.BENCH.fepRecapture / 100,
      target: Math.min(100, res.retention + Calc.IMPROVEMENT_PP),
      capped: res.scenario.capped,
      delta: res.scenario.deltaRevenue,
      deltaDonors: res.scenario.deltaDonors
    };
  }

  /* --- Board brief ------------------------------------------------------- */

  var FEP = Calc.BENCH.fepOverall;

  var ASKS = {
    target: [
      "Adopt {target} as the retention target for {next}, and hold us to it in every quarterly paper rather than once a year.",
      "Note what the work actually is: an acknowledgement inside 72 hours on every gift, one second-gift ask inside 90 days, and a monthly-giving offer to repeat one-off donors. It comes out of the appeal schedule, not on top of it.",
      "From the next paper, report retention in three bands — first-year, repeat, and monthly — instead of one blended figure, so the board can see where the loss is."
    ],
    note: [
      "Note the figure and what sits behind it: {foregone} of lifetime giving at our current rate, most of it unrecoverable.",
      "Note that we are treating this as a first-year problem rather than an appeal problem. The numbers that move are the ones in the ninety days after a gift.",
      "Expect a different reporting format from the next paper: retention split by first-year, repeat and monthly donors, and the month donors were lost in."
    ],
    plan: [
      "Approve the plan below: a 72-hour acknowledgement rule, a 90-day second-gift path, and a monthly-giving offer to every repeat one-off donor.",
      "Adopt {target} as the target for {next} and review it at the second meeting of the year.",
      "Note the staff time it needs. Both changes come out of the appeal schedule; neither needs a new budget line, and if one does, it will come back to the board as a separate paper."
    ]
  };

  var ASK_LABELS = {
    target: "Approve a retention target",
    note: "Note the figures — no decision today",
    plan: "Approve the retention plan"
  };

  function buildBoardBrief(input) {
    var n = computeNumbers(input);
    if (!n.ok) return { ok: false, errors: n.errors };

    var org = clean(input.org) || "Our organisation";
    var period = clean(input.period) || "this year";
    var prevPeriod = shiftYear(period, -1);
    var nextPeriod = shiftYear(period, +1);
    var meeting = clean(input.meeting);
    var preparer = clean(input.preparer);
    var preparerTitle = clean(input.preparerTitle);
    var crm = clean(input.crm) || "our donor database";
    var askKey = ASKS[input.ask] ? input.ask : "target";
    var date = input.date || longDate(new Date());

    var gapWord = Math.abs(n.gap) < 0.05
      ? "level with the " + FEP + "% average"
      : Math.abs(n.gap).toFixed(1) + " points " + (n.gap > 0 ? "above" : "below") + " the " + FEP + "% average";

    var blocks = [];

    blocks.push({ type: "h", text: "The headline" });

    blocks.push({ type: "p", text:
      "We kept " + pct1(n.retention) + " of our donors this year. Of the " + num(n.donors) +
      " people who gave in " + prevPeriod + ", " + num(n.retained) + " gave again; the other " +
      num(n.lapsed) + " did not, which is " + pct1(n.churn) + " of the file."
    });

    blocks.push({ type: "p", text:
      "That puts us " + gapWord + " in the Fundraising Effectiveness Project's 2025 panel — 15,102 US nonprofits, " +
      "7.8 million donors. The average is a low bar rather than a good one: in the same year, dollars raised across " +
      "the panel rose 5.0% while the number of donors fell 3.6%, the fifth consecutive year of decline. " +
      "Standing level with it means standing still in a pool that is draining."
    });

    blocks.push({ type: "h", text: "What that costs" });

    blocks.push({ type: "p", text:
      "At an average gift of " + money(n.avgGift) + " and " + n.gifts.toFixed(1) + " gifts per donor per year, a donor is " +
      "worth about " + money(n.ltv) + " in lifetime giving at our current rate. Read against that, the " + num(n.lapsed) +
      " donors who did not give again represent up to " + moneyK(n.foregone) + " of lifetime giving that will not appear " +
      "in any future year. It is not a bill that arrives this year; it is the reason a file that holds still shrinks."
    });

    blocks.push({ type: "p", text:
      "Most of that is not recoverable. The panel brought back 3.0% of its lapsed donors in 2025, which on our file is " +
      "about " + num(n.recaptured) + " donors a year — worth doing, and nowhere near enough. The cheaper ground is the first year: " +
      "the same data keeps 18.9% of new donors and 59.3% of repeat donors, and we brought in " + num(n.newDonors) +
      " new donors this year, so our first-year rate decides next year's total far more than any appeal does."
    });

    blocks.push({ type: "h", text: "What this figure does not tell us" });

    blocks.push({ type: "p", text:
      "One blended number hides where the loss happened. In the same 2025 data, donors giving $1–$100 came back at " +
      "31.3% and donors giving $50,000 or more at 69.5%; first-year donors at 18.9% and repeat donors at 59.3%. " +
      "Two organisations with an identical retention rate can have opposite problems, so the first question is which " +
      "band ours is concentrated in."
    });

    blocks.push({ type: "p", text:
      "Before we set a target, the development team will split our own file three ways — first-year or returning, " +
      "gift band, and monthly or one-off — and report that split from the next paper on. Until then the figure on this " +
      "page is a starting point, not a diagnosis."
    });

    blocks.push({ type: "h", text: "What five points would be worth" });

    if (n.capped) {
      blocks.push({ type: "p", text:
        "Five points is more than this file has room for: at " + pct1(n.retention) + " there are only " +
        (100 - n.retention).toFixed(1) + " points left, and the last few are the hardest to hold. The useful target " +
        "here is holding the rate while the file grows, because a high rate on a small base is a different problem " +
        "from a low one on a large base."
      });
    } else {
      blocks.push({ type: "p", text:
        "Holding new-donor numbers, gift size and giving frequency where they are, moving retention from " +
        pct1(n.retention) + " to " + pct1(n.target) + " is worth about " + moneyK(n.delta) + " in additional giving over " +
        "three years, and about " + num(n.deltaDonors) + " more donors still giving in the third year. The projection is " +
        "arithmetic, not a forecast: it assumes the higher rate holds, which it does not do without a change in process."
      });
    }

    blocks.push({ type: "p", text:
      "Five points is small enough to be credible. On most files it is one acknowledgement that lands inside 72 hours " +
      "and one second-gift ask inside 90 days — not a new campaign, and not new spend."
    });

    blocks.push({ type: "h", text: "What we are asking the board to do" });
    blocks.push({ type: "ol", items: ASKS[askKey].map(function (line) {
      return line.replace(/\{target\}/g, pct1(n.target).replace(".0%", "%"))
        .replace(/\{next\}/g, nextPeriod)
        .replace(/\{foregone\}/g, moneyK(n.foregone));
    }) });

    blocks.push({ type: "h", text: "How we will report back" });

    blocks.push({ type: "p", text:
      "The next board paper will show: retention split by first-year, repeat and monthly donors; the month donors were " +
      "lost in; the number of lapsed donors recaptured; and the same FEP benchmark beside each figure for comparison. " +
      "Same source, same definition, so the numbers stay comparable from quarter to quarter."
    });

    blocks.push({ type: "note", text:
      "Counts are from " + crm + " and were entered by the development team on " + date + ". The benchmark is the " +
      "Fundraising Effectiveness Project's Q4 2025 report (data year 2025; 15,102 organisations, 7.8 million donors, " +
      "$13.2B), read at source. The three-year projection holds new donors, gift size and giving frequency flat and is " +
      "not discounted. Draft for internal board use: not audited, and not legal, tax or financial advice."
    });

    var meta = [org + " · " + period];
    var byline = [];
    if (meeting) byline.push("Prepared for the " + meeting);
    if (preparer) byline.push(preparer + (preparerTitle ? ", " + preparerTitle : ""));
    if (byline.length) meta.push(byline.join(" · "));

    return {
      ok: true,
      kind: "brief",
      title: "Donor retention: where we are, and what it costs",
      meta: meta,
      blocks: blocks,
      askLabel: ASK_LABELS[askKey],
      numbers: n,
      text: boardText(blocks, meta)
    };
  }

  function boardText(blocks, meta) {
    var out = ["DONOR RETENTION: WHERE WE ARE, AND WHAT IT COSTS", ""];
    out = out.concat(meta);
    out.push("");
    var section = 0;
    blocks.forEach(function (b) {
      if (b.type === "h") {
        section += 1;
        out.push("");
        out.push(section + ". " + b.text.toUpperCase());
      } else if (b.type === "p" || b.type === "note") {
        out.push(b.text);
        out.push("");
      } else if (b.type === "ol") {
        b.items.forEach(function (item, i) { out.push("  " + (i + 1) + ". " + item); });
        out.push("");
      }
    });
    return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  /* --- Donor letters ----------------------------------------------------- */

  var SCENARIOS = ["thanks", "lapsed", "monthly"];

  function buildLetter(input) {
    var scenario = SCENARIOS.indexOf(input.scenario) >= 0 ? input.scenario : "thanks";
    var org = clean(input.org) || "Our organisation";
    var donor = clean(input.donor) || "friend";
    var signer = clean(input.signer);
    var title = clean(input.signerTitle);
    var contact = clean(input.contact);
    var link = clean(input.link);
    var impact = sentence(input.impact);
    var gift = parseFloat(String(input.gift || "").replace(/[^0-9.]/g, ""));
    var monthly = parseFloat(String(input.monthly || "").replace(/[^0-9.]/g, ""));
    var months = parseInt(String(input.months || "").replace(/[^0-9]/g, ""), 10);

    var hasGift = isFinite(gift) && gift > 0;
    var hasMonthly = isFinite(monthly) && monthly > 0;
    var monthlyAmount = hasMonthly ? money(monthly) : "a monthly gift";
    var annual = hasMonthly ? money(monthly * 12) : "";

    var subject, paras = [], trailing = [];

    if (scenario === "thanks") {
      subject = "Thank you — your first gift to " + org;
      paras.push("Hi " + donor + ",");
      paras.push("Thank you for your first gift to " + org +
        (hasGift ? " — " + money(gift) + " — " : " ") +
        "and for choosing us out of everything you could have supported this month.");
      if (impact) {
        paras.push("Where it goes: " + impact +
          " That is the work your gift joined, and it is unglamorous on purpose — it is the part that happens every week, " +
          "not the part that gets photographed.");
      }
      paras.push("You will hear from me three or four times a year: one story of what the giving did, one number that shows " +
        "whether it worked, and a clear way to stop hearing from us if you would rather. No survey, no gala invitation, " +
        "and no phone call at dinner.");
      var nextStep = hasMonthly
        ? "If you want to do one more thing now, the most useful is " + monthlyAmount + " a month rather than a second one-off gift. " +
          "Regular giving is what lets us commit to an order a month ahead instead of a week. It is not a condition of anything " +
          "above, and one gift is already more than most people ever do."
        : "If you want to do one more thing now, tell one person why you gave. That is worth more to us than a second email " +
          "from you, and it costs you nothing.";
      paras.push(nextStep);
      if (link) paras.push("Your receipt is attached. If you want to give again, or set up a monthly gift, it is one page: " + link);
      paras.push("With thanks,");
    }

    if (scenario === "lapsed") {
      subject = "About a year — and what your giving did";
      paras.push("Hi " + donor + ",");
      paras.push("It has been " + (isFinite(months) && months > 0 ? months + " months" : "a while") + " since your last gift to " +
        org + ", and I am not writing to ask you to explain it. People stop giving for good reasons: money gets tight, " +
        "a cause moves down the list, or the emails stop sounding like they come from a person.");
      paras.push("I am writing because the work you funded is still running, and you should know what it did.");
      if (impact) paras.push("The short version: " + impact);
      if (hasGift) {
        var lapsedAsk = "Your last gift was " + money(gift) + ". If you would like to pick it up again" +
          (link ? ", the simplest way is here: " + link : ", reply to this email and I will send a link that takes one click") + ".";
        if (hasMonthly) {
          lapsedAsk += " If " + monthlyAmount + " a month suits you better than another one-off gift, it helps more than you would think: " +
            "it lets us plan a month ahead instead of a week.";
        }
        paras.push(lapsedAsk);
      } else {
        paras.push("If you would like to pick it up again" +
          (link ? ", the simplest way is here: " + link : ", reply to this email and I will send a one-click link") +
          "." + (hasMonthly ? " " + monthlyAmount + " a month helps more than the same amount once — it lets us plan a month ahead." : ""));
      }
      paras.push("And if it is not a good time, that is a perfectly good answer. Reply with one word and I will take you off " +
        "the list myself, the same day, with no form and no follow-up.");
      paras.push("With thanks for what you gave,");
    }

    if (scenario === "monthly") {
      subject = "Could you make it monthly?";
      paras.push("Hi " + donor + ",");
      paras.push("You have given to " + org + " more than once now, and I notice every one of them. Thank you — repeat donors " +
        "are the reason we can plan past next month.");
      if (impact) paras.push("What it pays for: " + impact);
      paras.push("I am writing to ask for something slightly different: " + monthlyAmount + " a month instead of gifts now and then. " +
        "The reason is unglamorous. One-off gifts arrive in December and after a news story; the work goes out every week of " +
        "the year. Regular gifts are what let us commit to a supplier a month ahead, buy in bulk, and stop spending December " +
        "asking people who already gave in June.");
      if (hasMonthly && annual) {
        paras.push(monthlyAmount + " a month is " + annual + " across the year, in amounts small enough that they arrive without " +
          "a decision each time. If " + monthlyAmount + " is not the right number, a smaller one does the same job — the number " +
          "matters less than the rhythm.");
      }
      paras.push((link ? "Set it up here: " + link + ". " : "") +
        "There is no lock-in: reply to this email and I will cancel it the same day, no questions asked.");
      paras.push("Thank you,");
    }

    var sign = [];
    if (signer) sign.push(signer);
    if (title) sign.push(title + (signer ? ", " + org : " " + org));
    else sign.push(org);
    if (contact) sign.push(contact);

    if (scenario === "thanks" && input.receipt) {
      trailing.push(org + " is a 501(c)(3) public charity (EIN [add your EIN]). No goods or services were provided in exchange " +
        "for this gift. Your gift is tax-deductible to the extent allowed by law.");
    }

    var blocks = paras.map(function (text) { return { type: "p", text: text }; });
    blocks.push({ type: "sign", lines: sign });
    trailing.forEach(function (text) { blocks.push({ type: "p", text: text }); });

    var textLines = ["Subject: " + subject, "", paras.join("\n\n")];
    textLines.push("");
    textLines = textLines.concat(sign);
    if (trailing.length) {
      textLines.push("");
      textLines = textLines.concat(trailing);
    }

    return {
      ok: true,
      kind: "letter",
      scenario: scenario,
      subject: subject,
      blocks: blocks,
      text: textLines.join("\n").trim()
    };
  }

  return {
    buildBoardBrief: buildBoardBrief,
    buildLetter: buildLetter,
    computeNumbers: computeNumbers,
    ASK_LABELS: ASK_LABELS,
    shiftYear: shiftYear
  };
});
