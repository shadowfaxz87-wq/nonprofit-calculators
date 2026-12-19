/* ==========================================================================
   Nonprofit Calculators — gift range chart calculator
   Pure functions, no DOM. Loaded by the page and by the test harness.

   The halving ladder is a planning convention, not a measured benchmark:
   no primary source we could open publishes a lead-gift share or a
   prospects-per-gift ratio, so neither is quoted here. Every figure comes
   from the reader's own goal, lead share and ratio; the bands are ours.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GiftRangeCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var MAX_LEVELS = 8;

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

  function timesLabel(n) {
    var r = Math.round(n * 10) / 10;
    return (r % 1 === 0 ? String(r) : r.toFixed(1)) + "×";
  }

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  /* --- The halving ladder ------------------------------------------------
     Lead gift = goal × lead share.
     Level i asks for lead gift ÷ 2^(i−1) and needs 2^(i−1) gifts, so every
     full level carries the same total as the lead gift. The number of
     levels is ceil(100 ÷ lead share), capped at eight. When the cap bites
     (a lead share under 12.5% would need more than eight levels), eight
     lead-gift levels would leave part of the goal unfunded, so the
     leftover is spread evenly across the levels instead of landing on the
     last rung: every level carries goal ÷ 8 and the top gift is raised to
     that share. The last level closes whatever remains after rounding: it
     needs ceil(remaining ÷ half-step gift) gifts, and its gift amount is
     remaining ÷ gifts so the ladder lands on the goal. Amounts are rounded
     to whole dollars, so every row multiplies out.                         */

  function buildLadder(goal, sharePct, ratio) {
    var share = sharePct / 100;
    var inputLeadGift = Math.max(1, Math.round(goal * share));
    var natural = Math.max(2, Math.ceil(100 / sharePct - 1e-6));
    var levels = Math.min(MAX_LEVELS, natural);
    var capped = natural > MAX_LEVELS;
    var perLevel = capped ? goal / levels : inputLeadGift;
    var rows = [];
    var raised = 0;
    for (var i = 1; i <= levels; i++) {
      var amount = Math.max(1, Math.round(perLevel / Math.pow(2, i - 1)));
      var donors;
      if (i === levels) {
        var remaining = goal - raised;
        donors = Math.max(0, Math.ceil(remaining / amount - 1e-9));
        if (donors === 0 && rows.length > 0) break;
        amount = Math.max(1, Math.round(remaining / donors));
      } else {
        donors = Math.pow(2, i - 1);
      }
      var total = amount * donors;
      raised += total;
      rows.push({
        level: i,
        amount: amount,
        donors: donors,
        prospects: Math.ceil(donors * ratio - 1e-9),
        total: total
      });
    }
    var totalDonors = 0;
    var totalProspects = 0;
    rows.forEach(function (r) { totalDonors += r.donors; totalProspects += r.prospects; });
    return {
      leadGift: rows.length ? rows[0].amount : inputLeadGift,
      inputLeadGift: inputLeadGift,
      perLevel: perLevel,
      capped: capped,
      natural: natural,
      levels: rows.length,
      rows: rows,
      totalDonors: totalDonors,
      totalProspects: totalProspects,
      tiersTotal: raised
    };
  }

  function naturalLevels(sharePct) {
    return Math.max(2, Math.ceil(100 / sharePct - 1e-6));
  }

  /* --- Tier content ------------------------------------------------------
     The bands are ours. They are set on how much of the goal rests on the
     lead gift — a reading of the reader's own ladder, not a sector rate.    */

  var TIERS = [
    {
      key: "heavy",
      tone: "is-low",
      label: "One gift carries the plan",
      headline: "One gift of {leadGift} is {leadShare} of the goal. If it slips, the ladder has no second rung.",
      body: "The halving ladder still balances: {levels} levels each carry about {leadGift}, and {totalDonors} donors would fund the goal. But the top {topTwoDonors} donors alone carry {topTwoPct} of it. A chart this top-heavy is one prospect's decision written as a plan — so treat the lead gift as the campaign's first milestone, not its assumption.",
      actions: [
        "<b>Do not count the goal as committed until the lead gift is signed.</b> {leadGift} is {leadShare} of the goal; every other level together asks for {restGoal}. Until that one conversation closes, the rest of the chart is a waiting list.",
        "<b>Put the top {topTwoDonors} asks in person.</b> They carry {topTwoPct} of the goal between them, so they need the executive director, a board member and a written case — not a mailing.",
        "<b>Keep a lower rung ready.</b> If the prospect offers {halfLead} instead of {leadGift}, the ladder has to be rebuilt at a lower lead share; the table below shows what a five-point move does to the donors and prospects."
      ]
    },
    {
      key: "topheavy",
      tone: "is-mid",
      label: "Top-heavy ladder",
      headline: "The lead gift carries {leadShare} of the goal, and the levels below have to match it.",
      body: "One gift of {leadGift} opens the chart, two gifts of {secondGift} match it, and {levels} levels in all bring the ladder to {tiersTotal} against a {goal} goal{overClause}. The top {topTwoDonors} donors alone carry {topTwoPct} of the goal, and the last level needs {bottomDonors} gifts at {bottomGift} — {bottomProspects} qualified prospects at {ratio}.",
      actions: [
        "<b>Start at the top.</b> No level below can close a {leadShare} lead gift. Put the {topTwoDonors} donors who carry {topTwoPct} of the goal in front of a named solicitor before anyone works the middle levels.",
        "<b>Give every level the same total.</b> Each level is planned to raise about {leadGift} — {tierEachPct} of the goal. A level that misses hands its gap to the levels below, which need twice as many prospects for every step down.",
        "<b>Recruit for the bottom early.</b> The last level alone needs {bottomDonors} donors — {bottomProspects} qualified prospects at {ratio}. That list is built months before the ask, not the week after."
      ]
    },
    {
      key: "balanced",
      tone: "is-high",
      label: "A balanced ladder",
      headline: "The lead gift carries {leadShare} of the goal and the levels below match it dollar for dollar.",
      body: "One gift of {leadGift} opens the chart, two gifts of {secondGift} match it, and {levels} levels in all bring the ladder to {tiersTotal} against a {goal} goal{overClause}. It asks {totalDonors} donors and {totalProspects} qualified prospects at {ratio}, with the smallest gift at {bottomGift}. The top {topTwoDonors} donors carry {topTwoPct} of the goal.",
      actions: [
        "<b>Build the table from the top down.</b> Close the lead gift and its two matching gifts first — {topTwoDonors} donors carrying {topTwoPct} of the goal — before the levels below are worked.",
        "<b>Give each level its own owner.</b> {levels} levels each carry about {leadGift}; a level with no name against it is the one that comes up short.",
        "<b>Count prospects, not hope.</b> At {ratio} the chart needs {totalProspects} qualified prospects, with {bottomProspects} of them behind the {bottomDonors} gifts at {bottomGift}."
      ]
    },
    {
      key: "long",
      tone: "is-mid",
      label: "A long ladder",
      headline: "A {leadShare} lead gift leaves {levels} levels and {totalProspects} prospects to find.",
      body: "The chart starts at {leadGift} and halves down to {bottomGift}. Each level still carries about the same total, so the last level alone needs {bottomDonors} donors — {bottomProspects} qualified prospects at {ratio}, and {totalProspects} across the ladder{overClause}.",
      actions: [
        "<b>Decide whether {leadShare} is really the lead share.</b> At that share the last level alone needs {bottomDonors} donors ({bottomProspects} prospects at {ratio}). A larger lead gift shortens the ladder more than any other change.",
        "<b>Budget for volume.</b> {totalDonors} donors and {totalProspects} qualified prospects is a direct-marketing programme, not a major-gift list — say so before choosing the channel and the spend.",
        "<b>Run the table below before fixing the goal.</b> Moving the lead share by five points changes how many levels and prospects the ladder takes."
      ]
    }
  ];

  function tierFor(sharePct) {
    if (sharePct >= 35) return TIERS[0];
    if (sharePct >= 25) return TIERS[1];
    if (sharePct >= 15) return TIERS[2];
    return TIERS[3];
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var goal = toNumber(input.goal);
    var leadShare = toNumber(input.leadShare);
    var prospectRatio = toNumber(input.prospectRatio);

    if (isNaN(goal) || goal < 100) {
      errors.goal = "Enter the campaign goal in dollars — at least $100.";
    } else if (goal > 1000000000) {
      errors.goal = "That is larger than this tool is built for.";
    }
    if (isNaN(leadShare) || leadShare < 5 || leadShare > 50) {
      errors.leadShare = "Use a lead-gift share between 5% and 50% of the goal.";
    }
    if (isNaN(prospectRatio) || prospectRatio < 0.5 || prospectRatio > 20) {
      errors.prospectRatio = "Use a prospects-per-gift ratio between 0.5 and 20.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    var ladder = buildLadder(goal, leadShare, prospectRatio);
    var rows = ladder.rows;
    var levels = ladder.levels;
    var leadGift = ladder.leadGift;
    var leadShareEffective = goal > 0 ? leadGift / goal * 100 : 0;
    var tiersTotal = ladder.tiersTotal;
    var over = Math.max(0, tiersTotal - goal);
    if (over < 0.5) over = 0;
    var gap = Math.max(0, goal - tiersTotal);
    if (gap < 0.5) gap = 0;

    var first = rows[0];
    var second = rows[1] || { amount: 0, donors: 0, total: 0 };
    var last = rows[rows.length - 1];
    var topTwoDonors = first.donors + second.donors;
    var topTwoPct = goal > 0 ? (first.total + second.total) / goal * 100 : 0;
    var span = last.amount > 0 ? leadGift / last.amount : 0;
    var natural = ladder.natural;
    var capped = ladder.capped;

    var copyMap = {
      goal: money(goal),
      leadGift: money(leadGift),
      leadShare: pctLabel(leadShareEffective),
      restGoal: money(Math.max(0, goal - leadGift)),
      halfLead: money(leadGift / 2),
      secondGift: money(second.amount),
      bottomGift: money(last.amount),
      bottomDonors: int(last.donors),
      bottomProspects: int(last.prospects),
      levels: String(levels),
      totalDonors: int(ladder.totalDonors),
      totalProspects: int(ladder.totalProspects),
      topTwoDonors: String(topTwoDonors),
      topTwoPct: pctLabel(topTwoPct),
      ratio: ratioLabel(prospectRatio),
      tiersTotal: money(tiersTotal),
      overClause: over > 0 ? ", " + money(over) + " over the goal after rounding" : (gap > 0 ? ", " + money(gap) + " short of the goal after rounding" : ""),
      tierEachPct: pctLabel(goal > 0 ? leadGift / goal * 100 : 0)
    };

    var tier = tierFor(leadShareEffective);

    /* Sensitivity: the lead share five points either side, inside the bounds. */
    var stepsSeen = {};
    var scenarios = [];
    [leadShare - 5, leadShare, leadShare + 5].forEach(function (s) {
      if (s < 5 || s > 50) return;
      s = Math.round(s * 10) / 10;
      if (stepsSeen[s]) return;
      stepsSeen[s] = true;
      var alt = buildLadder(goal, s, prospectRatio);
      scenarios.push({
        share: s,
        shareLabel: pctLabel(s),
        current: s === Math.round(leadShare * 10) / 10,
        levels: alt.levels,
        totalDonors: alt.totalDonors,
        totalProspects: alt.totalProspects,
        bottomGift: alt.rows[alt.rows.length - 1].amount,
        tiersTotal: alt.tiersTotal
      });
    });

    return {
      ok: true,
      errors: {},
      inputs: {
        goal: goal,
        leadShare: leadShare,
        prospectRatio: prospectRatio
      },
      leadGift: leadGift,
      inputLeadGift: ladder.inputLeadGift,
      leadShareEffective: leadShareEffective,
      cappedPerLevel: ladder.perLevel,
      levels: levels,
      rows: rows,
      totalDonors: ladder.totalDonors,
      totalProspects: ladder.totalProspects,
      tiersTotal: tiersTotal,
      over: over,
      gap: gap,
      topTwoDonors: topTwoDonors,
      topTwoPct: topTwoPct,
      secondGift: second.amount,
      bottomGift: last.amount,
      bottomDonors: last.donors,
      bottomProspects: last.prospects,
      span: span,
      capped: capped,
      naturalLevels: natural,
      scenarios: scenarios,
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
    MAX_LEVELS: MAX_LEVELS,
    compute: compute,
    buildLadder: buildLadder,
    toNumber: toNumber,
    money: money,
    money2: money2,
    pctLabel: pctLabel,
    ratioLabel: ratioLabel
  };
});
