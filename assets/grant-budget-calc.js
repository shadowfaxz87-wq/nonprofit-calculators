/* ==========================================================================
   Nonprofit Calculators — grant budget & indirect cost calculator
   Pure functions, no DOM. Loaded by the page and by the test harness.

   The only published figures on the page are the federal ones, read at
   eCFR: the de minimis indirect rate of up to 15% of modified total direct
   costs (2 CFR 200.414(f)), the MTDC definition and its $50,000 per-subaward
   ceiling (2 CFR 200.1), and the cost-sharing rule that unrecovered indirect
   costs may count as cost share only with the funder's prior approval
   (2 CFR 200.306(c)). Fringe rate, the other direct-cost lines and the
   funder's match requirement are reader inputs, not benchmarks.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.GrantBudgetCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DE_MINIMIS = 15;        /* 2 CFR 200.414(f): de minimis rate, up to 15% of MTDC */
  var SUBAWARD_CAP = 50000;   /* 2 CFR 200.1: only the first $50,000 of each subaward is in MTDC */
  var MAX_RATE = 60;          /* slider ceiling on the chart; the input allows up to 100 */

  /* --- Helpers ----------------------------------------------------------- */

  function toNumber(value) {
    if (value === null || value === undefined) return NaN;
    if (typeof value === "number") return value;
    var cleaned = String(value).replace(/[,\s$%]/g, "").trim();
    if (cleaned === "") return NaN;
    var n = Number(cleaned);
    return isFinite(n) ? n : NaN;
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

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  var BASES = {
    mtdc: {
      key: "mtdc",
      label: "Modified total direct costs (MTDC)",
      short: "MTDC",
      note: "Federal base: salaries, fringe, supplies, services, travel and the first $50,000 of each subaward. Equipment, participant support, rental costs and any subaward above $50,000 are left out."
    },
    tdc: {
      key: "tdc",
      label: "Total direct costs",
      short: "total direct costs",
      note: "No exclusions: the rate is charged on every direct cost, equipment and subawards included. Some foundations and state funders allow this; the federal government does not."
    },
    personnel: {
      key: "personnel",
      label: "Personnel costs only (salaries and fringe)",
      short: "personnel costs",
      note: "The narrowest base, usually imposed by a funder that will not pay for anything but people. It recovers the least and leaves the rest on the table."
    }
  };

  /* --- Tier content ------------------------------------------------------
     Bands are ours. The first one is a rule, not a band: a budget whose
     documented cost share is below the funder's requirement does not meet
     the funder's requirement, whatever the arithmetic looks like.        */

  var TIERS = [
    {
      key: "short",
      tone: "is-low",
      label: "The match is short",
      headline: "The budget is {totalCost}, but the documented match is {gap} short of the {requiredMatch} the funder asks for.",
      body: "{directCosts} of direct costs plus {indirect} of indirect at {rate} of {baseName} make {totalCost}. Against a match requirement of {matchPct} of {matchBaseName}, that budget needs {requiredMatch} in cost share; you can document {documented}. The request to the funder would be {request}. With {documented} documented, the same requirement supports a project of at most {supportedTotal} — {cutNeeded} smaller than this one.",
      actions: [
        "<b>Decide which side moves.</b> Either document {gap} more cost share — cash from the board, in-kind space, volunteer time at a documented rate (2 CFR 200.306) — or cut {cutNeeded} from the budget so the documented match covers the requirement.",
        "<b>Check the requirement's base before cutting.</b> The match is computed here on {matchBaseName}. Read the notice of funding opportunity: some funders ask for a share of the request, some a share of the total project cost, and the difference on this budget is {requiredMatch} against {requiredMatchAlt}.",
        "<b>Ask about unrecovered indirect.</b> If the funder allows it (2 CFR 200.306(c) requires prior approval), the indirect your rate would have earned on the cost-shared costs — about {unrecoveredIndirect} at {rate} — can count toward the match instead of new cash."
      ]
    },
    {
      key: "no-indirect",
      tone: "is-mid",
      label: "No indirect cost is charged",
      headline: "The budget recovers no indirect cost — {foregone} at the de minimis rate is being donated with the grant.",
      body: "{directCosts} of direct costs and no indirect cost make {totalCost}, with {request} requested and the {matchPct} match requirement met by {documented}. The de minimis rate is {deMinimis} of MTDC, which on this budget is {deMinimisDollars}. Charging it is a decision the funder must accept, not a favour the organisation owes.",
      actions: [
        "<b>Charge the de minimis rate unless a funder forbids it.</b> 2 CFR 200.414(f) lets a recipient elect up to {deMinimis} of MTDC without documenting a rate, and says a federal agency or pass-through may not require a lower one. That is {deMinimisDollars} on this budget.",
        "<b>Price what the grant actually uses.</b> Rent, finance, HR and the executive director's time are not free; leaving them out of every budget is how a programme becomes quietly subsidised by the organisation.",
        "<b>Say it in the narrative.</b> A line that reads “indirect costs requested at the 15% de minimis rate” is understood by every federal reviewer and by most foundation programme officers."
      ]
    },
    {
      key: "above",
      tone: "is-mid",
      label: "Above the federal de minimis rate",
      headline: "At {rate} of {baseName} the indirect line is {indirect} — more than the 15% de minimis would recover, so it needs a documented basis.",
      body: "{directCosts} of direct costs plus {indirect} of indirect make {totalCost}. The de minimis rate is {deMinimis} of MTDC, which would recover {deMinimisDollars} on this budget; anything above that is allowed only with a negotiated rate agreement or the funder's own written policy, and {above} of the line is above it.",
      actions: [
        "<b>Name the basis in the budget notes.</b> A negotiated indirect cost rate agreement, a funder policy that allows the higher rate, or a cost allocation plan. Without one, a reviewer will strike the difference and read the rest of the budget more closely.",
        "<b>Offer the de minimis rate instead.</b> At {deMinimis} of MTDC the indirect line would be {deMinimisDollars}, {above} less, and the budget would need no justification at all.",
        "<b>Check what the notice says.</b> Many foundations cap indirect at 10% or 15% of direct costs regardless of a federal agreement; the lower of the two rules is the one that applies."
      ]
    },
    {
      key: "balanced",
      tone: "is-high",
      label: "The budget balances",
      headline: "A {totalCost} project, {request} requested, and the match requirement met.",
      body: "{directCosts} of direct costs plus {indirect} of indirect at {rate} of {baseName} make {totalCost}. The funder's {matchPct} requirement comes to {requiredMatch} and you can document {documented}, so the request is {request} — {funderShare} of the project. Indirect is {indirectShare} of the total, which is what the funder's reviewers will compare with their own policy.",
      actions: [
        "<b>Send the summary table with the budget.</b> One table with the direct lines, the base the indirect is charged on and the match on its own line answers the three questions a programme officer asks first.",
        "<b>Keep the worksheet behind the indirect line.</b> Whatever the base, the budget notes have to show which direct lines the rate was charged on, so a reviewer or an auditor can rebuild {indirect} without asking you.",
        "<b>Check the match ceiling before you promise it.</b> Your documented {documented} supports a project of up to {supportedTotal} at this requirement; at {totalCost} you are inside it, but a larger award would need more match, not just a larger request."
      ]
    }
  ];

  function tierFor(r) {
    if (r.gap > 0.005) return TIERS[0];
    if (r.indirect <= 0.005 && r.baseAmount > 0) return TIERS[1];
    /* Above the de minimis means either a rate above 15% or a line larger
       than 15% of MTDC would yield — 15% charged on total direct costs is
       the second case even though the rate itself is not over the line.   */
    if (r.indirectRate > DE_MINIMIS + 1e-9 || r.indirect > r.deMinimisDollars + 0.005) return TIERS[2];
    return TIERS[3];
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var salaries = toNumber(input.salaries);
    var fringeRate = toNumber(input.fringeRate);
    var supplies = toNumber(input.supplies);
    var travel = toNumber(input.travel);
    var services = toNumber(input.services);
    var equipment = toNumber(input.equipment);
    var participant = toNumber(input.participant);
    var rental = toNumber(input.rental);
    var subaward = toNumber(input.subaward);
    var indirectRate = toNumber(input.indirectRate);
    var matchPct = toNumber(input.matchPct);
    var documented = toNumber(input.documentedMatch);
    var base = String(input.base || "mtdc");
    var matchMode = String(input.matchMode || "request");

    if (!BASES[base]) base = "mtdc";
    if (matchMode !== "request" && matchMode !== "total") matchMode = "request";

    function line(value, key, label) {
      if (isNaN(value) || value < 0) {
        errors[key] = "Enter " + label + " as zero or more dollars.";
      } else if (value > 100000000) {
        errors[key] = "That is larger than this tool is built for.";
      }
    }

    line(salaries, "salaries", "salaries charged to the grant");
    line(supplies, "supplies", "supplies and materials");
    line(travel, "travel", "travel");
    line(services, "services", "contracted services");
    line(equipment, "equipment", "equipment");
    line(participant, "participant", "participant support costs");
    line(rental, "rental", "rental and facilities costs");
    line(subaward, "subaward", "subawards");
    line(documented, "documentedMatch", "the match you can document");

    if (isNaN(fringeRate) || fringeRate < 0 || fringeRate > 100) {
      errors.fringeRate = "Set the fringe rate between 0% and 100% of salaries.";
    }
    if (isNaN(indirectRate) || indirectRate < 0 || indirectRate > 100) {
      errors.indirectRate = "Set the indirect rate between 0% and 100%.";
    }
    if (isNaN(matchPct) || matchPct < 0 || matchPct > 500) {
      errors.matchPct = "Set the match requirement between 0% and 500%.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    var fringe = salaries * fringeRate / 100;
    var personnel = salaries + fringe;
    var directTotal = personnel + supplies + travel + services + equipment + participant + rental + subaward;
    if (directTotal <= 0) {
      errors.salaries = "Enter at least one direct cost line — the budget cannot be zero.";
      return { ok: false, errors: errors };
    }

    var subawardInBase = Math.min(subaward, SUBAWARD_CAP);
    var subawardOver = subaward - subawardInBase;
    var mtdc = directTotal - equipment - participant - rental - subawardOver;
    var baseAmount = base === "tdc" ? directTotal : base === "personnel" ? personnel : mtdc;
    var indirect = baseAmount * indirectRate / 100;
    var total = directTotal + indirect;

    var documentedUsed = Math.min(documented, total);

    /* The request is what the funder can be asked for once the match
       requirement is read on the project's own numbers.
         - A share of the request: request + match = total, and
           match = rate% x request, so request = total / (1 + rate).
           A 1:1 match means the funder pays half the project.
         - A share of the total project cost: match = rate% x total and
           the request is the rest.
       The documented cost share is then compared with that requirement;
       it does not change the size of the request.                        */
    function matchAt(totalValue) {
      if (matchPct <= 0) return { request: totalValue, required: 0 };
      if (matchMode === "request") {
        var rq = totalValue / (1 + matchPct / 100);
        return { request: rq, required: totalValue - rq };
      }
      var rq2 = Math.max(0, totalValue - totalValue * matchPct / 100);
      return { request: rq2, required: totalValue - rq2 };
    }

    var atTotal = matchAt(total);
    var request = atTotal.request;
    var required = atTotal.required;
    var requiredAlt = matchPct > 0
      ? (matchMode === "request" ? total : request) * matchPct / 100
      : 0;

    var gap = required - documentedUsed;
    var supportedTotal = matchPct > 0
      ? (matchMode === "request"
        ? documentedUsed * (100 + matchPct) / matchPct
        : documentedUsed * 100 / matchPct)
      : Infinity;
    var cutNeeded = isFinite(supportedTotal) ? Math.max(0, total - supportedTotal) : 0;

    /* The de minimis rate is 15% of MTDC, whatever base the reader charges
       their own rate on (2 CFR 200.414(f)). Comparing it with the indirect
       line therefore needs the MTDC figure, not the chosen base: with the
       rate charged on total direct costs a 15% line is already far above
       what the de minimis would recover.                                    */
    var deMinimisDollars = mtdc * DE_MINIMIS / 100;
    var foregone = Math.max(0, deMinimisDollars - indirect);
    var above = Math.max(0, indirect - deMinimisDollars);
    var unrecoveredIndirect = documentedUsed * indirectRate / 100;
    var excluded = equipment + participant + rental + subawardOver;
    var funderShare = total > 0 ? request / total * 100 : 0;
    var indirectShare = total > 0 ? indirect / total * 100 : 0;
    var personnelShare = total > 0 ? personnel / total * 100 : 0;

    var matchBaseName = matchMode === "request" ? "the amount requested" : "total project cost";

    var map = {
      totalCost: money(total),
      directCosts: money(directTotal),
      indirect: money(indirect),
      indirectShare: pctLabel(indirectShare),
      personnel: money(personnel),
      salaries: money(salaries),
      fringe: money(fringe),
      fringeRate: pctLabel(fringeRate),
      rate: pctLabel(indirectRate),
      baseName: BASES[base].label,
      baseShort: BASES[base].short,
      deMinimis: pctLabel(DE_MINIMIS),
      deMinimisDollars: money(deMinimisDollars),
      foregone: money(foregone),
      above: money(above),
      request: money(request),
      documented: money(documentedUsed),
      requiredMatch: money(required),
      requiredMatchAlt: money(requiredAlt),
      gap: money(Math.max(0, gap)),
      matchPct: pctLabel(matchPct),
      matchBaseName: matchBaseName,
      supportedTotal: isFinite(supportedTotal) ? money(supportedTotal) : "no limit",
      cutNeeded: money(cutNeeded),
      unrecoveredIndirect: money(unrecoveredIndirect),
      excluded: money(excluded),
      funderShare: pctLabel(funderShare)
    };

    /* Indirect across rates, for the chart and the rate table. */
    var curveRates = [];
    for (var r = 0; r <= MAX_RATE; r += 2.5) curveRates.push(r);
    if (curveRates.indexOf(indirectRate) === -1) {
      curveRates.push(indirectRate);
      curveRates.sort(function (a, b) { return a - b; });
    }
    var curve = curveRates.map(function (rate) {
      var ind = baseAmount * rate / 100;
      var tot = directTotal + ind;
      var m = matchAt(tot);
      return {
        rate: rate,
        rateLabel: pctLabel(rate),
        indirect: ind,
        total: tot,
        required: m.required,
        gap: m.required - documentedUsed,
        current: Math.abs(rate - indirectRate) < 1e-9
      };
    });

    var tableRates = [0, 10, 15, 20];
    if (tableRates.indexOf(indirectRate) === -1) tableRates.push(indirectRate);
    tableRates = tableRates.filter(function (v) { return v <= 100; });
    tableRates.sort(function (a, b) { return a - b; });
    var rateSteps = tableRates.map(function (rate) {
      var ind = baseAmount * rate / 100;
      var tot = directTotal + ind;
      var m = matchAt(tot);
      return {
        rate: rate,
        rateLabel: pctLabel(rate),
        indirect: ind,
        total: tot,
        required: m.required,
        gap: m.required - documentedUsed,
        current: Math.abs(rate - indirectRate) < 1e-9
      };
    });

    /* Budget lines, in the order a funder's budget form usually takes them. */
    var lines = [
      { key: "personnel", label: "Personnel — salaries", amount: salaries, inBase: true, note: "charged to the grant" },
      { key: "fringe", label: "Personnel — fringe benefits", amount: fringe, inBase: true, note: pctLabel(fringeRate) + " of salaries" },
      { key: "supplies", label: "Supplies and materials", amount: supplies, inBase: base === "mtdc" || base === "tdc", note: "" },
      { key: "travel", label: "Travel", amount: travel, inBase: base === "mtdc" || base === "tdc", note: "" },
      { key: "services", label: "Contracted services", amount: services, inBase: base === "mtdc" || base === "tdc", note: "" },
      { key: "equipment", label: "Equipment", amount: equipment, inBase: base === "tdc", note: "outside MTDC" },
      { key: "participant", label: "Participant support costs", amount: participant, inBase: base === "tdc", note: "outside MTDC" },
      { key: "rental", label: "Rental and facilities", amount: rental, inBase: base === "tdc", note: "outside MTDC" },
      { key: "subaward", label: "Subawards", amount: subaward, inBase: base === "tdc" || base === "mtdc", note: subawardOver > 0 ? money(subawardInBase) + " in base, " + money(subawardOver) + " above the $50,000 ceiling" : "" }
    ].filter(function (l) { return l.amount > 0 || l.key === "personnel" || l.key === "fringe"; });

    var result = {
      ok: true,
      errors: {},
      inputs: {
        salaries: salaries,
        fringeRate: fringeRate,
        supplies: supplies,
        travel: travel,
        services: services,
        equipment: equipment,
        participant: participant,
        rental: rental,
        subaward: subaward,
        indirectRate: indirectRate,
        base: base,
        matchMode: matchMode,
        matchPct: matchPct,
        documentedMatch: documentedUsed
      },
      fringe: fringe,
      personnel: personnel,
      directTotal: directTotal,
      mtdc: mtdc,
      subawardInBase: subawardInBase,
      subawardOver: subawardOver,
      baseAmount: baseAmount,
      baseName: BASES[base].label,
      baseShort: BASES[base].short,
      indirectRate: indirectRate,
      indirect: indirect,
      indirectShare: indirectShare,
      total: total,
      request: request,
      documentedMatch: documentedUsed,
      documentedCapped: documented > total,
      requiredMatch: required,
      requiredMatchAlt: requiredAlt,
      matchBaseName: matchBaseName,
      gap: gap,
      supportedTotal: supportedTotal,
      cutNeeded: cutNeeded,
      deMinimisDollars: deMinimisDollars,
      foregone: foregone,
      above: above,
      unrecoveredIndirect: unrecoveredIndirect,
      excluded: excluded,
      funderShare: funderShare,
      lines: lines,
      curve: curve,
      rateSteps: rateSteps
    };

    var tier = tierFor(result);
    result.tier = {
      key: tier.key,
      label: tier.label,
      tone: tier.tone,
      headline: fill(tier.headline, map),
      body: fill(tier.body, map),
      actions: tier.actions.map(function (a) { return fill(a, map); })
    };

    return result;
  }

  return {
    TIERS: TIERS,
    BASES: BASES,
    DE_MINIMIS: DE_MINIMIS,
    SUBAWARD_CAP: SUBAWARD_CAP,
    MAX_RATE: MAX_RATE,
    compute: compute,
    toNumber: toNumber,
    money: money,
    money2: money2,
    int: int,
    pctLabel: pctLabel
  };
});
