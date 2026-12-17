/* ==========================================================================
   Nonprofit Calculators — donor lifetime value & campaign payback calculator
   Pure functions, no DOM. Loaded by the page and by the test harness.
   Benchmarks: FEP Q4 2025 and M+R Benchmarks 2026 (data year 2025) only,
   each quoted in work/side-project/benchmarks.json.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.DonorLtvCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /* --- Benchmarks: every value here is in benchmarks.json with a URL ------ */
  var BENCH = {
    fepOverall: 43.3,          // FEP Q4 2025: all donors
    fepNew: 18.9,              // FEP Q4 2025: new donors
    fepRepeat: 59.3,           // FEP Q4 2025: repeat donors
    fepRecapture: 3.0,         // FEP Q4 2025: lapsed donors who returned
    fepDollarsYoy: 5.0,        // FEP Q4 2025: change in dollars raised
    fepDonorsYoy: -3.6,        // FEP Q4 2025: change in number of donors
    fepBands: [
      { label: "$1 – $100", value: 31.3 },
      { label: "$101 – $500", value: 49.7 },
      { label: "$501 – $5K", value: 61.7 },
      { label: "$5K – $50K", value: 66.9 },
      { label: "$50K +", value: 69.5 }
    ],
    mrOnlineNew: 24,           // M+R 2026: online new donor retention
    mrOnlinePrior: 66,         // M+R 2026: online prior donor retention
    mrOnlineOverall: 48,       // M+R 2026: online one-time donors, overall
    mrOneTimeAnnual: 183,      // M+R 2026: annual revenue per one-time online donor
    mrOneTimeGifts: 1.3,       // M+R 2026: gifts per one-time online donor per year
    mrAvgGiftDesktop: 168,     // M+R 2026: average gift on desktop
    mrAvgGiftMobile: 88,       // M+R 2026: average gift on mobile
    mrConvDesktop: 11,         // M+R 2026: primary donation page conversion, desktop
    mrConvMobile: 8,           // M+R 2026: primary donation page conversion, mobile
    mrVisitorDonationRate: 1.6,// M+R 2026: website visitors who donated
    mrRevenuePerVisitor: 1.33, // M+R 2026: revenue per website visitor
    mrDecemberShare: 37        // M+R 2026: share of online revenue received in December
  };

  /* --- Tier content --------------------------------------------------------
     The payback bands are ours, not the FEP's or M+R's: a reading aid set
     at 12, 24 and 36 months, said in as many words on the page.            */

  var TIERS = [
    {
      key: "within-first-year",
      tone: "is-high",
      label: "Pays back inside a year",
      headline: "The cost of this campaign comes back in {payback} — inside the first year.",
      body: "Each donor costs {cac} to acquire and is worth {ltv} in giving over their expected life, {ongoingNote}. The campaign spends {cost}, brings in {donors} donors, and returns {net} more than it cost — a {roi} return. Payback lands at {payback}, {shareInYear} of the way through the first year.",
      actions: [
        "<b>Repeat what acquired them — then stop paying for it twice.</b> The first year carries most of the value. A second-gift path inside 90 days protects the 18.9% first-year renewal this figure depends on.",
        "<b>Do not judge the next campaign by this one.</b> Copy and channel mix rarely repeat exactly; re-enter the real cost and count before treating a payback this short as a benchmark.",
        "<b>Count the donors who came back.</b> The FEP panel recaptured 3.0% of lapsed donors in 2025. A win-back ask to last year's lapsed names is the cheapest test of whether this return is repeatable."
      ]
    },
    {
      key: "within-two-years",
      tone: "is-mid",
      label: "Pays back inside two years",
      headline: "The campaign pays back in {payback} — after the first renewal.",
      body: "Each donor costs {cac} to acquire and is worth {ltv} in giving over their expected life, {ongoingNote}. The spend is recovered at {payback}, {shareInYear} of the way through the second year, which means the 18.9% first-year renewal rate is doing most of the work. If your acquired donors renew at less than half the sector rate, the payback stretches and may not arrive.",
      actions: [
        "<b>Put the retention work on the acquisition budget.</b> A 90-day second-gift path costs far less than a new campaign and is what turns a two-year payback into a one-year one.",
        "<b>Split first-year and repeat donors in every report.</b> The FEP keeps 18.9% of new donors and 59.3% of repeat donors; a blended figure hides which of the two your campaign produced.",
        "<b>Check the price of a donor before you scale.</b> Raising the cost per donor by a quarter moves the payback line by months, while raising renewal moves it more."
      ]
    },
    {
      key: "within-three-years",
      tone: "is-mid",
      label: "Pays back inside three years",
      headline: "It pays back, but not until {payback} — the relationship has to last.",
      body: "The campaign spends {cost} for {donors} donors and recovers that cost in {payback}. Until then the programme is carrying the spend. Expected lifetime giving is {ltv} per donor, {ongoingNote}, so most of the return sits in renewals two and three.",
      actions: [
        "<b>Fund the gap, not just the launch.</b> A campaign that only budgets for acquisition tends to cut the stewardship that the later years depend on.",
        "<b>Treat first-year retention as the target.</b> The FEP's new-donor retention is 18.9% and repeat donors return at 59.3%. Every point you add in the first year pulls the payback line earlier.",
        "<b>Watch the repeat rate, not the launch month.</b> Once a donor has given twice, the repeat rate is the number that decides whether this campaign ever earns its cost back."
      ]
    },
    {
      key: "after-three-years",
      tone: "is-low",
      label: "Pays back after three years",
      headline: "The spend is recovered only at {payback}. That is a long time to carry it.",
      body: "Net lifetime giving is {ltv} per donor against a cost of {cac} to acquire — a return of {roi} spread over a long relationship. It is not a loss, but the campaign does not carry itself in the years when a budget is actually decided.",
      actions: [
        "<b>Cut the cost per donor before scaling.</b> At this payback, a smaller, better-targeted list usually beats a larger one.",
        "<b>Raise the first-year value.</b> A higher average first gift or a second gift inside 90 days moves payback more than a later appeal.",
        "<b>Ask whether the campaign is acquisition or awareness.</b> If the real purpose is visibility, judge it on that — and stop reporting it as a fundraising investment that pays back."
      ]
    },
    {
      key: "never",
      tone: "is-low",
      label: "Does not pay back",
      headline: "At these numbers, the cost of a donor outruns what a donor gives.",
      body: "Net lifetime giving is {ltv} per donor against {cac} to acquire — a {shortfall} shortfall per donor and {roi} on the campaign's cost of {cost}. The campaign recovers its spend only if retention, gift size or cost change.",
      actions: [
        "<b>Lower the cost per donor or raise the first gift — pick one.</b> Both move the payback line; doing both at once usually means changing too much to learn anything.",
        "<b>Check the first-year renewal assumption.</b> The FEP's new-donor retention is 18.9% (repeat donors 59.3%). If your acquired donors renew at the sector rate and the cost still does not pay back, the cost is the problem.",
        "<b>Do not wait for lifetime value to arrive.</b> A campaign whose payback is never reached is a subsidy for acquisition, and should be budgeted as one."
      ]
    }
  ];

  function tierFor(paybackMonths) {
    if (paybackMonths === null) return TIERS[4];
    if (paybackMonths <= 12) return TIERS[0];
    if (paybackMonths <= 24) return TIERS[1];
    if (paybackMonths <= 36) return TIERS[2];
    return TIERS[3];
  }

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
    var r = Math.round(n);
    return (r < 0 ? "−$" : "$") + Math.abs(r).toLocaleString("en-US");
  }

  function money2(n) {
    return "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  function monthsLabel(months) {
    if (months === null) return "never";
    if (months < 24) return months.toFixed(1) + " months";
    var years = Math.floor(months / 12);
    var rest = months - years * 12;
    return years + " " + (years === 1 ? "year" : "years") + (rest >= 0.5 ? " " + Math.round(rest) + " months" : "");
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var cost = toNumber(input.campaignCost);
    var donors = toNumber(input.donorsAcquired);
    var avgGift = toNumber(input.avgGift);
    var gifts = toNumber(input.gifts);
    var newRet = toNumber(input.newRetention);
    var repeatRet = toNumber(input.repeatRetention);
    var ongoing = (input.ongoingCost === "" || input.ongoingCost === null || input.ongoingCost === undefined)
      ? 0 : toNumber(input.ongoingCost);

    if (isNaN(cost) || cost <= 0) {
      errors.campaignCost = "Enter what the campaign cost in dollars.";
    }
    if (isNaN(donors) || donors <= 0) {
      errors.donorsAcquired = "Enter how many donors the campaign acquired.";
    } else if (donors > 100000000) {
      errors.donorsAcquired = "That is larger than this tool is built for.";
    }
    if (isNaN(avgGift) || avgGift <= 0) {
      errors.avgGift = "Enter the average gift in dollars.";
    }
    if (isNaN(gifts) || gifts <= 0 || gifts > 24) {
      errors.gifts = "Use a number between 0.1 and 24 gifts per donor per year.";
    }
    if (isNaN(newRet) || newRet < 0 || newRet > 100) {
      errors.newRetention = "Use a rate between 0 and 100.";
    }
    if (isNaN(repeatRet) || repeatRet < 0 || repeatRet >= 100) {
      errors.repeatRetention = "Use a rate between 0 and 99.9 — a 100% repeat rate means a donor never lapses.";
    }
    if (isNaN(ongoing) || ongoing < 0) {
      errors.ongoingCost = "Use 0 or more. Leave blank for none.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    var nr = newRet / 100;
    var rr = repeatRet / 100;

    var cac = cost / donors;
    var annual = avgGift * gifts;
    var netAnnual = annual - ongoing;

    /* Survival: year 1 is certain (she just gave); year 2 is the new-donor
       retention of the FEP panel; from then on the repeat-donor rate.     */
    function survive(year) {
      if (year === 1) return 1;
      return nr * Math.pow(rr, year - 2);
    }

    var lifetimeYears = 1 + (rr < 1 ? nr / (1 - rr) : 0);
    var grossLtv = annual * lifetimeYears;
    var netLtv = netAnnual * lifetimeYears;
    var ltvCac = cac > 0 ? netLtv / cac : null;
    var totalGross = grossLtv * donors;
    var totalNet = netLtv * donors;
    var campaignNet = totalNet - cost;
    var roi = cost > 0 ? campaignNet / cost * 100 : null;

    /* Year rows for the table and chart (10 years shown). */
    var yearRows = [];
    var cum = 0;
    var maxYear = 10;
    for (var y = 1; y <= maxYear; y++) {
      var surv = survive(y);
      var giv = surv * annual;
      var net = surv * netAnnual;
      cum += net;
      yearRows.push({
        year: y,
        survival: surv * 100,
        giving: giv,
        net: net,
        cumulative: cum
      });
    }

    /* CAC payback: walk the expected net contribution year by year until
       the cumulative sum reaches the cost per donor, interpolating the
       fraction of the year in which the line is crossed.                  */
    var paybackMonths = null;
    if (netAnnual > 0 && netLtv + 1e-9 >= cac) {
      var c = 0;
      for (var k = 1; k <= 200; k++) {
        var yn = survive(k) * netAnnual;
        if (c + yn >= cac) {
          var frac = yn > 0 ? (cac - c) / yn : 0;
          paybackMonths = (k - 1) * 12 + frac * 12;
          break;
        }
        c += yn;
      }
      if (paybackMonths === null) paybackMonths = null;
    }

    var tier = tierFor(paybackMonths);
    var copyMap = {
      cac: money(cac),
      ltv: money(netLtv),
      gross: money(grossLtv),
      cost: money(cost),
      donors: Math.round(donors).toLocaleString("en-US"),
      net: (campaignNet >= 0 ? "" : "−") + money(Math.abs(campaignNet)),
      roi: (roi >= 0 ? "+" : "−") + Math.abs(roi).toFixed(0) + "%",
      payback: monthsLabel(paybackMonths),
      shareInYear: paybackMonths === null ? "never" : (function () {
        var m = paybackMonths % 12;
        var pct = Math.round(((m === 0 ? 12 : m) / 12) * 100);
        return pct + "%";
      })(),
      ongoing: money(ongoing),
      ongoingNote: ongoing > 0 ? "net of " + money(ongoing) + " a year in ongoing cost" : "with no ongoing cost entered",
      shortfall: money(cac - netLtv)
    };

    return {
      ok: true,
      errors: {},
      inputs: {
        campaignCost: cost,
        donorsAcquired: donors,
        avgGift: avgGift,
        gifts: gifts,
        newRetention: newRet,
        repeatRetention: repeatRet,
        ongoingCost: ongoing
      },
      cac: cac,
      annual: annual,
      netAnnual: netAnnual,
      lifetimeYears: lifetimeYears,
      grossLtv: grossLtv,
      netLtv: netLtv,
      ltvCac: ltvCac,
      totalGross: totalGross,
      totalNet: totalNet,
      campaignNet: campaignNet,
      roi: roi,
      paybackMonths: paybackMonths,
      yearRows: yearRows,
      repeatLtv: annual / (1 - rr),
      repeatNetLtv: netAnnual / (1 - rr),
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
    compute: compute,
    toNumber: toNumber,
    monthsLabel: monthsLabel
  };
});
