/* ==========================================================================
   Nonprofit Calculators — matching gift potential calculator
   Pure functions, no DOM. Loaded by the page and by the test harness.

   No primary source we could open publishes the share of donors whose
   employer matches a gift, or the average match cap, so neither is claimed
   here: the eligible share is a slider the reader sets and the bands are
   ours. The one published figure on the page is the December share of
   online revenue — M+R Benchmarks 2026, 37% in December and 4% on the
   last day of the year — and it is named as the online panel's number.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.MatchingGiftCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var YEAR_END_DEFAULT = 37;   /* M+R Benchmarks 2026: share of 2025 online revenue in December */
  var LAST_DAY_SHARE = 4;      /* M+R Benchmarks 2026: share of annual online revenue on 31 December */
  var MAX_SHARE = 50;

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

  function int(n) {
    return Math.round(n).toLocaleString("en-US");
  }

  function pctLabel(n) {
    var r = Math.round(n * 10) / 10;
    return (r % 1 === 0 ? String(r) : r.toFixed(1)) + "%";
  }

  function ratioLabel(n) {
    var r = Math.round(n * 100) / 100;
    var s;
    if (r % 1 === 0) s = String(r);
    else if ((r * 10) % 1 === 0) s = r.toFixed(1);
    else s = r.toFixed(2);
    return s + ":1";
  }

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  /* --- Tier content ------------------------------------------------------
     The bands are ours, set on the potential match as a share of the
     reader's own individual giving: below 8% modest, 8–20% meaningful,
     20% and above large. No sector rate is implied.                      */

  var TIERS = [
    {
      key: "big",
      tone: "is-high",
      label: "A large add-on to individual giving",
      headline: "Matching gifts could add {potentialMatch} a year — {upliftPct} on top of individual giving.",
      body: "{donors} individual donors at {avgGift} raise {annualGiving} a year. At {eligibleShare} eligible, {eligibleDonors} of them give {eligibleGifts}; with a {ratio} match{capClause} — the matching gifts come to {potentialMatch} a year. {captureClause}{yearEndClause}",
      actions: [
        "<b>Treat the match as a campaign line, not a footnote.</b> {potentialMatch} is {upliftPct} of your individual giving. Put it in the annual-fund goal and give one person the weekly count.",
        "<b>Ask at the point of giving.</b> A match exists only when the donor's employer is asked: put an employer field on every gift form and check the gifts that name a company.",
        "<b>Time the push to December.</b> On your December share, {yearEndUnclaimed} of the {unclaimed} unclaimed arrives in the last month — the same weeks your donors are already being asked."
      ]
    },
    {
      key: "solid",
      tone: "is-high",
      label: "A meaningful add-on",
      headline: "Matching gifts could add {potentialMatch} a year — {upliftPct} on top of individual giving.",
      body: "{donors} individual donors at {avgGift} raise {annualGiving} a year. At {eligibleShare} eligible, {eligibleDonors} of them give {eligibleGifts}; with a {ratio} match{capClause} — the matching gifts come to {potentialMatch} a year. {captureClause}{yearEndClause}",
      actions: [
        "<b>Ask at the point of giving.</b> A match exists only when the donor's employer is asked: put an employer field on every gift form and check the gifts that name a company.",
        "<b>Screen the file once and work the names.</b> {eligibleDonors} of {donors} donors are in scope at {eligibleShare}, each worth {matchPerDonor} in match at your average gift. One screening pass is the cheapest fundraising on this page.",
        "<b>Time the push to December.</b> On your December share, {yearEndUnclaimed} of the {unclaimed} unclaimed arrives in the last month — the same weeks your donors are already being asked."
      ]
    },
    {
      key: "small",
      tone: "is-mid",
      label: "A modest add-on",
      headline: "Matching gifts could add {potentialMatch} a year — {upliftPct} on top of individual giving.",
      body: "{donors} individual donors at {avgGift} raise {annualGiving} a year. At {eligibleShare} eligible, {eligibleDonors} of them give {eligibleGifts}; with a {ratio} match{capClause} — the matching gifts come to {potentialMatch} a year. {captureClause}{yearEndClause}",
      actions: [
        "<b>Check whether the eligible share is really {eligibleShare}.</b> At that share the whole match comes to {potentialMatch} a year, {upliftPct} of individual giving. A screening pass that lifts the share to 20% would multiply it; the chart shows what each share is worth.",
        "<b>Ask at the point of giving.</b> A match exists only when the donor's employer is asked: put an employer field on every gift form and check the gifts that name a company.",
        "<b>Let it ride on the work you already do.</b> Add the match line to your year-end appeal and receipt rather than building a separate campaign; at {upliftPct} it does not justify its own budget."
      ]
    },
    {
      key: "claimed",
      tone: "is-high",
      label: "Every eligible match is claimed",
      headline: "All {potentialMatch} of the eligible match is already claimed.",
      body: "{eligibleDonors} of {donors} donors are eligible at {eligibleShare}, and with a {ratio} match each brings {matchPerDonor} — {potentialMatch} a year against {annualGiving} of individual giving. You report {capturedShare} of it claimed, so nothing eligible is left on the table. The next lever is the eligible share itself: every extra point of eligible donors adds about {perPoint} a year.",
      actions: [
        "<b>Hold the capture rate where it is.</b> {capturedShare} of a {potentialMatch} potential is already being collected; the claim check that got it there is the programme.",
        "<b>Raise the eligible share instead.</b> Every extra point of eligible donors is worth about {perPoint} a year at your average gift; five more points would add {fivePoint}.",
        "<b>Keep the December window.</b> On your December share, {yearEndUnclaimed} of the match arrives in the last month; run the claim check through the window so gifts do not age out of an employer's deadline."
      ]
    },
    {
      key: "none",
      tone: "is-mid",
      label: "No match potential at these numbers",
      headline: "At these numbers there is no matching gift to claim.",
      body: "With {eligibleShare} of {donors} donors eligible at a {avgGift} average gift, {eligibleDonors} donors are in scope. At a {ratio} match against a {matchCap} average cap, the match comes to {potentialMatch}. Check the eligible share and the match terms — both are inputs you set, not sector rates.",
      actions: [
        "<b>Set the eligible share above zero.</b> The slider's starting point is a working assumption, not a benchmark; at 0% no donor is in scope and no match exists.",
        "<b>Check the match ratio and cap.</b> At {ratio} against a {avgGift} average gift, the match per eligible donor is {matchPerDonor}.",
        "<b>Screen your file before assuming there is nothing.</b> No primary source publishes a sector eligibility rate, so your own list is the only measure that counts."
      ]
    }
  ];

  function tierFor(potentialMatch, unclaimed, upliftPct) {
    if (potentialMatch <= 0) return TIERS[4];
    if (unclaimed <= 0) return TIERS[3];
    if (upliftPct >= 20) return TIERS[0];
    if (upliftPct >= 8) return TIERS[1];
    return TIERS[2];
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var donors = toNumber(input.donors);
    var avgGift = toNumber(input.avgGift);
    var eligibleShare = toNumber(input.eligibleShare);
    var matchRatio = toNumber(input.matchRatio);
    var matchCap = toNumber(input.matchCap);
    var capturedShare = toNumber(input.capturedShare);
    var yearEndShare = toNumber(input.yearEndShare);

    if (isNaN(donors) || donors < 1) {
      errors.donors = "Enter your annual individual donor count — at least one.";
    } else if (donors > 10000000) {
      errors.donors = "That is larger than this tool is built for.";
    }
    if (isNaN(avgGift) || avgGift <= 0) {
      errors.avgGift = "Enter the average individual gift in dollars — more than zero.";
    } else if (avgGift > 1000000) {
      errors.avgGift = "That is larger than this tool is built for.";
    }
    if (isNaN(eligibleShare) || eligibleShare < 0 || eligibleShare > MAX_SHARE) {
      errors.eligibleShare = "Set the eligible share between 0% and " + MAX_SHARE + "% of donors.";
    }
    if (isNaN(matchRatio) || matchRatio < 0.25 || matchRatio > 3) {
      errors.matchRatio = "Use a match ratio between 0.25 and 3 dollars matched per dollar given.";
    }
    if (isNaN(matchCap) || matchCap < 1) {
      errors.matchCap = "Enter an average annual cap of at least $1 per donor.";
    }
    if (isNaN(capturedShare) || capturedShare < 0 || capturedShare > 100) {
      errors.capturedShare = "Set the claimed share between 0% and 100%.";
    }
    if (isNaN(yearEndShare) || yearEndShare < 0 || yearEndShare > 100) {
      errors.yearEndShare = "Set the December share between 0% and 100%.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    var annualGiving = donors * avgGift;
    var eligibleDonors = Math.round(donors * eligibleShare / 100);
    var eligibleGifts = eligibleDonors * avgGift;
    var uncappedPerDonor = avgGift * matchRatio;
    var capBites = uncappedPerDonor > matchCap + 1e-9;
    var matchPerDonor = Math.min(uncappedPerDonor, matchCap);
    var potentialMatch = eligibleDonors * matchPerDonor;
    var capturedMatch = potentialMatch * capturedShare / 100;
    var unclaimed = potentialMatch - capturedMatch;
    var upliftPct = annualGiving > 0 ? potentialMatch / annualGiving * 100 : 0;
    /* The unclaimed figure sits beside its own share of individual giving:
       at 50% captured the $13,500 still on the table is 5% of giving, not
       the 10% the whole potential match would add. */
    var unclaimedPct = annualGiving > 0 ? unclaimed / annualGiving * 100 : 0;
    var yearEndUnclaimed = unclaimed * yearEndShare / 100;
    var lastDayUnclaimed = unclaimed * LAST_DAY_SHARE / 100;
    var totalIfClaimed = annualGiving + potentialMatch;
    var perPoint = donors * 0.01 * matchPerDonor;

    var copyMap = {
      donors: int(donors),
      avgGift: money2(avgGift),
      annualGiving: money(annualGiving),
      eligibleShare: pctLabel(eligibleShare),
      eligibleDonors: int(eligibleDonors),
      eligibleGifts: money(eligibleGifts),
      ratio: ratioLabel(matchRatio),
      matchCap: money(matchCap),
      matchPerDonor: money2(matchPerDonor),
      uncappedPerDonor: money2(uncappedPerDonor),
      capClause: capBites
        ? " and a " + money(matchCap) + " average annual cap, each eligible donor brings " + money2(matchPerDonor) + " (the ratio alone would match " + money2(uncappedPerDonor) + ")"
        : " and a " + money(matchCap) + " average annual cap that does not bite at a " + money2(avgGift) + " gift, each eligible donor brings " + money2(matchPerDonor),
      potentialMatch: money(potentialMatch),
      capturedShare: pctLabel(capturedShare),
      capturedMatch: money(capturedMatch),
      unclaimed: money(unclaimed),
      upliftPct: pctLabel(upliftPct),
      unclaimedPct: pctLabel(unclaimedPct),
      yearEndShare: pctLabel(yearEndShare),
      yearEndUnclaimed: money(yearEndUnclaimed),
      lastDayUnclaimed: money(lastDayUnclaimed),
      totalIfClaimed: money(totalIfClaimed),
      perPoint: money(perPoint),
      fivePoint: money(perPoint * 5),
      captureClause: capturedShare <= 0
        ? "None of it is claimed yet."
        : "At " + pctLabel(capturedShare) + " claimed, " + money(capturedMatch) + " is already being collected and " + money(unclaimed) + " is still on the table.",
      yearEndClause: yearEndShare > 0
        ? " If December carries " + pctLabel(yearEndShare) + " of the year's giving, as in the M+R 2026 online panel, " + money(yearEndUnclaimed) + " of the unclaimed match arrives in December."
        : ""
    };

    var tier = tierFor(potentialMatch, unclaimed, upliftPct);

    /* Eligible-share curve for the chart and the sensitivity table. */
    var curveShares = [];
    for (var s = 0; s <= MAX_SHARE; s += 5) curveShares.push(s);
    if (curveShares.indexOf(eligibleShare) === -1) {
      curveShares.push(eligibleShare);
      curveShares.sort(function (a, b) { return a - b; });
    }
    var curve = curveShares.map(function (share) {
      var ed = Math.round(donors * share / 100);
      var pm = ed * matchPerDonor;
      var unc = pm * (1 - capturedShare / 100);
      return {
        share: share,
        shareLabel: pctLabel(share),
        eligibleDonors: ed,
        potential: pm,
        unclaimed: unc,
        upliftPct: annualGiving > 0 ? pm / annualGiving * 100 : 0,
        current: Math.abs(share - eligibleShare) < 1e-9
      };
    });

    /* The sensitivity table: the slider's familiar marks, plus where it is. */
    var tableShares = [5, 10, 15, 20];
    if (tableShares.indexOf(eligibleShare) === -1) tableShares.push(eligibleShare);
    tableShares = tableShares.filter(function (v) { return v <= MAX_SHARE; });
    tableShares.sort(function (a, b) { return a - b; });
    var shareSteps = tableShares.map(function (share) {
      var ed = Math.round(donors * share / 100);
      var pm = ed * matchPerDonor;
      return {
        share: share,
        shareLabel: pctLabel(share),
        eligibleDonors: ed,
        potential: pm,
        unclaimed: pm * (1 - capturedShare / 100),
        upliftPct: annualGiving > 0 ? pm / annualGiving * 100 : 0,
        current: Math.abs(share - eligibleShare) < 1e-9
      };
    });

    /* What each step in capturing the eligible match is worth. */
    var captureShares = [capturedShare, 25, 50, 75, 100];
    var seen = {};
    var captureSteps = [];
    captureShares.forEach(function (c) {
      c = Math.round(c * 10) / 10;
      if (seen[c]) return;
      seen[c] = true;
      var claimed = potentialMatch * c / 100;
      captureSteps.push({
        share: c,
        shareLabel: pctLabel(c),
        claimed: claimed,
        unclaimed: potentialMatch - claimed,
        total: annualGiving + claimed,
        upliftPct: annualGiving > 0 ? claimed / annualGiving * 100 : 0,
        current: Math.abs(c - capturedShare) < 1e-9
      });
    });
    captureSteps.sort(function (a, b) { return a.share - b.share; });

    return {
      ok: true,
      errors: {},
      inputs: {
        donors: donors,
        avgGift: avgGift,
        eligibleShare: eligibleShare,
        matchRatio: matchRatio,
        matchCap: matchCap,
        capturedShare: capturedShare,
        yearEndShare: yearEndShare
      },
      annualGiving: annualGiving,
      eligibleDonors: eligibleDonors,
      eligibleGifts: eligibleGifts,
      uncappedPerDonor: uncappedPerDonor,
      capBites: capBites,
      matchPerDonor: matchPerDonor,
      potentialMatch: potentialMatch,
      capturedMatch: capturedMatch,
      unclaimed: unclaimed,
      upliftPct: upliftPct,
      unclaimedPct: unclaimedPct,
      yearEndUnclaimed: yearEndUnclaimed,
      lastDayUnclaimed: lastDayUnclaimed,
      totalIfClaimed: totalIfClaimed,
      perPoint: perPoint,
      curve: curve,
      shareSteps: shareSteps,
      captureSteps: captureSteps,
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
    TIERS: TIERS,
    YEAR_END_DEFAULT: YEAR_END_DEFAULT,
    LAST_DAY_SHARE: LAST_DAY_SHARE,
    MAX_SHARE: MAX_SHARE,
    compute: compute,
    toNumber: toNumber,
    money: money,
    money2: money2,
    pctLabel: pctLabel,
    ratioLabel: ratioLabel
  };
});
