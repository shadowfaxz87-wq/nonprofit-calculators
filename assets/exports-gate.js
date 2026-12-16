/* ==========================================================================
   Export gate — three free exports a day, lifted by a newsletter unlock
   Storage is the visitor's own browser (localStorage). There is no server and
   no account, so this is a nudge rather than a wall: it is counted per browser
   and resets at local midnight.

   Exports of the same draft are counted once, so re-copying something you
   already exported does not cost a second one.
   ========================================================================== */

(function (root) {
  "use strict";

  var LIMIT = 3;
  var KEY_STATE = "nc.exports.v1";
  var KEY_UNLOCK = "nc.exports.unlock.v1";
  var memory = {};

  function readRaw(key) {
    try { return root.localStorage.getItem(key); } catch (e) { return memory[key] || null; }
  }
  function writeRaw(key, value) {
    try { root.localStorage.setItem(key, value); } catch (e) { memory[key] = value; }
  }
  function removeRaw(key) {
    try { root.localStorage.removeItem(key); } catch (e) { delete memory[key]; }
  }

  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    if (m.length < 2) m = "0" + m;
    if (day.length < 2) day = "0" + day;
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function hash(text) {
    var h = 5381;
    var s = String(text || "");
    for (var i = 0; i < s.length; i++) {
      h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    }
    return (h >>> 0).toString(36);
  }

  function loadState() {
    var raw = readRaw(KEY_STATE);
    var parsed = null;
    if (raw) {
      try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    }
    if (!parsed || parsed.day !== today()) {
      parsed = { day: today(), used: 0, seen: {} };
    }
    if (typeof parsed.used !== "number" || parsed.used < 0) parsed.used = 0;
    if (!parsed.seen || typeof parsed.seen !== "object") parsed.seen = {};
    return parsed;
  }

  function saveState(state) {
    writeRaw(KEY_STATE, JSON.stringify(state));
  }

  function unlockInfo() {
    var raw = readRaw(KEY_UNLOCK);
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.at) return parsed;
    } catch (e) { /* ignore */ }
    return null;
  }

  function isUnlocked() { return unlockInfo() !== null; }

  function status() {
    var state = loadState();
    var unlocked = isUnlocked();
    return {
      unlocked: unlocked,
      used: state.used,
      limit: LIMIT,
      remaining: Math.max(0, LIMIT - state.used),
      unlock: unlockInfo(),
      day: state.day
    };
  }

  /* Two-step on purpose: check first, do the work, then record. A copy that
     fails in the browser must not cost the visitor an export. */
  function allows(text) {
    if (isUnlocked()) return { ok: true, counted: false };
    var state = loadState();
    if (state.seen[hash(text)]) return { ok: true, counted: false };
    if (state.used >= LIMIT) {
      return { ok: false, reason: "limit", used: state.used, remaining: 0, limit: LIMIT };
    }
    return { ok: true, counted: true, remaining: LIMIT - state.used };
  }

  function record(text) {
    if (isUnlocked()) return { counted: false, unlocked: true };
    var state = loadState();
    var h = hash(text);
    if (state.seen[h]) return { counted: false, used: state.used };
    state.seen[h] = 1;
    state.used += 1;
    saveState(state);
    return { counted: true, used: state.used, remaining: Math.max(0, LIMIT - state.used) };
  }

  function unlock(email) {
    var info = { email: String(email || "").trim(), at: new Date().toISOString().slice(0, 10) };
    writeRaw(KEY_UNLOCK, JSON.stringify(info));
    return info;
  }

  function forget() { removeRaw(KEY_UNLOCK); }

  root.NCExports = {
    LIMIT: LIMIT,
    status: status,
    allows: allows,
    record: record,
    unlock: unlock,
    forget: forget,
    isUnlocked: isUnlocked,
    today: today,
    hash: hash
  };
})(typeof globalThis !== "undefined" ? globalThis : this);
