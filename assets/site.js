/* ==========================================================================
   Site config + shared UI
   The author identity lives here and nowhere else. To publish under a
   different name, change `author` below; every page picks it up.
   ========================================================================== */

(function () {
  "use strict";

  var NC = {
    author: {
      name: "Peter Song",
      initials: "PS",
      role: "Nine years in nonprofit fundraising and marketing",
      line: "Written and reviewed by Peter Song, a nine-year nonprofit fundraising and marketing lead.",
      short: "Peter Song"
    },
    site: "Nonprofit Calculators",
    contact: "hello@nonprofitcalculators.com",
    updated: "16 December 2026",

    /* Newsletter — the export unlock and the signup row above the footer.
         status "connected": the address is POSTed to `endpoint` (a Cloudflare
           Worker) which adds it to the Resend audience for this domain.
         status "not_connected": nothing is transmitted; say so in the copy.
       See work/side-project/NEWSLETTER-HOOK.md before changing this. */
    newsletter: {
      status: "connected",
      provider: "resend",
      endpoint: "https://nc-subscribe.nonprofitcalc.workers.dev/",
      emailField: "email",
      listId: "ef957468-bea6-461b-842f-c53d354519ce"
    },

    /* Footer credit line "Built by Peter's LaB." — set to false to remove it
       from every page. Code-safe name for the studio: peterslab */
    builtBy: true
  };

  window.NC = NC;

  function ready(fn) {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", fn);
    } else {
      fn();
    }
  }

  ready(function () {
    var nodes = document.querySelectorAll("[data-author]");
    for (var i = 0; i < nodes.length; i++) {
      var key = nodes[i].getAttribute("data-author");
      if (key && NC.author[key]) nodes[i].textContent = NC.author[key];
    }

    if (!NC.builtBy) {
      var credits = document.querySelectorAll("[data-builtby]");
      for (var j = 0; j < credits.length; j++) credits[j].parentNode.removeChild(credits[j]);
    }

    var year = document.querySelector("[data-year]");
    if (year) year.textContent = "2026";
  });
})();
