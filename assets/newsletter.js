/* ==========================================================================
   Newsletter form
   One form per page, posted to the Cloudflare Worker in NC.newsletter.endpoint
   (see NEWSLETTER-HOOK.md). The worker adds the address to the Resend audience.
   Nothing else on the page is affected; no cookie is set.
   ========================================================================== */

(function () {
  "use strict";

  var startedAt = Date.now();

  function config() {
    return (window.NC && window.NC.newsletter) || {};
  }

  function looksLikeEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
  }

  function setStatus(el, text, kind) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove("is-ok", "is-err");
    if (kind) el.classList.add(kind);
  }

  function wire(form) {
    var box = form.closest("[data-nl]") || form.parentNode;
    var status = box.querySelector("[data-nl-status]");
    var input = form.querySelector('input[name="email"]');
    var honey = form.querySelector('input[name="company"]');
    var button = form.querySelector('[data-nl-submit]');
    var nl = config();

    if (nl.status !== "connected" || !nl.endpoint) {
      /* The form is only rendered on a connected build; if it is not, say so
         rather than pretending an address went somewhere. */
      form.hidden = true;
      setStatus(status, "The newsletter form is not connected right now. Write to hello@nonprofitcalculators.com and you will be added by hand.", "is-err");
      return;
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var email = input ? input.value.trim() : "";

      if (!looksLikeEmail(email)) {
        setStatus(status, "That address looks incomplete. Check it and try again.", "is-err");
        if (input) input.focus();
        return;
      }

      if (button) {
        button.disabled = true;
        button.dataset.label = button.textContent;
        button.textContent = "Subscribing…";
      }
      setStatus(status, "Sending…", null);

      fetch(nl.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email,
          company: honey ? honey.value : "",
          elapsed: Date.now() - startedAt,
          source: location.pathname
        })
      })
        .then(function (res) {
          return res
            .json()
            .catch(function () {
              return {};
            })
            .then(function (body) {
              return { status: res.status, body: body };
            });
        })
        .then(function (r) {
          if (r.status === 200 && r.body && r.body.ok) {
            form.reset();
            setStatus(
              status,
              "You are on the list. The next note goes out when the next benchmark edition lands — nothing else will arrive.",
              "is-ok"
            );
            return;
          }
          if (r.body && r.body.error === "unsubscribed_earlier") {
            setStatus(
              status,
              "That address was unsubscribed from an earlier note, so we have left it alone. Reply to any old email or write to hello@nonprofitcalculators.com to come back.",
              "is-err"
            );
            return;
          }
          if (r.body && r.body.error === "rate_limited") {
            setStatus(status, "That is a lot of attempts in a short time. Try again in a few minutes.", "is-err");
            return;
          }
          if (r.body && r.body.error === "too_fast") {
            setStatus(status, "That went through faster than a person types. Press Subscribe once more.", "is-err");
            return;
          }
          if (r.body && r.body.error === "provider_error") {
            setStatus(status, "That address was not accepted. Check the spelling and try again, or write to hello@nonprofitcalculators.com.", "is-err");
            return;
          }
          setStatus(status, "That did not go through. Try again in a moment, or write to hello@nonprofitcalculators.com.", "is-err");
        })
        .catch(function () {
          setStatus(status, "That did not go through — check your connection and try again, or write to hello@nonprofitcalculators.com.", "is-err");
        })
        .then(function () {
          if (button) {
            button.disabled = false;
            button.textContent = button.dataset.label || "Subscribe";
          }
        });
    });
  }

  function init() {
    var forms = document.querySelectorAll("[data-nl-form]");
    for (var i = 0; i < forms.length; i++) wire(forms[i]);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
