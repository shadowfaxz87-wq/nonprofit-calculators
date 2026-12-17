/* ==========================================================================
   Nonprofit Calculators — monthly giving switch calculator
   Pure functions, no DOM. Loaded by the page and by the test harness.
   Benchmarks: M+R Benchmarks 2026 and FEP Q4 2025 (data year 2025) only.
   Everything below is quoted in work/side-project/benchmarks.json.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MonthlyGivingCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /* --- Benchmarks: every value here is in benchmarks.json with a URL ------ */
  var BENCH = {
    mrMonthlyShare: 27,       // M+R 2026: monthly giving share of online revenue, 2025
    mrMonthlyShareSmall: 22,  // M+R 2026: organisations under $1M
    mrMonthlyShareXL: 37,     // M+R 2026: organisations over $10M
    mrSustainerStop2mo: 10,   // M+R 2026: stop giving within two months of setting up
    mrSustainer7mo: 81,       // M+R 2026: still giving at 7 months
    mrSustainer12mo: 71,      // M+R 2026: still active after a full year
    mrOneTimeRetention: 48,   // M+R 2026: online one-time donors, overall
    mrNewRetention: 24,       // M+R 2026: online new donors
    mrPriorRetention: 66,     // M+R 2026: online prior donors
    mrOneTimeAnnual: 183,     // M+R 2026: annual revenue per one-time online donor
    mrOneTimeGifts: 1.3,      // M+R 2026: gifts per one-time online donor per year
    mrMonthlyRevenueYoy: 12,  // M+R 2026: monthly revenue growth 2025
    mrOneTimeRevenueYoy: 17,  // M+R 2026: one-time revenue growth 2025
    fepOverall: 43.3,         // FEP Q4 2025: all donors
    fepNew: 18.9,             // FEP Q4 2025: new donors
    fepRepeat: 59.3,          // FEP Q4 2025: repeat donors
    fepRecapture: 3.0,        // FEP Q4 2025: lapsed donors who returned
    fepDollarsYoy: 5.0,       // FEP Q4 2025: change in dollars raised
    fepDonorsYoy: -3.6        // FEP Q4 2025: change in number of donors
  };

  var HORIZON = 3;

  /* --- Sustainer survival curve -------------------------------------------
     Anchors are the published M+R Benchmarks 2026 points:
       0 months 100%, 2 months 90% (10% stop within two months),
       7 months 81%, 12 months 71%.
     Months 24 and 36 are derived, not published: M+R says "a little more
     than half" are active after two full years, which is close to applying
     the 12-month rate again (71% x 71% = 50.41%), and we apply it once more
     for month 36 (35.79%). The page labels these as derived.               */
  var SURVIVAL_ANCHORS = [
    { month: 0, value: 1.0 },
    { month: 2, value: 1 - BENCH.mrSustainerStop2mo / 100 },
    { month: 7, value: BENCH.mrSustainer7mo / 100 },
    { month: 12, value: BENCH.mrSustainer12mo / 100 },
    { month: 24, value: Math.pow(BENCH.mrSustainer12mo / 100, 2) },
    { month: 36, value: Math.pow(BENCH.mrSustainer12mo / 100, 3) }
  ];

  function survivalAt(month) {
    var a = SURVIVAL_ANCHORS;
    if (month <= a[0].month) return a[0].value;
    for (var i = 1; i < a.length; i++) {
      if (month <= a[i].month) {
        var lo = a[i - 1], hi = a[i];
        var t = (month - lo.month) / (hi.month - lo.month);
        return lo.value + (hi.value - lo.value) * t;
      }
    }
    return a[a.length - 1].value;
  }

  /* Expected monthly payments a new sustainer makes in year y (1-based):
     the sum of the survival probability at each month of that year.
     Month 0 is the sign-up payment — the card is charged when the donor
     says yes, and the month-0 anchor is 100% because nobody has lapsed yet.
     So year 1 is months 0–11, year 2 is months 12–23, and so on: twelve
     payment dates a year, the first of them taken in full.               */
  function paymentsInYear(year) {
    var total = 0;
    var first = (year - 1) * 12;
    for (var m = first; m < first + 12; m++) total += survivalAt(m);
    return total;
  }

  var YEAR_PAYMENTS = (function () {
    var out = [];
    for (var y = 1; y <= HORIZON; y++) out.push(paymentsInYear(y));
    return out;
  })();

  var SURVIVAL = {
    s12: survivalAt(12),
    s24: survivalAt(24),
    s36: survivalAt(36)
  };

  /* --- Helpers ----------------------------------------------------------- */

  function toNumber(value) {
    if (value === null || value === undefined) return NaN;
    if (typeof value === "number") return value;
    var cleaned = String(value).replace(/[,\s$%]/g, "").trim();
    if (cleaned === "") return NaN;
    var n = Number(cleaned);
    return isFinite(n) ? n : NaN;
  }

  function round(n, places) {
    var f = Math.pow(10, places || 0);
    return Math.round((n + Number.EPSILON) * f) / f;
  }

  function money(n) {
    return "$" + Math.round(n).toLocaleString("en-US");
  }

  function money2(n) {
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  /* --- Tier content ------------------------------------------------------
     The bands are ours, not M+R's: a reading aid set at the break-even
     monthly gift, shown on the page as "our bands".                        */

  var TIERS = [
    {
      key: "strong",
      tone: "is-high",
      label: "Comfortably above break-even",
      headline: "At {monthly} a month, a donor who switches is worth {ratio}× the break-even point.",
      body: "For every donor who says yes, three years of monthly gifts — on the sector's reported survival curve — come to {monthly3}, against {oneTime3} if they stayed a one-time donor. At a {convPct}% conversion rate across {oneTime} donors, that is {net3} in net additional giving over three years, or {netPer} per donor who switches.",
      actions: [
        "<b>Ask the donors who already give twice.</b> Repeat donors returned at 59.3% in the FEP's 2025 panel. A donor who has given more than once has already shown the habit a monthly ask depends on.",
        "<b>Make the ask specific.</b> “Could you make it {monthly} a month?” reads as a concrete next step; a generic “give monthly” button asks the donor to choose the amount, the date and the reason at once.",
        "<b>Watch the first two months.</b> 10% of new sustainers stop within two months, and 81% are still giving at seven. A thank-you and a first update inside that window are worth more than another appeal later."
      ]
    },
    {
      key: "positive",
      tone: "is-high",
      label: "Above break-even",
      headline: "Monthly giving wins, though the margin rests on holding the renewal.",
      body: "Three years of {monthly} a month comes to {monthly3} per donor who switches, against {oneTime3} on the one-time path — a net {netPer} each, or {net3} across the cohort. The break-even monthly gift is {breakeven}, so a {monthly} ask leaves room of {ratio}×, not a cushion to ignore.",
      actions: [
        "<b>Protect the renewal, not just the sign-up.</b> The gain above rests on the sector's 71% twelve-month survival. If your monthly file loses more than 29% in its first year, the advantage narrows quickly.",
        "<b>Invite repeat one-time donors first.</b> They returned at 59.3% in the FEP panel; a donor who gave once and stopped is a much harder monthly ask.",
        "<b>Set the ask above the break-even line.</b> Anything under {breakeven} a month earns less over three years than leaving the donor on one-time giving."
      ]
    },
    {
      key: "even",
      tone: "is-mid",
      label: "Around break-even",
      headline: "At {monthly} a month this is roughly a wash — the rate does the work, not the gift.",
      body: "Three years of monthly gifts comes to {monthly3} per donor, against {oneTime3} for a one-time donor who keeps giving at the rate you entered; the difference is {netPer} per donor. The break-even gift is {breakeven}. At this level the case for monthly giving is not the arithmetic of a single donor but the reliability of the income.",
      actions: [
        "<b>Lift the ask or the conversion — not both.</b> A gift a quarter higher, or a conversion rate a few points better, moves the result more than another reminder email.",
        "<b>Use the monthly ask on repeat donors.</b> The FEP panel retained 59.3% of repeat donors; a monthly gift from them starts from a stronger habit than one from a first-time donor.",
        "<b>Count the non-financial value honestly.</b> Predictable income has a planning value the three-year sum misses — but do not dress up a break-even gift as a return."
      ]
    },
    {
      key: "below",
      tone: "is-low",
      label: "Below break-even",
      headline: "At {monthly} a month, switching loses money against a one-time donor.",
      body: "Over three years a monthly donor at {monthly} gives {monthly3} on the sector's survival curve, against {oneTime3} for a donor who stays one-time at the retention you entered. The break-even gift is {breakeven} a month. Across {converted} donors switching at {convPct}%, the gap is {net3}.",
      actions: [
        "<b>Raise the monthly amount to at least {breakeven}.</b> Below that line, three years of monthly gifts do not repay the one-time giving they replace.",
        "<b>Check the conversion assumption.</b> {convPct}% of one-time donors switching is optimistic for most files; the calculator is only as kind as that number.",
        "<b>Fix the first two months.</b> 10% of sustainers stop within two months. Send the welcome and the first update before the second payment is due."
      ]
    },
    {
      key: "zero",
      tone: "is-mid",
      label: "No donors switching",
      headline: "No one is switching yet, so the comparison is the whole file.",
      body: "Every donor stays on the one-time path: {stayTotal3} over three years across {oneTime} donors at {retention}% annual retention and {oneTimeAnnual} a year each. The break-even monthly gift is {breakeven} — the amount at which a monthly gift matches that path over three years.",
      actions: [
        "<b>Start with the donors who gave more than once.</b> Repeat donors returned at 59.3% in the FEP's 2025 panel — they are the likeliest to accept a monthly ask.",
        "<b>Offer one amount, not a menu.</b> A specific monthly figure tied to something concrete is easier to answer than a slider of amounts.",
        "<b>Decide what a monthly gift is worth to you before you ask.</b> The break-even figure above is the floor: an ask below it loses money against the one-time donor it replaces."
      ]
    }
  ];

  function tierFor(converted, ratio) {
    if (converted <= 0) return TIERS[TIERS.length - 1];
    if (ratio >= 1.5) return TIERS[0];
    if (ratio > 1.05) return TIERS[1];
    if (ratio >= 0.95) return TIERS[2];
    return TIERS[3];
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var oneTime = toNumber(input.oneTime);
    var annualOneTime = toNumber(input.annualOneTime);
    var convertPct = toNumber(input.convertPct);
    var monthlyGift = toNumber(input.monthlyGift);
    var oneTimeRetention = toNumber(input.oneTimeRetention);

    if (isNaN(oneTime) || oneTime <= 0) {
      errors.oneTime = "Enter the number of one-time donors you would invite.";
    } else if (oneTime > 100000000) {
      errors.oneTime = "That is larger than this tool is built for.";
    }

    if (isNaN(annualOneTime) || annualOneTime <= 0) {
      errors.annualOneTime = "Enter the average annual giving from one one-time donor.";
    }

    if (isNaN(convertPct) || convertPct < 0 || convertPct > 100) {
      errors.convertPct = "Use a share between 0 and 100.";
    }

    if (isNaN(monthlyGift) || monthlyGift <= 0) {
      errors.monthlyGift = "Enter the average monthly gift in dollars.";
    }

    if (isNaN(oneTimeRetention) || oneTimeRetention < 0 || oneTimeRetention > 100) {
      errors.oneTimeRetention = "Use a retention rate between 0 and 100.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    var r = oneTimeRetention / 100;
    var c = convertPct / 100;
    var converted = oneTime * c;

    var pay = [YEAR_PAYMENTS[0], YEAR_PAYMENTS[1], YEAR_PAYMENTS[2]];
    var totalPayments = pay[0] + pay[1] + pay[2];

    var oneTimeYear = [annualOneTime, annualOneTime * r, annualOneTime * r * r];
    var monthlyYear = [monthlyGift * pay[0], monthlyGift * pay[1], monthlyGift * pay[2]];
    var netYear = [
      monthlyYear[0] - oneTimeYear[0],
      monthlyYear[1] - oneTimeYear[1],
      monthlyYear[2] - oneTimeYear[2]
    ];

    var oneTime3 = annualOneTime * (1 + r + r * r);
    var monthly3 = monthlyGift * totalPayments;
    var netPer3 = monthly3 - oneTime3;

    var rows = [];
    for (var y = 0; y < HORIZON; y++) {
      rows.push({
        year: y + 1,
        stay: converted * oneTimeYear[y],
        monthly: converted * monthlyYear[y],
        net: converted * netYear[y]
      });
    }
    var stayTotal3 = converted * oneTime3;
    var monthlyTotal3 = converted * monthly3;
    var net3 = converted * netPer3;
    var cohortStayTotal3 = oneTime * oneTime3;
    var cohortSwitchTotal3 = monthlyTotal3 + (oneTime - converted) * oneTime3;

    var breakeven = oneTime3 / totalPayments;
    var ratio = monthlyGift / breakeven;

    var cohortTotal3 = monthlyTotal3 + (oneTime - converted) * oneTime3;
    var monthlyShare = cohortTotal3 > 0 ? monthlyTotal3 / cohortTotal3 * 100 : 0;

    var sustainers = {
      s12: converted * SURVIVAL.s12,
      s24: converted * SURVIVAL.s24,
      s36: converted * SURVIVAL.s36,
      one12: converted * r,
      one24: converted * r * r,
      one36: converted * r * r * r
    };

    var tier = tierFor(converted, ratio);
    var copyMap = {
      oneTime: Math.round(oneTime).toLocaleString("en-US"),
      oneTimeAnnual: money(annualOneTime),
      convPct: convertPct.toFixed(convertPct % 1 === 0 ? 0 : 1),
      converted: Math.round(converted).toLocaleString("en-US"),
      monthly: money(monthlyGift),
      retention: oneTimeRetention.toFixed(oneTimeRetention % 1 === 0 ? 0 : 1),
      monthly3: money(monthly3),
      oneTime3: money(oneTime3),
      netPer: (netPer3 >= 0 ? "+" : "−") + money(Math.abs(netPer3)),
      net3: (net3 >= 0 ? "+" : "−") + money(Math.abs(net3)),
      net1: (converted * netYear[0] >= 0 ? "+" : "−") + money(Math.abs(converted * netYear[0])),
      breakeven: money2(breakeven),
      ratio: ratio.toFixed(2),
      stayTotal3: money(cohortStayTotal3),
      share: monthlyShare.toFixed(1)
    };

    return {
      ok: true,
      errors: {},
      inputs: {
        oneTime: oneTime,
        annualOneTime: annualOneTime,
        convertPct: convertPct,
        monthlyGift: monthlyGift,
        oneTimeRetention: oneTimeRetention
      },
      converted: converted,
      oneTimeRetention: oneTimeRetention,
      payments: pay,
      totalPayments: totalPayments,
      oneTimeYear: oneTimeYear,
      monthlyYear: monthlyYear,
      netYear: netYear,
      rows: rows,
      stayTotal3: stayTotal3,
      monthlyTotal3: monthlyTotal3,
      net3: net3,
      netPer3: netPer3,
      net1: converted * netYear[0],
      cohortStayTotal3: cohortStayTotal3,
      cohortSwitchTotal3: cohortSwitchTotal3,
      oneTime3: oneTime3,
      monthly3: monthly3,
      breakeven: breakeven,
      ratio: ratio,
      monthlyShare: monthlyShare,
      sustainers: sustainers,
      survival: {
        s12: SURVIVAL.s12 * 100,
        s24: SURVIVAL.s24 * 100,
        s36: SURVIVAL.s36 * 100,
        one12: r * 100,
        one24: r * r * 100,
        one36: r * r * r * 100
      },
      tier: {
        key: tier.key,
        label: tier.label,
        tone: tier.tone,
        headline: fill(tier.headline, copyMap),
        body: fill(tier.body, copyMap),
        actions: tier.actions.map(function (a) { return fill(a, copyMap); })
      }
    };
  }

  return {
    BENCH: BENCH,
    TIERS: TIERS,
    HORIZON: HORIZON,
    SURVIVAL_ANCHORS: SURVIVAL_ANCHORS,
    YEAR_PAYMENTS: YEAR_PAYMENTS,
    survivalAt: survivalAt,
    compute: compute,
    toNumber: toNumber
  };
});
