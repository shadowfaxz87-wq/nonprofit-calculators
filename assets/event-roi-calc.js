/* ==========================================================================
   Nonprofit Calculators — fundraising event ROI calculator
   Pure functions, no DOM. Loaded by the page and by the test harness.

   No sector benchmark is used on this page: no primary source publishes an
   event cost ratio, an average gala net or a staff cost per event, so none is
   invented here. Every figure below comes from the reader's own inputs; the
   bands are ours and labelled as such.
   ========================================================================== */

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.EventROICalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var YEARS = 3;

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

  function cents(ratio) {
    return "$" + ratio.toFixed(2);
  }

  function fill(template, map) {
    return template.replace(/\{(\w+)\}/g, function (m, key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : m;
    });
  }

  /* --- Tier content ------------------------------------------------------
     The bands are ours. They are set on the event's own arithmetic — what it
     keeps per dollar after staff time — not on a sector ratio, because no
     primary source publishes one.                                            */

  var TIERS = [
    {
      key: "strong",
      tone: "is-high",
      label: "Keeps most of what it raises",
      headline: "The event keeps {keep} of every dollar it raises, staff time included.",
      body: "Gross revenue of {gross} against {totalCost} in cost — {direct} of it cash, {staff} of it staff time — leaves {net}. That is {costPerDollar} spent to raise a dollar, and {netPer} of net per attendee across {attendees} people.",
      actions: [
        "<b>Bank the sponsorship before you set the ticket price.</b> {sponsorship} of the revenue here does not depend on attendance. If that money is confirmed early, it is the cushion the ticket target stands on — not a bonus at the end of the night.",
        "<b>Do not add a cost line to fix a margin this size.</b> At {costPerDollar} per dollar raised, the next improvement is attendance or price, not a cheaper venue. Put the money into the ask, the auction list or the follow-up.",
        "<b>Write the staff hours down where the board can see them.</b> {staffValue} of this event's cost never appears on an invoice. Reporting the event on cash alone overstates what it earned and teaches the next planner to under-staff it."
      ]
    },
    {
      key: "positive",
      tone: "is-high",
      label: "Raises more than it costs",
      headline: "It clears its costs, though {staff} of that margin is staff time nobody invoiced.",
      body: "Gross revenue of {gross} minus {totalCost} leaves {net}, or {keep} per dollar raised. Counted on cash costs alone it would look like {netCash}. The gap between the two numbers is the staff time the event consumed — hours that could otherwise have gone to donors who give without a ballroom.",
      actions: [
        "<b>Decide whether the hours are worth it.</b> The event spends {staffPerNet} of staff time for every dollar of net it earns — {staff} of payroll hours against {net} of net. If those hours are scarce in your team, an appeal to the same donors may earn more per hour.",
        "<b>Try price before volume.</b> {ticketSentence}. Raising the price by a tenth closes that faster than selling a tenth more seats, because catering and venue costs do not follow it.",
        "<b>Keep the staff number in the file.</b> The version of this event that looks profitable on cash alone is the version that gets repeated with a smaller team next year."
      ]
    },
    {
      key: "staffonly",
      tone: "is-mid",
      label: "Only pays if staff time is free",
      headline: "The event nets {netCash} on cash costs, and {net} once staff time is counted.",
      body: "Cash costs of {direct} are covered by {gross} of revenue, so the invoices balance and leave {netCash}. Add {staffValue} for {staffHours} staff hours at {staffRate} an hour and the event goes to {net}. It is not a loss in the bank account — it is a loss in the only budget that is genuinely fixed, which is people's time.",
      actions: [
        "<b>Put a price on the hours before repeating it.</b> {staffValue} is what the event cost in labour. If a volunteer or intern does those hours instead, the arithmetic changes — and so does the risk if they leave.",
        "<b>Find {beGap} before next year.</b> That is what the event has to gain in revenue, or lose in cost, before the staff hours pay for themselves. Sponsorship is usually the cheapest place to find it; a cheaper room is the second.",
        "<b>Ask what the hours would otherwise have raised.</b> If the same staff time went into a year-end email series or major-gift visits, would it bring in more than {netCash}? That comparison, not the invoice, decides whether the event earns its place."
      ]
    },
    {
      key: "loss",
      tone: "is-low",
      label: "Loses money before staff time",
      headline: "The event loses {lossCash} even before staff time is counted.",
      body: "Revenue of {gross} does not cover {direct} of cash costs, so every extra guest adds to the shortfall until the fixed costs are paid. Factor in {staffValue} of staff time and the real cost is {totalCost}, or {costPerDollar} per dollar raised. {ticketSentence}: at {ticketPrice} a ticket it brings in {ticketRevenue}.",
      actions: [
        "<b>Fix the fixed costs first.</b> Sponsorship, a cheaper room and a smaller catering guarantee are the only levers that move a gap this size — no raffle or auction item rescues a night that loses money before it opens.",
        "<b>Price the ticket above the cost per head.</b> Cash costs of {direct} spread over {attendees} people is about {costPerHead} a head. A ticket below that number makes every extra guest a loss, which is the wrong direction for a sold-out room.",
        "<b>Consider a different event, not a cheaper one.</b> {loss} is the size of the decision. Trimming {staffValue} of staff time does not close it; changing what the event is — a lunch, a house party, an appeal — might."
      ]
    },
    {
      key: "none",
      tone: "is-mid",
      label: "No revenue yet",
      headline: "There is no revenue entered, so the event is cost only.",
      body: "Costs come to {totalCost} — {direct} cash and {staffValue} of staff time — against no ticket, sponsorship or auction revenue. {ticketSentence}, and every dollar of it has to be raised before the event is worth running.",
      actions: [
        "<b>Start with the sponsorship line.</b> Money confirmed before the room is booked reduces how many tickets the event has to sell, and it is the line most events under-ask for.",
        "<b>Set the ticket price above the cost per head.</b> Cash costs of {direct} over {attendees} guests is {costPerHead} a head; a ticket under that number means every additional sale deepens the loss.",
        "<b>Decide what the event is for.</b> If it exists to raise money, the break-even count is the target. If it exists to steward donors, say so — and stop judging it on net revenue alone."
      ]
    }
  ];

  function tierFor(gross, net, netCash, costPerDollar) {
    if (gross <= 0) return TIERS[4];
    if (net > 0 && costPerDollar <= 0.35) return TIERS[0];
    if (net > 0) return TIERS[1];
    if (netCash > 0) return TIERS[2];
    return TIERS[3];
  }

  /* --- Main -------------------------------------------------------------- */

  function compute(input) {
    var errors = {};

    var attendees = toNumber(input.attendees);
    var ticketPrice = toNumber(input.ticketPrice);
    var sponsorship = toNumber(input.sponsorship);
    var otherRevenue = toNumber(input.otherRevenue);
    var venue = toNumber(input.venue);
    var catering = toNumber(input.catering);
    var production = toNumber(input.production);
    var materials = toNumber(input.materials);
    var otherDirect = toNumber(input.otherDirect);
    var staffHours = toNumber(input.staffHours);
    var staffRate = toNumber(input.staffRate);
    var revenueGrowth = toNumber(input.revenueGrowth);
    var costGrowth = toNumber(input.costGrowth);

    if (isNaN(attendees) || attendees < 1) {
      errors.attendees = "Enter the number of tickets sold or guests attending — at least one.";
    } else if (attendees > 1000000) {
      errors.attendees = "That is larger than this tool is built for.";
    }
    if (isNaN(ticketPrice) || ticketPrice < 0) {
      errors.ticketPrice = "Enter the average ticket price — leave it at 0 if tickets are free.";
    }
    if (isNaN(sponsorship) || sponsorship < 0) {
      errors.sponsorship = "Enter sponsorship revenue — 0 if there is none.";
    }
    if (isNaN(otherRevenue) || otherRevenue < 0) {
      errors.otherRevenue = "Enter auction, raffle, bar or merchandise revenue — 0 if none.";
    }
    [["venue", venue], ["catering", catering], ["production", production],
     ["materials", materials], ["otherDirect", otherDirect]].forEach(function (pair) {
      if (isNaN(pair[1]) || pair[1] < 0) errors[pair[0]] = "Enter a cost in dollars — 0 if this line does not apply.";
    });
    if (isNaN(staffHours) || staffHours < 0) {
      errors.staffHours = "Enter the staff hours the event consumed — 0 to leave staff time out.";
    }
    if (isNaN(staffRate) || staffRate < 0) {
      errors.staffRate = "Enter the fully loaded hourly cost of a staff hour — 0 to leave staff time out.";
    }
    if (isNaN(revenueGrowth) || revenueGrowth < -100 || revenueGrowth > 300) {
      errors.revenueGrowth = "Use a yearly change between −100% and 300%.";
    }
    if (isNaN(costGrowth) || costGrowth < -100 || costGrowth > 300) {
      errors.costGrowth = "Use a yearly change between −100% and 300%.";
    }

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    var ticketRevenue = attendees * ticketPrice;
    var gross = ticketRevenue + sponsorship + otherRevenue;
    var direct = venue + catering + production + materials + otherDirect;
    var staffValue = staffHours * staffRate;
    var totalCost = direct + staffValue;
    var net = gross - totalCost;
    var netCash = gross - direct;
    var costPerDollar = gross > 0 ? totalCost / gross : null;
    var cashCostPerDollar = gross > 0 ? direct / gross : null;
    var keepRate = gross > 0 ? net / gross : null;
    var costPerHead = attendees > 0 ? direct / attendees : null;
    var totalCostPerHead = attendees > 0 ? totalCost / attendees : null;
    var netPerAttendee = attendees > 0 ? net / attendees : null;
    var staffPerNet = net > 0 ? staffValue / net : null;

    /* Break-even: the ticket money the event still has to produce once the
       revenue that does not depend on attendance is counted in. */
    var need = totalCost - sponsorship - otherRevenue;
    var needCash = direct - sponsorship - otherRevenue;
    var beTickets = ticketPrice > 0 ? Math.max(0, need / ticketPrice) : null;
    var beTicketsCash = ticketPrice > 0 ? Math.max(0, needCash / ticketPrice) : null;
    var bePrice = attendees > 0 ? Math.max(0, need / attendees) : null;
    var beGap = net < 0 ? -net : 0;
    var ticketsShort = beTickets !== null ? Math.max(0, beTickets - attendees) : null;

    /* Three years of repeating the event, on the reader's own growth lines. */
    var rows = [];
    var cumRevenue = 0;
    var cumCost = 0;
    var cumNet = 0;
    for (var y = 1; y <= YEARS; y++) {
      var revenueY = gross * Math.pow(1 + revenueGrowth / 100, y - 1);
      var costY = totalCost * Math.pow(1 + costGrowth / 100, y - 1);
      var netY = revenueY - costY;
      cumRevenue += revenueY;
      cumCost += costY;
      cumNet += netY;
      rows.push({
        year: y,
        revenue: revenueY,
        cost: costY,
        net: netY,
        cumulative: cumNet,
        cumulativeCostPerDollar: cumRevenue > 0 ? cumCost / cumRevenue : null
      });
    }

    /* Price sensitivity: what break-even looks like if the ticket price moves. */
    var priceSteps = [];
    [0.8, 1, 1.2].forEach(function (mult) {
      var price = ticketPrice * mult;
      priceSteps.push({
        price: price,
        multiple: mult,
        tickets: price > 0 ? Math.max(0, need / price) : null,
        ticketsCash: price > 0 ? Math.max(0, needCash / price) : null
      });
    });

    var tier = tierFor(gross, net, netCash, costPerDollar === null ? 1 : costPerDollar);
    var copyMap = {
      gross: money(gross),
      ticketRevenue: money(ticketRevenue),
      sponsorship: money(sponsorship),
      other: money(otherRevenue),
      direct: money(direct),
      staff: money(staffValue),
      totalCost: money(totalCost),
      staffValue: money(staffValue),
      staffHours: Math.round(staffHours).toLocaleString("en-US"),
      staffRate: money2(staffRate),
      net: (net >= 0 ? "" : "−") + money(Math.abs(net)),
      netCash: (netCash >= 0 ? "" : "−") + money(Math.abs(netCash)),
      loss: money(Math.abs(net)),
      lossCash: money(Math.abs(netCash)),
      keep: keepRate !== null ? cents(Math.max(0, keepRate)) : "$0.00",
      costPerDollar: costPerDollar !== null ? cents(costPerDollar) : "—",
      cashCostPerDollar: cashCostPerDollar !== null ? cents(cashCostPerDollar) : "—",
      costPerHead: costPerHead !== null ? money2(costPerHead) : "—",
      netPer: (netPerAttendee !== null ? (netPerAttendee >= 0 ? "" : "−") + money(Math.abs(netPerAttendee)) : "—"),
      staffPerNet: staffPerNet !== null ? money2(staffPerNet) : "—",
      attendees: Math.round(attendees).toLocaleString("en-US"),
      ticketPrice: money2(ticketPrice),
      beTickets: beTickets !== null ? Math.ceil(beTickets).toLocaleString("en-US") : "—",
      bePrice: bePrice !== null ? money2(bePrice) : "—",
      beGap: money(beGap),
      ticketNeed: money(Math.max(0, need)),
      ticketSentence: need > 0
        ? "The ticket line has to bring in " + money(need) + " in total to cover everything else"
        : (sponsorship + otherRevenue > 0
          ? "Sponsorship and other income already cover the full cost, so every ticket sold is surplus"
          : "No ticket, sponsorship or other income is entered yet, so the whole cost is still to be raised"),
      ticketsShort: ticketsShort !== null ? Math.ceil(ticketsShort).toLocaleString("en-US") : "—"
    };

    return {
      ok: true,
      errors: {},
      inputs: {
        attendees: attendees,
        ticketPrice: ticketPrice,
        sponsorship: sponsorship,
        otherRevenue: otherRevenue,
        venue: venue,
        catering: catering,
        production: production,
        materials: materials,
        otherDirect: otherDirect,
        staffHours: staffHours,
        staffRate: staffRate,
        revenueGrowth: revenueGrowth,
        costGrowth: costGrowth
      },
      ticketRevenue: ticketRevenue,
      gross: gross,
      direct: direct,
      staffValue: staffValue,
      totalCost: totalCost,
      net: net,
      netCash: netCash,
      costPerDollar: costPerDollar,
      cashCostPerDollar: cashCostPerDollar,
      keepRate: keepRate,
      costPerHead: costPerHead,
      totalCostPerHead: totalCostPerHead,
      netPerAttendee: netPerAttendee,
      staffPerNet: staffPerNet,
      beTickets: beTickets,
      beTicketsCash: beTicketsCash,
      bePrice: bePrice,
      beGap: beGap,
      ticketsShort: ticketsShort,
      rows: rows,
      priceSteps: priceSteps,
      totals: {
        revenue: cumRevenue,
        cost: cumCost,
        net: cumNet,
        costPerDollar: cumRevenue > 0 ? cumCost / cumRevenue : null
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
    TIERS: TIERS,
    YEARS: YEARS,
    compute: compute,
    toNumber: toNumber,
    money: money,
    money2: money2,
    round: round
  };
});
