/* ==========================================================================
   Nonprofit Calculators — lapsed donor recovery calculator (LYBUNT / SYBUNT)
   Pure functions, no DOM. Loaded by the page and by the test harness.

   One published figure: the FEP Q4 2025 recapture rate of 3.0% — the share
   of previously inactive individuals who resumed giving in the year — and
   the FEP repeat-donor retention rate of 59.3%, used only in the three-year
   view. LYBUNT and SYBUNT are donor-file report names, not terms with a
   publisher; the page says so. Nothing here is a benchmark for the
   reactivation rate of a segmented appeal.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.LapsedDonorCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var RECAPTURE = 3.0;          /* FEP Q4 2025: previously inactive donors who resumed giving */
  var REPEAT_RETENTION = 59.3;  /* FEP Q4 2025: repeat-donor retention, used in the 3-year view */
  var MAX_RATE = 20;            /* chart ceiling on the LYBUNT reactivation rate */
  var MAX_CONTACTS = 12;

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

  function multiple(n) {
    if (!isFinite(n)) return "—";
    var r = Math.round(n * 100) / 100;
    return "$" + r.toFixed(2);
  }

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  /* --- Tier content ------------------------------------------------------
     The ROI bands are ours: under 1 the appeal loses money, 1 to 1.5 it
     pays for itself and hardly more, 1.5 to 3 it pays, above 3 it is worth
     repeating every year. No sector rate is implied.                    */

  var TIERS = [
    {
      key: "none",
      tone: "is-mid",
      label: "No donor reactivates at these rates",
      headline: "At {lybuntRate} of {lybuntDonors} and {sybuntRate} of {sybuntDonors}, nobody comes back.",
      body: "The campaign would still cost {cost}{costBreakdown} and recover nothing. Either the reactivation rate is set to zero, or the lapsed file is empty. Both are inputs; neither is a finding.",
      actions: [
        "<b>Set a rate you can defend.</b> The FEP's 3.0% recapture rate is the starting point on this page, not a target; move the slider to the rate your last lapsed appeal achieved.",
        "<b>Check the file really has lapsed donors.</b> A LYBUNT count of zero means last year's donors all gave again — a good problem, and this calculator has nothing to add.",
        "<b>Price the appeal before deciding against it.</b> At {costPerContact} a contact the first {contacts} contacts on {lybuntDonors} donors cost {lybuntCost}; the table shows what each rate has to return to cover it."
      ]
    },
    {
      key: "loss",
      tone: "is-low",
      label: "The appeal does not cover its cost",
      headline: "{revenue} recovered against {cost} spent — {loss} short of breaking even.",
      body: "{reactivated} of {lapsedDonors} lapsed donors come back at these rates, bringing {revenue} at an average gift of {blendedGift}. The campaign costs {cost}{costBreakdown}, so it returns {roi} per $1 spent and the reactivation rate would have to reach {breakEvenRate} to pay for itself. A reactivated donor costs {costPerDonor} to win and gives {blendedGift}.",
      actions: [
        "<b>Cut the channels, not the segment.</b> {costBreakdownPlain}. At {costPerDonor} per reactivated donor, dropping the mail for email or the second contact changes the arithmetic faster than a better letter does.",
        "<b>Ask the LYBUNT segment first.</b> {lybuntDonors} donors who gave last year at {lybuntGift} are the ones with a reason to come back; the older names in SYBUNT cost the same to contact and give less.",
        "<b>Raise the rate or lower the cost.</b> Break-even is {breakEvenRate}; the table underneath shows the net at 1%, 2%, 3%, 5% and 10% so you can see which lever you actually have."
      ]
    },
    {
      key: "thin",
      tone: "is-mid",
      label: "It pays for itself, and hardly more",
      headline: "{revenue} recovered on {cost} spent — {net} net, {roi} per $1.",
      body: "{reactivated} of {lapsedDonors} lapsed donors come back at these rates: {lybuntReactivated} from LYBUNT at {lybuntRate} and {sybuntReactivated} from SYBUNT at {sybuntRate}. They bring {revenue} at an average gift of {blendedGift} against {cost} of cost{costBreakdown}. That is {net} net and {costPerDonor} per reactivated donor — thin enough that the second contact is the decision, not the letter.",
      actions: [
        "<b>Price the second contact on its own.</b> Every extra contact costs {perContactRound} across {lapsedDonors} donors. It has to bring back about {contactsBreakEven} more donors at {blendedGift} to pay for itself.",
        "<b>Work the top of the file by phone.</b> The largest twenty lapsed gifts are usually worth more than the whole mail drop; a call costs staff time and no postage.",
        "<b>Keep the donors you win.</b> A reactivated donor who gives again is worth {threeYearDonor} over three years at the FEP's repeat-donor rate; the thank-you and the second ask are what turn {reactivated} recoveries into a file.",
        "<b>Repeat it only if the rate holds.</b> Break-even is {breakEvenRate}. Run the same segment twice a year and the rate falls, because the easiest names come back first."
      ]
    },
    {
      key: "pays",
      tone: "is-high",
      label: "The appeal pays for itself",
      headline: "{revenue} recovered on {cost} spent — {net} net, {roi} per $1.",
      body: "{reactivated} of {lapsedDonors} lapsed donors come back at these rates: {lybuntReactivated} from LYBUNT at {lybuntRate} and {sybuntReactivated} from SYBUNT at {sybuntRate}. They bring {revenue} at an average gift of {blendedGift} against {cost} of cost{costBreakdown}, which is {net} net, {roi} per $1 spent and {costPerDonor} per reactivated donor. Break-even sits at {breakEvenRate}.",
      actions: [
        "<b>Do it again next year, on purpose.</b> The segment refills itself: this year's non-renewing donors become next year's LYBUNT list. Put the appeal in the calendar rather than rediscovering the segment in November.",
        "<b>Spend the margin on retention, not acquisition.</b> At {roi} per $1 the reactivation works; a donor who never lapses is cheaper still, and the FEP's repeat-donor retention of {repeatRetention} is the number to move.",
        "<b>Test one thing per contact.</b> At {reactivated} recoveries the sample is small, so change the ask or the channel, not both, and keep the same segment for the comparison."
      ]
    },
    {
      key: "strong",
      tone: "is-high",
      label: "A strong return",
      headline: "{revenue} recovered on {cost} spent — {net} net, {roi} per $1.",
      body: "{reactivated} of {lapsedDonors} lapsed donors come back at these rates, bringing {revenue} at an average gift of {blendedGift} against {cost} of cost{costBreakdown}: {net} net, {roi} per $1 spent, {costPerDonor} per reactivated donor. A return this size usually means the segment is being contacted cheaply or the rate is optimistic — both are worth checking before the number goes into a plan.",
      actions: [
        "<b>Check the rate against your own history.</b> {lybuntRate} is a big share of {lybuntDonors} donors to win back. If last year's appeal did not come close, the honest model is the lower rate, and the table shows what that costs.",
        "<b>Check what the contact really costs.</b> {costBreakdownPlain}. Staff time spent on the appeal is not in this figure unless you put it in the fixed cost.",
        "<b>Bank the second year.</b> At the FEP's repeat-donor retention of {repeatRetention}, these {reactivated} donors are worth about {threeYearRevenue} over three years — but only if the first thank-you arrives inside a week."
      ]
    },
    {
      key: "free",
      tone: "is-high",
      label: "No cost entered",
      headline: "{revenue} recovered at no cost — which means the cost is somewhere else.",
      body: "{reactivated} of {lapsedDonors} lapsed donors come back at these rates and bring {revenue}. With no cost per contact and no fixed cost, the return is undefined and the campaign looks free. Postage, a platform fee and the hours someone spends on the list are real; put them in and the picture changes.",
      actions: [
        "<b>Enter a real cost per contact.</b> A mailed appeal is usually between {costPerContact} and a dollar a piece once printing and postage are counted; an email is close to zero but not free.",
        "<b>Add the staff time.</b> The fixed-cost field takes an estimate of the hours the appeal consumes at a loaded rate.",
        "<b>Then decide.</b> At a cost of {cost} this appeal returns {roi} per $1; that is the number to compare with the next thing the team could do instead."
      ]
    }
  ];

  function tierFor(r) {
    if (r.reactivated <= 0) return TIERS[0];
    if (r.cost <= 0) return TIERS[5];
    if (r.roi < 1) return TIERS[1];
    if (r.roi < 1.5) return TIERS[2];
    if (r.roi < 3) return TIERS[3];
    return TIERS[4];
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var lybunt = toNumber(input.lybunt);
    var lybuntGift = toNumber(input.lybuntGift);
    var sybunt = toNumber(input.sybunt);
    var sybuntGift = toNumber(input.sybuntGift);
    var lybuntRate = toNumber(input.lybuntRate);
    var sybuntRate = toNumber(input.sybuntRate);
    var contacts = toNumber(input.contacts);
    var costPerContact = toNumber(input.costPerContact);
    var fixedCost = toNumber(input.fixedCost);

    if (isNaN(lybunt) || lybunt < 0) errors.lybunt = "Enter the LYBUNT count as zero or more donors.";
    else if (lybunt > 10000000) errors.lybunt = "That is larger than this tool is built for.";
    if (isNaN(sybunt) || sybunt < 0) errors.sybunt = "Enter the SYBUNT count as zero or more donors.";
    else if (sybunt > 10000000) errors.sybunt = "That is larger than this tool is built for.";
    if (!errors.lybunt && !errors.sybunt && lybunt + sybunt <= 0) {
      errors.lybunt = "Enter at least one lapsed donor — LYBUNT or SYBUNT — to begin.";
    }
    if (isNaN(lybuntGift) || lybuntGift <= 0) errors.lybuntGift = "Enter the average last-year gift — more than zero.";
    else if (lybuntGift > 1000000) errors.lybuntGift = "That is larger than this tool is built for.";
    if (isNaN(sybuntGift) || sybuntGift <= 0) errors.sybuntGift = "Enter the average last gift — more than zero.";
    else if (sybuntGift > 1000000) errors.sybuntGift = "That is larger than this tool is built for.";
    if (isNaN(lybuntRate) || lybuntRate < 0 || lybuntRate > MAX_RATE) {
      errors.lybuntRate = "Set the LYBUNT reactivation rate between 0% and " + MAX_RATE + "%.";
    }
    if (isNaN(sybuntRate) || sybuntRate < 0 || sybuntRate > MAX_RATE) {
      errors.sybuntRate = "Set the SYBUNT reactivation rate between 0% and " + MAX_RATE + "%.";
    }
    if (isNaN(contacts) || contacts < 0 || contacts > MAX_CONTACTS) {
      errors.contacts = "Set contacts per donor between 0 and " + MAX_CONTACTS + ".";
    }
    if (isNaN(costPerContact) || costPerContact < 0 || costPerContact > 100) {
      errors.costPerContact = "Set the cost per contact between $0 and $100.";
    }
    if (isNaN(fixedCost) || fixedCost < 0) {
      errors.fixedCost = "Enter the fixed campaign cost as zero or more dollars.";
    } else if (fixedCost > 10000000) {
      errors.fixedCost = "That is larger than this tool is built for.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    var lybuntReactivated = Math.round(lybunt * lybuntRate / 100);
    var sybuntReactivated = Math.round(sybunt * sybuntRate / 100);
    var reactivated = lybuntReactivated + sybuntReactivated;
    var lybuntRevenue = lybuntReactivated * lybuntGift;
    var sybuntRevenue = sybuntReactivated * sybuntGift;
    var revenue = lybuntRevenue + sybuntRevenue;
    var lapsedDonors = lybunt + sybunt;
    var contactCost = lapsedDonors * contacts * costPerContact;
    var cost = contactCost + fixedCost;
    var net = revenue - cost;
    var roi = cost > 0 ? revenue / cost : Infinity;
    var costToRaise = revenue > 0 ? cost / revenue : Infinity;
    var costPerDonor = reactivated > 0 ? cost / reactivated : Infinity;
    var blendedGift = reactivated > 0 ? revenue / reactivated : 0;

    /* Break-even LYBUNT rate, SYBUNT held at the ratio the reader set.
       The counts round to whole donors, so the linear rate × cost ÷ revenue
       can land below a rate that actually pays (on the default inputs it
       reads 1.54%, prints as 1.5%, and 1.5% recovers $3,990 against a
       $4,100 cost). Search the same rounded curve the chart draws for the
       lowest rate whose rounded revenue covers the cost, then round that
       rate up to the tenth of a point the page shows. */
    var ratio = lybuntRate > 0 ? sybuntRate / lybuntRate : 0;
    function revenueAtRate(rate) {
      var ly = Math.round(lybunt * rate / 100);
      var syRate = lybuntRate > 0 ? rate * ratio : sybuntRate;
      var sy = Math.round(sybunt * syRate / 100);
      return ly * lybuntGift + sy * sybuntGift;
    }
    var breakEvenRate;
    if (cost <= 0) {
      breakEvenRate = 0;
    } else if (revenueAtRate(100) < cost - 1e-9) {
      breakEvenRate = 101;   /* no rate up to 100% covers the cost */
    } else {
      var beLo = 0, beHi = 100;
      for (var beStep = 0; beStep < 60; beStep++) {
        var beMid = (beLo + beHi) / 2;
        if (revenueAtRate(beMid) >= cost - 1e-9) beHi = beMid; else beLo = beMid;
      }
      breakEvenRate = Math.ceil(beHi * 10 - 1e-9) / 10;
    }
    var perContactRound = lapsedDonors * costPerContact;
    var contactsBreakEven = costPerContact > 0 && blendedGift > 0
      ? Math.max(1, Math.ceil(perContactRound / blendedGift))
      : 0;
    var lybuntCost = lybunt * contacts * costPerContact;

    /* Three-year view: this year as modelled, then the FEP repeat-donor rate,
       the same average gift, no further campaign cost. An upper bound, and
       the page says so. */
    var y1 = revenue;
    var y2 = reactivated * REPEAT_RETENTION / 100 * blendedGift;
    var y3 = reactivated * Math.pow(REPEAT_RETENTION / 100, 2) * blendedGift;
    var threeYearRevenue = y1 + y2 + y3;
    var threeYearNet = threeYearRevenue - cost;
    var threeYearDonor = blendedGift * (1 + REPEAT_RETENTION / 100 + Math.pow(REPEAT_RETENTION / 100, 2));

    var costBreakdown = fixedCost > 0
      ? " (" + money(contactCost) + " of contacts and " + money(fixedCost) + " fixed)"
      : (contactCost > 0 ? " (" + money(contactCost) + " of contacts)" : "");
    var costBreakdownPlain = int(lapsedDonors) + " lapsed donors × " + String(contacts) + " contact" +
      (contacts === 1 ? "" : "s") + " × " + money2(costPerContact) + " = " + money(contactCost) +
      (fixedCost > 0 ? ", plus " + money(fixedCost) + " fixed" : "");

    /* Chart: recovered revenue and cost across LYBUNT rates, SYBUNT held at
       the same ratio to the LYBUNT rate as the reader set. */
    var curveRates = [];
    for (var s = 0; s <= MAX_RATE; s += 2.5) curveRates.push(s);
    if (curveRates.indexOf(lybuntRate) === -1) {
      curveRates.push(lybuntRate);
      curveRates.sort(function (a, b) { return a - b; });
    }
    var curve = curveRates.map(function (rate) {
      var ly = Math.round(lybunt * rate / 100);
      var syRate = lybuntRate > 0 ? rate * ratio : sybuntRate;
      var sy = Math.round(sybunt * syRate / 100);
      var rev = ly * lybuntGift + sy * sybuntGift;
      return {
        rate: rate,
        rateLabel: pctLabel(rate),
        reactivated: ly + sy,
        revenue: rev,
        cost: cost,
        net: rev - cost,
        roi: cost > 0 ? rev / cost : Infinity,
        current: Math.abs(rate - lybuntRate) < 1e-9
      };
    });

    var tableRatesOut = [1, 2, 3, 5, 10];
    if (tableRatesOut.indexOf(lybuntRate) === -1) tableRatesOut.push(lybuntRate);
    tableRatesOut = tableRatesOut.filter(function (v) { return v >= 0 && v <= MAX_RATE; });
    tableRatesOut.sort(function (a, b) { return a - b; });
    var rateSteps = tableRatesOut.map(function (rate) {
      var ly = Math.round(lybunt * rate / 100);
      var syRate = lybuntRate > 0 ? rate * ratio : sybuntRate;
      var sy = Math.round(sybunt * syRate / 100);
      var rev = ly * lybuntGift + sy * sybuntGift;
      return {
        rate: rate,
        rateLabel: pctLabel(rate),
        reactivated: ly + sy,
        revenue: rev,
        cost: cost,
        net: rev - cost,
        roi: cost > 0 ? rev / cost : Infinity,
        current: Math.abs(rate - lybuntRate) < 1e-9
      };
    });

    var map = {
      lybuntDonors: int(lybunt),
      sybuntDonors: int(sybunt),
      lapsedDonors: int(lapsedDonors),
      lybuntGift: money2(lybuntGift),
      sybuntGift: money2(sybuntGift),
      lybuntRate: pctLabel(lybuntRate),
      sybuntRate: pctLabel(sybuntRate),
      lybuntReactivated: int(lybuntReactivated),
      sybuntReactivated: int(sybuntReactivated),
      reactivated: int(reactivated),
      revenue: money(revenue),
      lybuntRevenue: money(lybuntRevenue),
      sybuntRevenue: money(sybuntRevenue),
      cost: money(cost),
      contactCost: money(contactCost),
      fixedCost: money(fixedCost),
      costBreakdown: costBreakdown,
      costBreakdownPlain: costBreakdownPlain,
      net: money(net),
      loss: money(Math.abs(net)),
      roi: multiple(roi),
      costToRaise: isFinite(costToRaise) ? money2(costToRaise) : "—",
      costPerDonor: isFinite(costPerDonor) ? money2(costPerDonor) : "—",
      blendedGift: money2(blendedGift),
      /* A rate above 100% is not a rate — it means no possible reactivation
         rate covers the cost, so say that rather than print 61,440%. */
      breakEvenRate: !isFinite(breakEvenRate) ? "—" : (breakEvenRate > 100 ? "over 100%" : pctLabel(breakEvenRate)),
      perContactRound: money(perContactRound),
      contactsBreakEven: int(contactsBreakEven),
      contacts: String(contacts),
      costPerContact: money2(costPerContact),
      lybuntCost: money(lybuntCost),
      repeatRetention: pctLabel(REPEAT_RETENTION),
      threeYearRevenue: money(threeYearRevenue),
      threeYearNet: money(threeYearNet),
      threeYearDonor: money(threeYearDonor)
    };

    var tier = tierFor({ reactivated: reactivated, cost: cost, roi: roi });

    var result = {
      ok: true,
      errors: {},
      inputs: {
        lybunt: lybunt,
        lybuntGift: lybuntGift,
        sybunt: sybunt,
        sybuntGift: sybuntGift,
        lybuntRate: lybuntRate,
        sybuntRate: sybuntRate,
        contacts: contacts,
        costPerContact: costPerContact,
        fixedCost: fixedCost
      },
      lybuntReactivated: lybuntReactivated,
      sybuntReactivated: sybuntReactivated,
      reactivated: reactivated,
      lybuntRevenue: lybuntRevenue,
      sybuntRevenue: sybuntRevenue,
      revenue: revenue,
      lapsedDonors: lapsedDonors,
      contactCost: contactCost,
      cost: cost,
      net: net,
      roi: roi,
      costToRaise: costToRaise,
      costPerDonor: costPerDonor,
      blendedGift: blendedGift,
      breakEvenRate: breakEvenRate,
      curve: curve,
      rateSteps: rateSteps,
      threeYear: { y1: y1, y2: y2, y3: y3, total: threeYearRevenue, net: threeYearNet },
      tier: {
        key: tier.key,
        label: tier.label,
        tone: tier.tone,
        headline: fill(tier.headline, map),
        body: fill(tier.body, map),
        actions: tier.actions.map(function (a) { return fill(a, map); })
      }
    };

    return result;
  }

  return {
    TIERS: TIERS,
    RECAPTURE: RECAPTURE,
    REPEAT_RETENTION: REPEAT_RETENTION,
    MAX_RATE: MAX_RATE,
    MAX_CONTACTS: MAX_CONTACTS,
    compute: compute,
    toNumber: toNumber,
    money: money,
    money2: money2,
    int: int,
    pctLabel: pctLabel,
    multiple: multiple
  };
});
