/* ==========================================================================
   Nonprofit Calculators — email & year-end campaign calculator
   Pure functions, no DOM. Loaded by the page and by the test harness.
   Benchmarks: M+R Benchmarks 2026 (data year 2025) only, every figure quoted
   in work/side-project/benchmarks.json with its URL and quote.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.CampaignROICalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /* --- Benchmarks: every value here is in benchmarks.json with a URL ------ */
  var BENCH = {
    ctr: 0.59,                     // M+R 2026: fundraising email click-through rate
    response: 0.05,                // M+R 2026: fundraising email response rate
    revenuePer1000: 54,            // M+R 2026: revenue per 1,000 fundraising emails
    revenuePerSubscriber: 2.4,     // M+R 2026: email revenue per subscriber per year
    emailShare: 11,                // M+R 2026: email's share of online revenue
    emailRevenueYoy: 16,           // M+R 2026: change in email revenue
    fundraisingEmailsPerSub: 31,   // M+R 2026: fundraising messages per subscriber per year
    messagesPerSub: 50,            // M+R 2026: all email messages per subscriber per year
    unsubscribe: 12,               // M+R 2026: subscribers lost to unsubscribes in 2025
    bounce: 4,                     // M+R 2026: subscribers lost to bounces in 2025
    listGrowth: 5,                 // M+R 2026: net email list growth in 2025
    decemberShare: 37,             // M+R 2026: share of online revenue received in December
    lastDayShare: 4,               // M+R 2026: share of annual revenue on 31 December
    avgGiftDesktop: 168,           // M+R 2026: average gift, desktop
    avgGiftMobile: 88,             // M+R 2026: average gift, mobile
    donationRateDesktop: 11,       // M+R 2026: donation page conversion, desktop
    donationRateMobile: 8          // M+R 2026: donation page conversion, mobile
  };

  /* Gift conversion of clickers, derived from two M+R figures rather than
     invented: a 0.05% response rate over a 0.59% click-through rate means
     8.47% of the people who click go on to give. The page labels it derived
     and the reader can replace it with their own.                          */
  var DERIVED_GIFT_CONV = BENCH.response / BENCH.ctr * 100;   // 8.4745...
  var MID_GIFT = (BENCH.avgGiftDesktop + BENCH.avgGiftMobile) / 2;  // $128

  var HORIZON_STEPS = 13;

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

  function cents(ratio) {
    return "$" + ratio.toFixed(2);
  }

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  /* --- Tier content ------------------------------------------------------
     Bands are ours, set on what the campaign costs per dollar raised.       */

  var TIERS = [
    {
      key: "strong",
      tone: "is-high",
      label: "Cheap to run, clearly net-positive",
      headline: "{net} clear of {cost} in cost — {costPerDollar} per dollar raised.",
      body: "{sends} emails bring {opens} opens and {clicks} clicks, {donors} gifts at {avgGift} and {gross} raised. That is {responseRate} of sends turning into a gift, against M+R's 0.05% median, and {perThousand} per 1,000 emails against its $54.",
      actions: [
        "<b>Hold the click rate and buy the gift.</b> At this cost per dollar, the cheapest improvement is the donation page: M+R's medians are {desktopRate} on desktop and {mobileRate} on mobile. Moving a mobile gift to the desktop rate is worth more than another send.",
        "<b>Add one more email only if the list can take it.</b> The median nonprofit sends {fundraisingEmails} fundraising appeals a subscriber in a year. If you are already above that, the next email lifts revenue less than the one before it.",
        "<b>Bank the December concentration.</b> M+R participants received 37% of online revenue in December. A campaign this efficient belongs in the calendar every year, with the thank-you and the second ask scheduled before the month starts."
      ]
    },
    {
      key: "positive",
      tone: "is-high",
      label: "Raises more than it costs",
      headline: "It pays: {net} net on {gross} raised, at {costPerDollar} per dollar.",
      body: "{donors} gifts from {clicks} clicks and {sends} emails. The cost is {cost}, so each dollar raised costs {costPerDollar} — {keep} stays with the mission. Your {responseRate} response is {responseWord} M+R's 0.05% median.",
      actions: [
        "<b>Squeeze the click rate before the budget.</b> A tenth of a point of click-through on {sends} emails is worth {tenBp} at this gift conversion. That is the lever you control inside the campaign; list size is next year's work.",
        "<b>Watch the gift conversion, not just the opens.</b> {giftConv} of the people who clicked gave. If that number is below your own history, the page or the ask is losing them, not the email.",
        "<b>Repeat it, then stop.</b> Two year-end campaigns at this cost per dollar is a budget line; five is fatigue. M+R counted {messages} messages per subscriber in the year, {fundraisingEmails} of them fundraising."
      ]
    },
    {
      key: "below",
      tone: "is-low",
      label: "Costs more than it raises",
      headline: "The campaign costs {cost} and raises {gross} — {loss} short before anything is banked.",
      body: "At {giftConv} of clickers giving and {avgGift} a gift, {sends} emails produce {donors} gifts. Covering {cost} at that gift size needs {giftsNeeded} gifts, which means a click-through rate of {beCtr} instead of {clickRate}. The other routes are fewer sends, a larger average gift, or a cheaper production.",
      actions: [
        "<b>Cut the cost before you cut the list.</b> {sendCost} of sending and {productionCost} of production are discretionary this month; a shorter series with the same list often keeps most of the revenue.",
        "<b>Raise the average gift, not the volume.</b> At {avgGift} a gift you need {giftsNeeded} gifts to break even. A suggested amount a tier higher on the donation page moves this faster than another email.",
        "<b>Check that the clicks are real.</b> {beCtr} is the click rate this campaign needs to break even. If your platform reports clicks far above what your donation page sees, the gap is bots or a misleading button, not donors."
      ]
    },
    {
      key: "none",
      tone: "is-mid",
      label: "No gifts at these rates",
      headline: "No gift comes out of the funnel at these inputs, {lossLine}.",
      body: "{sends} emails at {clickRate} click-through and {giftConv} of clickers giving round to fewer than one gift. {costSentence} {routeSentence}",
      actions: [
        "<b>Test on a slice before the whole list.</b> A click rate of {clickRate} on the full file is a guess; on 2,000 names it is a measurement, and it costs a fraction of {cost}.",
        "<b>Look at the last email that worked.</b> Its subject line, its ask and its landing page are the only evidence you have. Rebuild the series from that one rather than from a template.",
        "<b>Count the list you actually have.</b> {listSize} subscribers is the ceiling on one send; M+R's median programme mails {fundraisingEmails} fundraising appeals a year, and every one of them starts from a list this size."
      ]
    }
  ];

  function tierFor(gross, net, costPerDollar) {
    if (gross <= 0) return TIERS[3];
    if (net > 0 && costPerDollar <= 0.25) return TIERS[0];
    if (net > 0) return TIERS[1];
    return TIERS[2];
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var listSize = toNumber(input.listSize);
    var emails = toNumber(input.emails);
    var openRate = toNumber(input.openRate);
    var clickRate = toNumber(input.clickRate);
    var giftConv = toNumber(input.giftConv);
    var avgGift = toNumber(input.avgGift);
    var sendCost = toNumber(input.sendCost);
    var productionCost = toNumber(input.productionCost);
    var staffHours = toNumber(input.staffHours);
    var staffRate = toNumber(input.staffRate);

    if (isNaN(listSize) || listSize < 1) {
      errors.listSize = "Enter your email list size in people.";
    } else if (listSize > 50000000) {
      errors.listSize = "That is larger than this tool is built for.";
    }
    if (isNaN(emails) || emails < 1 || emails > 365) {
      errors.emails = "Enter how many emails the campaign sends, between 1 and 365.";
    }
    if (isNaN(openRate) || openRate < 0 || openRate > 100) {
      errors.openRate = "Use an open rate between 0 and 100.";
    }
    if (isNaN(clickRate) || clickRate < 0 || clickRate > 100) {
      errors.clickRate = "Use a click-through rate between 0 and 100.";
    }
    if (isNaN(giftConv) || giftConv < 0 || giftConv > 100) {
      errors.giftConv = "Use a share of clickers between 0 and 100.";
    }
    if (isNaN(avgGift) || avgGift <= 0) {
      errors.avgGift = "Enter the average gift in dollars.";
    }
    if (isNaN(sendCost) || sendCost < 0) {
      errors.sendCost = "Enter the platform and sending cost — 0 if your platform is free at this volume.";
    }
    if (isNaN(productionCost) || productionCost < 0) {
      errors.productionCost = "Enter the production cost — 0 if the creative is yours.";
    }
    if (isNaN(staffHours) || staffHours < 0) {
      errors.staffHours = "Enter the staff hours the campaign took — 0 to leave staff time out.";
    }
    if (isNaN(staffRate) || staffRate < 0) {
      errors.staffRate = "Enter the fully loaded hourly cost — 0 to leave staff time out.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    var sends = listSize * emails;
    var opens = sends * openRate / 100;
    var clicks = sends * clickRate / 100;
    var clickToOpen = opens > 0 ? clicks / opens * 100 : null;
    var donors = clicks * giftConv / 100;
    var gross = donors * avgGift;
    var staffValue = staffHours * staffRate;
    var cost = sendCost + productionCost + staffValue;
    var net = gross - cost;
    var costPerDollar = gross > 0 ? cost / gross : null;
    var keepRate = gross > 0 ? net / gross : null;
    var perThousand = sends > 0 ? gross / sends * 1000 : 0;
    var perSubscriber = gross / listSize;
    var responseRate = sends > 0 ? donors / sends * 100 : 0;
    var roi = cost > 0 ? net / cost * 100 : null;

    var giftsNeeded = cost / avgGift;
    var beClickRate = (giftConv > 0 && sends > 0) ? (giftsNeeded / (giftConv / 100)) / sends * 100 : null;
    var beGiftConv = clicks > 0 ? giftsNeeded / clicks * 100 : null;
    var beAvgGift = donors > 0 ? cost / donors : null;

    /* Sensitivity: revenue and net as the click-through rate moves, holding
       the gift conversion and the average gift. This is what the chart plots. */
    var trend = [];
    var lo = Math.max(0.02, Math.min(clickRate * 0.4, beClickRate !== null ? beClickRate * 0.55 : clickRate * 0.4));
    var hi = Math.max(lo + 0.4, clickRate * 2.4, beClickRate !== null ? beClickRate * 1.5 : 0);
    for (var i = 0; i < HORIZON_STEPS; i++) {
      var ctr = lo + (hi - lo) * i / (HORIZON_STEPS - 1);
      var clicksAt = sends * ctr / 100;
      var grossAt = clicksAt * giftConv / 100 * avgGift;
      trend.push({ ctr: ctr, gross: grossAt, net: grossAt - cost });
    }

    /* Benchmarks, read as comparisons rather than targets. */
    var vsPerThousand = perThousand / BENCH.revenuePer1000;
    var vsPerSubscriber = perSubscriber / BENCH.revenuePerSubscriber;
    var vsResponse = responseRate / BENCH.response;
    var impliedAnnual = gross / (BENCH.decemberShare / 100);

    var tier = tierFor(gross, net, costPerDollar === null ? 1 : costPerDollar);
    var copyMap = {
      listSize: Math.round(listSize).toLocaleString("en-US"),
      emails: Math.round(emails).toLocaleString("en-US"),
      sends: Math.round(sends).toLocaleString("en-US"),
      opens: Math.round(opens).toLocaleString("en-US"),
      clicks: Math.round(clicks).toLocaleString("en-US"),
      donors: donors >= 10 ? Math.round(donors).toLocaleString("en-US") : donors.toFixed(1),
      openRate: openRate.toFixed(openRate % 1 === 0 ? 0 : 1),
      clickRate: clickRate.toFixed(2) + "%",
      giftConv: giftConv.toFixed(giftConv % 1 === 0 ? 0 : 1) + "%",
      avgGift: money2(avgGift),
      gross: money(gross),
      cost: money(cost),
      sendCost: money(sendCost),
      productionCost: money(productionCost),
      net: (net >= 0 ? "" : "−") + money(Math.abs(net)),
      loss: money(Math.abs(net)),
      costPerDollar: costPerDollar !== null ? cents(costPerDollar) : "—",
      keep: keepRate !== null ? cents(Math.max(0, keepRate)) : "$0.00",
      perThousand: money2(perThousand),
      perSubscriber: money2(perSubscriber),
      responseRate: responseRate.toFixed(responseRate < 0.1 ? 3 : 2) + "%",
      responseWord: responseRate >= BENCH.response ? "above" : "below",
      beCtr: beClickRate !== null ? beClickRate.toFixed(2) + "%" : "—",
      beGiftConv: beGiftConv !== null ? Math.min(100, beGiftConv).toFixed(1) + "%" : "—",
      giftsNeeded: giftsNeeded >= 10 ? Math.round(giftsNeeded).toLocaleString("en-US") : giftsNeeded.toFixed(1),
      /* With no cost entered there is nothing to cover, so the loss language
         of the no-gifts tier would be describing a spend that does not
         exist. */
      lossLine: cost > 0 ? "so the cost is a pure loss" : "and nothing has been spent on it",
      costSentence: cost > 0
        ? "Covering " + money(cost) + " at " + money2(avgGift) + " a gift needs " + (giftsNeeded >= 10 ? Math.round(giftsNeeded).toLocaleString("en-US") : giftsNeeded.toFixed(1)) + " gifts, so the campaign has to find that many before it costs nothing at all."
        : "Nothing has been spent on it, so there is no cost to cover — and no revenue either.",
      routeSentence: cost > 0
        ? "The routes back are more clicks, a higher share of clickers giving, or a bigger average gift."
        : "Enter the click-through rate, the share of clickers who give and the average gift as you expect them, and the funnel will price them.",
      tenBp: money(sends * 0.001 * (giftConv / 100) * avgGift),
      fundraisingEmails: String(BENCH.fundraisingEmailsPerSub),
      messages: String(BENCH.messagesPerSub),
      desktopRate: BENCH.donationRateDesktop + "%",
      mobileRate: BENCH.donationRateMobile + "%"
    };

    return {
      ok: true,
      errors: {},
      inputs: {
        listSize: listSize,
        emails: emails,
        openRate: openRate,
        clickRate: clickRate,
        giftConv: giftConv,
        avgGift: avgGift,
        sendCost: sendCost,
        productionCost: productionCost,
        staffHours: staffHours,
        staffRate: staffRate
      },
      sends: sends,
      opens: opens,
      clicks: clicks,
      clickToOpen: clickToOpen,
      donors: donors,
      gross: gross,
      staffValue: staffValue,
      cost: cost,
      net: net,
      costPerDollar: costPerDollar,
      keepRate: keepRate,
      perThousand: perThousand,
      perSubscriber: perSubscriber,
      responseRate: responseRate,
      roi: roi,
      giftsNeeded: giftsNeeded,
      beClickRate: beClickRate,
      beGiftConv: beGiftConv,
      beAvgGift: beAvgGift,
      trend: trend,
      trendRange: { lo: lo, hi: hi },
      comparison: {
        perThousand: vsPerThousand,
        perSubscriber: vsPerSubscriber,
        response: vsResponse,
        impliedAnnual: impliedAnnual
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
    DERIVED_GIFT_CONV: DERIVED_GIFT_CONV,
    MID_GIFT: MID_GIFT,
    compute: compute,
    toNumber: toNumber,
    money: money,
    money2: money2
  };
});
