/* ==========================================================================
   Nonprofit Calculators — calculator engine
   Pure functions, no DOM. Loaded by the page and by the test harness.
   Baseline: FEP Q4 2025 (data year 2025) and M+R Benchmarks 2026.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.RetentionCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /* --- Benchmarks: every value here is in benchmarks.json with a URL ------ */
  var BENCH = {
    fepOverall: 43.3,        // FEP Q4 2025, all donors
    fepNew: 18.9,            // FEP Q4 2025, new donors
    fepRepeat: 59.3,         // FEP Q4 2025, repeat donors
    fepRecapture: 3.0,       // FEP Q4 2025
    fepTopBand: 69.5,        // FEP Q4 2025: the highest band ($50K +), the top of the reported range
    mrOverall: 48,           // M+R Benchmarks 2026, online one-time donors
    mrNew: 24,               // M+R Benchmarks 2026
    mrPrior: 66,             // M+R Benchmarks 2026
    mrSustainer12: 71,       // M+R Benchmarks 2026, sustainers active at 12 months
    mrMonthlyShare: 27,      // M+R Benchmarks 2026, share of online revenue
    fepBands: [
      { label: "$1 – $100", value: 31.3 },
      { label: "$101 – $500", value: 49.7 },
      { label: "$501 – $5K", value: 61.7 },
      { label: "$5K – $50K", value: 66.9 },
      { label: "$50K +", value: 69.5 }
    ]
  };

  var IMPROVEMENT_PP = 5;    // the "+5 points" scenario
  var HORIZON = 3;           // years projected

  /* --- Tier content ------------------------------------------------------ */

  var TIERS = [
    {
      key: "far-below",
      max: BENCH.fepOverall - 13,
      tone: "is-low",
      label: "Well below the sector",
      headline: "Most of last year's file did not come back. Check the counting before you rewrite the programme.",
      body: "You are {gapAbs} points under the FEP average of 43.3%, a figure that has sat between 43% and 45% across 15,102 organisations for years. A rate under 30% is possible for a small, young file — but more often it is a measurement problem: duplicate records, gifts credited to a spouse, workplace and DAF gifts that never made it back to the person who chose them.",
      actions: [
        "<b>Recount before you rewrite.</b> Merge duplicate records, credit employer-matched and DAF gifts to the donor, and take one-off event registrations out of the donor file. A file that is 10% duplicates reports a retention rate roughly 10% too low before anything else has changed.",
        "<b>Close the loop inside 72 hours.</b> The first thank-you is the only one that reads as a reply rather than a receipt. Late acknowledgement is the cheapest thing on this page to fix, and the most common reason a first gift stays a first gift.",
        "<b>Ask for one specific second step.</b> Not a newsletter sign-up and a survey and a follow — one action. The sector brings back 18.9% of new donors, so the ones who return are usually the ones who were given an obvious next thing to do."
      ]
    },
    {
      key: "below",
      max: BENCH.fepOverall - 0.5,
      tone: "is-low",
      label: "Below the sector",
      headline: "Behind the average, and most of the gap sits in the first year.",
      body: "At {retention} you are {gapAbs} points under the 43.3% FEP average. The gap is rarely spread evenly: in the same 2025 data, repeat donors came back at 59.3% while first-time donors came back at 18.9%. If your file grows by acquisition, a blended rate below the average usually means new donors are not converting — not that your long-standing donors have left.",
      actions: [
        "<b>Split the number.</b> Report returning and first-year donors separately, every month. A blended rate moves slowly and hides the place people actually stop giving.",
        "<b>Build a 90-day second-gift path.</b> Gift, thank-you, one story of what the gift did, one concrete ask. Donors who give twice inside a year are the ones who become regulars.",
        "<b>Price December acquisition honestly.</b> 37% of online revenue arrives in December, and donors acquired in that noise are the least likely to still be there in March. Count them, then give them a January reason to stay."
      ]
    },
    {
      key: "sector",
      max: BENCH.fepOverall + 5,
      tone: "is-mid",
      label: "At the sector level",
      headline: "You are where the sector is — and the sector is treading water.",
      body: "In 2025 dollars raised rose 5.0% while donor counts fell 3.6%. The growth came from fewer, larger gifts, not from a wider base. Holding a rate of {retention} means standing still in a shrinking pool: that works for a year or two, and then it does not.",
      actions: [
        "<b>Move the target from rate to second-gift conversion.</b> A point of new-donor conversion is worth more than a point of blended retention, because it compounds in every year after.",
        "<b>Find your weakest band.</b> Sector retention runs from 31.3% for donors giving $1–$100 to 69.5% for those giving $50,000 or more. A blended rate is an average of bands most teams have never looked at separately.",
        "<b>Convert repeat one-time donors to monthly.</b> Sustainers are still active at 71% after a year, and monthly giving is 27% of online revenue sector-wide. This is the one channel where retention is designed rather than hoped for."
      ]
    },
    {
      key: "above",
      max: BENCH.fepTopBand,
      tone: "is-high",
      label: "Above the sector",
      headline: "Above the average. The next risk is composition, not the rate.",
      body: "At {retention} you are {gapAbs} points clear of the FEP average. Past this point the blended figure stops telling you much: the same rate can come from a small, loyal file or from a large one carried by a handful of major donors, and those two files need opposite things next.",
      actions: [
        "<b>Check whether the rate is held up by your oldest relationships.</b> If first-year retention sits under the 18.9% FEP figure, the headline number is borrowed and will fall as the file turns over.",
        "<b>Protect the mid-level.</b> Donors giving $501–$5,000 retained at 61.7% in 2025, and they are the group most likely to move up a band with deliberate stewardship.",
        "<b>Put a price on what you are defending.</b> At this rate a donor is worth {ltv} in lifetime value, so 50 lapsed donors cost more than most acquisition campaigns. Price retention work against that number, not against its own budget line."
      ]
    },
    {
      key: "unusually-high",
      max: Infinity,
      tone: "is-high",
      label: "Unusually high — check the definition",
      headline: "A rate this high is outside the reported range. Verify it before you build on it.",
      body: "{retention} is well above anything in the FEP's 2025 data, where even donors giving $50,000 or more returned at 69.5%. For a small, closed or membership-based file that can be real. It is also what a definition error looks like.",
      actions: [
        "<b>Check the denominator.</b> Lapsed donors quietly dropped from the file, a shortened fiscal year, or a switch of CRM all flatter the rate by shrinking last year's base.",
        "<b>Check the numerator.</b> Pledge payments, event registrations, merchandise and grant income counted as individual gifts will all inflate retention — so will counting a reactivated lapsed donor as retained.",
        "<b>Write the definition down.</b> One sentence — donors who gave in FY2025 and again in FY2026, counted once, grants excluded — so next year's number is comparable to this one."
      ]
    }
  ];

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

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  function tierFor(retention) {
    for (var i = 0; i < TIERS.length; i++) {
      if (retention <= TIERS[i].max) return TIERS[i];
    }
    return TIERS[TIERS.length - 1];
  }

  /* --- Scenario ---------------------------------------------------------- */

  function project(base, retentionRate, newPerYear, annualValue, years) {
    var rows = [];
    var donors = base;
    var total = 0;
    for (var y = 1; y <= years; y++) {
      donors = donors * retentionRate + newPerYear;
      var revenue = donors * annualValue;
      rows.push({ year: y, donors: donors, revenue: revenue });
      total += revenue;
    }
    return { rows: rows, total: total, endDonors: donors };
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var lastYear = toNumber(input.lastYear);
    var retained = toNumber(input.retained);
    var newDonors = toNumber(input.newDonors);
    var avgGift = toNumber(input.avgGift);
    var giftsPerYear = toNumber(input.giftsPerYear);
    var monthlyShare = toNumber(input.monthlyShare);
    var priorNewDonors = toNumber(input.priorNewDonors);
    var priorNewRetained = toNumber(input.priorNewRetained);

    if (isNaN(lastYear) || lastYear <= 0) {
      errors.lastYear = "Enter the number of donors who gave last year.";
    } else if (lastYear > 100000000) {
      errors.lastYear = "That is larger than this tool is built for.";
    }

    if (isNaN(retained) || retained < 0) {
      errors.retained = "Enter how many of last year's donors gave again.";
    } else if (!isNaN(lastYear) && retained > lastYear) {
      errors.retained = "Returning donors cannot be more than last year's total.";
    }

    if (isNaN(newDonors) || newDonors < 0) {
      errors.newDonors = "Enter this year's new donors. Use 0 if there were none.";
    }

    if (isNaN(avgGift) || avgGift <= 0) {
      errors.avgGift = "Enter the average single gift in dollars.";
    }

    if (isNaN(giftsPerYear) || giftsPerYear <= 0 || giftsPerYear > 24) {
      errors.giftsPerYear = "Use a number between 0.1 and 24 gifts per donor per year.";
    }

    var hasMonthly = input.monthlyShare !== "" && input.monthlyShare !== null &&
                     input.monthlyShare !== undefined && !isNaN(monthlyShare);
    if (hasMonthly && (monthlyShare < 0 || monthlyShare > 100)) {
      errors.monthlyShare = "Use a share between 0 and 100.";
    }

    var hasPriorNew = !isNaN(priorNewDonors) && priorNewDonors > 0 && !isNaN(priorNewRetained);
    if (hasPriorNew && (priorNewRetained < 0 || priorNewRetained > priorNewDonors)) {
      errors.priorNewRetained = "Returning new donors cannot be more than last year's new donors.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    /* core */
    var retention = retained / lastYear * 100;
    var churn = 100 - retention;
    var lifetime = churn > 0 ? 1 / (churn / 100) : null;
    var annualValue = avgGift * giftsPerYear;
    var ltv = lifetime === null ? null : annualValue * lifetime;
    var donorsThisYear = retained + newDonors;
    var newShare = donorsThisYear > 0 ? newDonors / donorsThisYear * 100 : 0;
    var fepGap = retention - BENCH.fepOverall;
    var mrGap = retention - BENCH.mrOverall;
    var tier = tierFor(retention);

    /* scenario: the next three years start from this year's donor count
       (the donors who gave again plus this year's new donors), so year 1 is
       next year rather than the year that has just closed. */
    var rate = retention / 100;
    var improvedRate = Math.min(rate + IMPROVEMENT_PP / 100, 1);
    var base = project(donorsThisYear, rate, newDonors, annualValue, HORIZON);
    var improved = project(donorsThisYear, improvedRate, newDonors, annualValue, HORIZON);
    var scenario = {
      base: base,
      improved: improved,
      baseDonors: donorsThisYear,
      deltaRevenue: improved.total - base.total,
      deltaDonors: improved.endDonors - base.endDonors,
      capped: rate + IMPROVEMENT_PP / 100 > 1
    };

    /* sustainer mix (derived, assumptions stated on the page) */
    var sustainer = null;
    if (hasMonthly && monthlyShare > 0 && monthlyShare < 100) {
      var x = monthlyShare / 100;
      var impliedOneTime = (retention - x * BENCH.mrSustainer12) / (1 - x);
      sustainer = {
        share: monthlyShare,
        count: Math.round(lastYear * x),
        impliedOneTime: impliedOneTime,
        inconsistent: impliedOneTime < 0,
        impossible: impliedOneTime > 100
      };
    }

    /* new donor retention (optional) */
    var newRetention = null;
    if (hasPriorNew) {
      var nr = priorNewRetained / priorNewDonors * 100;
      newRetention = {
        value: nr,
        gap: nr - BENCH.fepNew,
        donors: priorNewDonors,
        returned: priorNewRetained
      };
    }

    var copyMap = {
      retention: round(retention, 1).toFixed(1) + "%",
      gap: (fepGap >= 0 ? "+" : "−") + Math.abs(fepGap).toFixed(1),
      gapAbs: Math.abs(fepGap).toFixed(1),
      ltv: "$" + Math.round(ltv || 0).toLocaleString("en-US")
    };

    return {
      ok: true,
      errors: {},
      inputs: {
        lastYear: lastYear,
        retained: retained,
        newDonors: newDonors,
        avgGift: avgGift,
        giftsPerYear: giftsPerYear,
        monthlyShare: hasMonthly ? monthlyShare : null,
        priorNewDonors: hasPriorNew ? priorNewDonors : null,
        priorNewRetained: hasPriorNew ? priorNewRetained : null
      },
      retention: retention,
      churn: churn,
      lifetime: lifetime,
      annualValue: annualValue,
      ltv: ltv,
      donorsThisYear: donorsThisYear,
      newShare: newShare,
      fepGap: fepGap,
      mrGap: mrGap,
      tier: {
        key: tier.key,
        label: tier.label,
        tone: tier.tone,
        headline: fill(tier.headline, copyMap),
        body: fill(tier.body, copyMap),
        actions: tier.actions.map(function (a) { return fill(a, copyMap); })
      },
      scenario: scenario,
      sustainer: sustainer,
      newRetention: newRetention
    };
  }

  return {
    BENCH: BENCH,
    TIERS: TIERS,
    IMPROVEMENT_PP: IMPROVEMENT_PP,
    HORIZON: HORIZON,
    compute: compute,
    toNumber: toNumber,
    tierFor: tierFor
  };
});
