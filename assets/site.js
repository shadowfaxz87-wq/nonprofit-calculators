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
    updated: "16 December 2026"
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

    var year = document.querySelector("[data-year]");
    if (year) year.textContent = "2026";
  });
})();
