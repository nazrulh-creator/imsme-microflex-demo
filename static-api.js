/* Static replica shim for GitHub Pages.
 *
 * The imSME MicroFlex engine is a FastAPI service; GitHub Pages serves static
 * files only. This intercepts window.fetch before app.js loads and answers every
 * /v1/* call from api-data.json — a snapshot recorded from the real engine
 * (v0.40.2) running locally. Screens, decisions, explanations and audit traces
 * are the engine's own output, byte for byte. What cannot work is scoring a
 * brand-new applicant from arbitrary typed input: Submit returns the recorded
 * worked-sample decision, and governed mutations are inert.
 */
(function () {
  var DB = null;
  var realFetch = window.fetch.bind(window);
  var ready = realFetch("api-data.json", { cache: "force-cache" })
    .then(function (r) { return r.json(); })
    .then(function (d) { DB = d; console.info("[static] " + Object.keys(d).length + " recorded responses"); })
    .catch(function (e) { console.error("[static] snapshot failed to load", e); DB = {}; });

  function norm(input) {
    var u = typeof input === "string" ? input : (input && input.url) || "";
    try {
      var url = new URL(u, location.href);
      var p = url.pathname;
      var i = p.indexOf("/v1/");
      if (i >= 0) p = p.slice(i);
      return p + (url.search || "");
    } catch (e) { return u; }
  }

  function lookup(method, path) {
    var bare = path.split("?")[0];
    var qs = new URLSearchParams(path.split("?")[1] || "");
    var env = qs.get("env");
    var keys = [method + " " + path];
    if (env) keys.push(method + " " + bare + "?env=" + env);
    keys.push(method + " " + bare);
    keys.push(method + " " + bare + "?env=live");
    keys.push(method + " " + bare + "?env=test");
    for (var i = 0; i < keys.length; i++) {
      if (DB && Object.prototype.hasOwnProperty.call(DB, keys[i])) return DB[keys[i]];
    }
    return undefined;
  }

  function json(body, status) {
    return new Response(JSON.stringify(body === undefined ? {} : body), {
      status: status || 200,
      headers: { "Content-Type": "application/json" }
    });
  }

  window.fetch = function (input, init) {
    var method = ((init && init.method) || (input && input.method) || "GET").toUpperCase();
    var path = norm(input);
    if (path.indexOf("/v1/") !== 0) return realFetch(input, init);   // assets, PDFs
    return ready.then(function () {
      var hit = lookup(method, path);
      if (hit !== undefined) return json(hit);
      if (method !== "GET") {
        // governed mutations, resets and erases are inert in the replica
        console.info("[static] inert mutation:", method, path);
        return json({ status: "unavailable in the static replica", static_replica: true });
      }
      console.warn("[static] no recording for", method, path);
      return json({ detail: "Not recorded in the static replica" }, 404);
    });
  };
})();
