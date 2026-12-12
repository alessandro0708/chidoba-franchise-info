(function () {
  "use strict";

  var cfg = window.CHIDOBA_CONFIG || {};
  var NAMES = { info: "Info", aktion: "Aktion", feiertag: "Feiertag", dringend: "Dringend" };
  var FILTERS = [["alle", "Alle"], ["info", "Infos"], ["aktion", "Aktionen"], ["feiertag", "Feiertage"], ["dringend", "Dringend"]];

  var sb = null;
  var state = {
    email: "", ich: null, zentrale: false, filter: "alle",
    meldungen: [], gelesen: [], rueck: [], standorte: []
  };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt != null) e.textContent = txt;
    return e;
  }
  function show(id, on) { $(id).hidden = !on; }
  function msg(text, isErr) {
    var m = $("msg");
    if (!text) { m.hidden = true; return; }
    m.textContent = text; m.className = "note" + (isErr ? " err" : ""); m.hidden = false;
  }
  function fehler(e) {
    console.error(e);
    msg("Das hat nicht geklappt: " + ((e && e.message) || "unbekannter Fehler") + ". Bitte später nochmal versuchen.", true);
  }
  function safeUrl(u) { return /^https:\/\/\S+$/i.test(u || ""); }
  function wann(iso) {
    var d = new Date(iso), jetzt = new Date();
    var heute = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
    var tag = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    var diff = Math.round((heute - tag) / 86400000);
    var zeit = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    if (diff === 0) return "Heute, " + zeit;
    if (diff === 1) return "Gestern, " + zeit;
    return d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
  }
  function bar(n, total, cls) {
    var b = el("div", "bar" + (cls ? " " + cls : ""));
    var i = document.createElement("i");
    i.style.width = (total ? Math.round(n / total * 100) : 0) + "%";
    b.appendChild(i);
    return b;
  }

  // ---------- Start ----------
  if (!window.supabase || !cfg.supabaseUrl || /DEIN-/.test(cfg.supabaseUrl + cfg.supabaseAnonKey)) {
    msg("Die App ist noch nicht mit der Datenbank verbunden. Bitte in config.js die Supabase-Adresse und den Schlüssel eintragen (siehe ANLEITUNG.md).", true);
    return;
  }
  sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  sb.auth.onAuthStateChange(function (_ev, session) {
    // Nach dem Klick auf den Anmelde-Link kommt die Sitzung hier an.
    setTimeout(function () { start(session); }, 0);
  });

  var gestartetFuer = null;
  function start(session) {
    var email = session && session.user && session.user.email ? session.user.email.toLowerCase() : "";
    if (email === gestartetFuer) return;
    gestartetFuer = email;
    state.email = email;
    show("app", false); show("nozugang", false);
    if (!email) { show("who", false); show("login", true); return; }
    show("login", false);
    $("who-name").textContent = "Angemeldet als " + email + " ·";
    show("who", true);
    laden();
  }

  // ---------- Anmeldung ----------
  $("login-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var email = $("login-email").value.trim();
    if (!email) return;
    var b = $("login-btn"); b.disabled = true;
    sb.auth.signInWithOtp({ email: email, options: { emailRedirectTo: location.origin + location.pathname } })
      .then(function (r) {
        b.disabled = false;
        if (r.error) return fehler(r.error);
        msg("Wir haben dir einen Anmelde-Link an " + email + " geschickt. Öffne die E-Mail auf diesem Gerät und tippe auf den Link.");
      });
  });
  $("logout").addEventListener("click", function () {
    sb.auth.signOut().then(function () { msg(""); });
  });

  // ---------- Daten laden ----------
  function laden() {
    return sb.from("standorte").select("*").order("name").then(function (r) {
      if (r.error) return fehler(r.error);
      state.standorte = r.data || [];
      state.ich = state.standorte.filter(function (s) { return s.email.toLowerCase() === state.email; })[0] || null;
      if (!state.ich) { show("nozugang", true); return; }
      state.zentrale = state.ich.rolle === "zentrale";
      $("who-name").textContent = "Angemeldet: " + (state.ich.name || state.email) + " ·";
      show("tabs", state.zentrale);
      show("app", true);
      return Promise.all([
        sb.from("meldungen").select("*").order("created_at", { ascending: false }),
        sb.from("gelesen").select("*"),
        sb.from("rueckmeldungen").select("*")
      ]).then(function (rs) {
        for (var i = 0; i < rs.length; i++) if (rs[i].error) return fehler(rs[i].error);
        state.meldungen = rs[0].data || [];
        state.gelesen = rs[1].data || [];
        state.rueck = rs[2].data || [];
        renderAlles();
      });
    }).catch(fehler);
  }

  function renderAlles() {
    renderFilters(); renderFeed();
    if (state.zentrale) { renderSent(); renderStandorte(); }
  }

  function habGelesen(id) {
    return state.gelesen.some(function (g) { return g.meldung_id === id && g.email.toLowerCase() === state.email; });
  }
  function meineRueck(id) {
    return state.rueck.filter(function (g) { return g.meldung_id === id && g.email.toLowerCase() === state.email; })[0];
  }

  // ---------- Partner-Ansicht ----------
  function renderFilters() {
    var f = $("filters"); f.textContent = "";
    FILTERS.forEach(function (x) {
      var b = el("button", null, x[1]);
      b.setAttribute("aria-pressed", String(state.filter === x[0]));
      b.onclick = function () { state.filter = x[0]; renderFilters(); renderFeed(); };
      f.appendChild(b);
    });
  }

  function renderFeed() {
    var f = $("feed"); f.textContent = "";
    var list = state.meldungen.filter(function (p) { return state.filter === "alle" || p.typ === state.filter; });
    if (!list.length) { f.appendChild(el("div", "empty", state.meldungen.length ? "Keine Meldungen in dieser Rubrik." : "Noch keine Meldungen.")); return; }
    list.forEach(function (p) {
      var gelesen = habGelesen(p.id);
      var c = el("div", "card" + (gelesen ? "" : " unread"));
      c.appendChild(el("span", "tag " + p.typ, NAMES[p.typ] || p.typ));
      c.appendChild(el("h3", null, p.titel));
      if (p.text) c.appendChild(el("p", null, p.text));
      if (p.link_url && safeUrl(p.link_url)) {
        var a = el("a", "btn ghost", "↗ " + (p.link_text || "Link öffnen"));
        a.href = p.link_url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.style.marginBottom = "8px";
        c.appendChild(a);
      }
      c.appendChild(el("div", "meta", wann(p.created_at)));
      if (p.rueckmeldung) replyBox(p, c, gelesen);
      else if (gelesen) c.appendChild(el("div", "done", "✓ Gelesen"));
      else {
        var b = el("button", "btn", "Gelesen bestätigen"); b.style.marginTop = "8px";
        b.onclick = function () { b.disabled = true; alsGelesen(p.id).then(renderAlles); };
        c.appendChild(b);
      }
      f.appendChild(c);
    });
  }

  function alsGelesen(id) {
    if (habGelesen(id)) return Promise.resolve();
    var row = { meldung_id: id, email: state.email };
    return sb.from("gelesen").insert(row).then(function (r) {
      if (r.error && r.error.code !== "23505") return fehler(r.error);
      state.gelesen.push({ meldung_id: id, email: state.email, gelesen_am: new Date().toISOString() });
    });
  }

  function replyBox(p, c, gelesen) {
    var r = el("div", "reply");
    var mein = meineRueck(p.id);
    if (mein) {
      r.appendChild(el("div", "done", "✓ Gemeldet: " + mein.status + (mein.zeiten ? ", " + mein.zeiten + " Uhr" : "")));
      var ä = el("button", "link", "Ändern");
      ä.onclick = function () { r.textContent = ""; form(mein); };
      r.appendChild(ä);
      c.appendChild(r);
      return;
    }
    form(null);
    c.appendChild(r);

    function form(alt) {
      r.appendChild(el("strong", null, "Deine Rückmeldung"));
      var s = el("select");
      ["Geöffnet", "Verkürzt", "Geschlossen"].forEach(function (o) { s.appendChild(el("option", null, o)); });
      s.setAttribute("aria-label", "Status");
      if (alt) s.value = alt.status;
      var t = el("input"); t.placeholder = "Zeiten, z. B. 11:00–15:00"; t.maxLength = 100;
      t.style.marginTop = "8px"; t.setAttribute("aria-label", "Zeiten");
      if (alt && alt.zeiten) t.value = alt.zeiten;
      var b = el("button", "btn", "Rückmelden"); b.style.marginTop = "8px";
      b.onclick = function () {
        b.disabled = true;
        var row = { meldung_id: p.id, email: state.email, status: s.value, zeiten: t.value.trim() || null, gemeldet_am: new Date().toISOString() };
        sb.from("rueckmeldungen").upsert(row, { onConflict: "meldung_id,email" }).then(function (res) {
          if (res.error) { b.disabled = false; return fehler(res.error); }
          state.rueck = state.rueck.filter(function (x) { return !(x.meldung_id === p.id && x.email.toLowerCase() === state.email); });
          state.rueck.push(row);
          return alsGelesen(p.id);
        }).then(renderAlles);
      };
      r.appendChild(s); r.appendChild(t); r.appendChild(b);
    }
  }

  // ---------- WhatsApp ----------
  var APP_URL = location.origin + "/";
  function waText(p, erinnerung) {
    var t = erinnerung ? "Erinnerung von der chidoba-Zentrale" : "Neue Meldung von der chidoba-Zentrale";
    t += "\n\n*" + (NAMES[p.typ] || p.typ) + ": " + p.titel + "*";
    if (!erinnerung && p.text) t += "\n" + (p.text.length > 300 ? p.text.slice(0, 300) + " …" : p.text);
    t += "\n\n" + (p.rueckmeldung ? "Bitte in der Franchise-Info lesen und deine Öffnungszeiten melden:" : "Bitte in der Franchise-Info lesen und bestätigen:");
    t += "\n" + APP_URL;
    return t;
  }
  function waKnopf(p, erinnerung, label) {
    var a = el("a", "btn wa small", label);
    a.href = "https://wa.me/?text=" + encodeURIComponent(waText(p, erinnerung));
    a.target = "_blank"; a.rel = "noopener noreferrer";
    return a;
  }

  // ---------- Zentrale ----------
  function partner() { return state.standorte.filter(function (s) { return s.rolle === "partner"; }); }
  function nameZu(email) {
    var s = state.standorte.filter(function (x) { return x.email.toLowerCase() === email.toLowerCase(); })[0];
    return s ? s.name : email;
  }

  function renderSent() {
    var box = $("sent"); box.textContent = "";
    var ps = partner(), total = ps.length;
    $("f-send").textContent = "An alle " + total + " Partner senden";
    if (!state.meldungen.length) { box.appendChild(el("div", "empty", "Noch nichts gesendet.")); return; }
    state.meldungen.forEach(function (p) {
      var c = el("div", "card");
      c.appendChild(el("span", "tag " + p.typ, NAMES[p.typ] || p.typ));
      c.appendChild(el("h3", null, p.titel));
      c.appendChild(el("div", "meta", wann(p.created_at)));

      var leser = {};
      state.gelesen.forEach(function (g) { if (g.meldung_id === p.id) leser[g.email.toLowerCase()] = 1; });
      var nGelesen = ps.filter(function (s) { return leser[s.email.toLowerCase()]; }).length;
      c.appendChild(bar(nGelesen, total));
      c.appendChild(el("div", "meta", nGelesen + " von " + total + " haben es gelesen"));
      var fehlt = ps.filter(function (s) { return !leser[s.email.toLowerCase()]; });
      if (fehlt.length) {
        var d = el("details"); d.appendChild(el("summary", null, "Noch nicht gelesen (" + fehlt.length + ")"));
        var ul = el("ul", "rl"); fehlt.forEach(function (s) { ul.appendChild(el("li", null, s.name + (s.ansprechpartner ? " (" + s.ansprechpartner + ")" : ""))); });
        d.appendChild(ul); c.appendChild(d);
      }

      if (p.rueckmeldung) {
        var antw = state.rueck.filter(function (x) { return x.meldung_id === p.id; });
        var hat = {}; antw.forEach(function (a) { hat[a.email.toLowerCase()] = 1; });
        var nAntw = ps.filter(function (s) { return hat[s.email.toLowerCase()]; }).length;
        c.appendChild(bar(nAntw, total, "b2"));
        c.appendChild(el("div", "meta", nAntw + " von " + total + " haben ihre Zeiten gemeldet · " + (total - nAntw) + " offen"));
        if (antw.length) {
          var d2 = el("details"); d2.appendChild(el("summary", null, "Gemeldete Zeiten (" + antw.length + ")"));
          var ul2 = el("ul", "rl");
          antw.forEach(function (a) { ul2.appendChild(el("li", null, nameZu(a.email) + ": " + a.status + (a.zeiten ? ", " + a.zeiten : ""))); });
          d2.appendChild(ul2); c.appendChild(d2);
        }
        var offen = ps.filter(function (s) { return !hat[s.email.toLowerCase()]; });
        if (offen.length) {
          var d3 = el("details"); d3.appendChild(el("summary", null, "Noch keine Rückmeldung (" + offen.length + ")"));
          var ul3 = el("ul", "rl"); offen.forEach(function (s) { ul3.appendChild(el("li", null, s.name)); });
          d3.appendChild(ul3); c.appendChild(d3);
        }
      }

      var ac = el("div", "actions");
      ac.appendChild(waKnopf(p, false, "Per WhatsApp teilen"));
      var offenGesamt = p.rueckmeldung
        ? ps.filter(function (s) { return !state.rueck.some(function (x) { return x.meldung_id === p.id && x.email.toLowerCase() === s.email.toLowerCase(); }); }).length
        : fehlt.length;
      if (offenGesamt) ac.appendChild(waKnopf(p, true, "Erinnerung per WhatsApp"));
      var del = el("button", "btn ghost small", "Meldung löschen");
      var bereit = false;
      del.onclick = function () {
        if (!bereit) { bereit = true; del.textContent = "Wirklich löschen? Nochmal tippen"; setTimeout(function () { bereit = false; del.textContent = "Meldung löschen"; }, 4000); return; }
        del.disabled = true;
        sb.from("meldungen").delete().eq("id", p.id).then(function (r) {
          if (r.error) return fehler(r.error);
          msg("Meldung gelöscht.");
          laden();
        });
      };
      ac.appendChild(del); c.appendChild(ac);
      box.appendChild(c);
    });
  }

  $("f").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var hint = $("f-hint");
    var titel = $("f-titel").value.trim();
    var lu = $("f-lurl").value.trim(), lt = $("f-ltxt").value.trim();
    if (!titel) { hint.textContent = "Bitte eine Überschrift eingeben."; return; }
    if (lu && !safeUrl(lu)) { hint.textContent = "Die Link-Adresse muss mit https:// beginnen."; return; }
    var row = {
      typ: $("f-typ").value, titel: titel, text: $("f-text").value.trim() || null,
      link_text: lu ? (lt || "Link öffnen") : null, link_url: lu || null,
      rueckmeldung: $("f-ant").checked, erstellt_von: state.email
    };
    var b = $("f-send"); b.disabled = true;
    sb.from("meldungen").insert(row).select().single().then(function (r) {
      b.disabled = false;
      if (r.error) return fehler(r.error);
      ["f-titel", "f-text", "f-ltxt", "f-lurl"].forEach(function (i) { $(i).value = ""; });
      $("f-ant").checked = false;
      hint.textContent = "Gesendet. Jetzt noch deine Partner per WhatsApp informieren: ";
      hint.appendChild(waKnopf(r.data, false, "Per WhatsApp teilen"));
      laden();
    });
  });

  function renderStandorte() {
    var list = $("s-list"); list.textContent = "";
    $("s-count").textContent = "Alle Standorte (" + partner().length + " Partner)";
    state.standorte.forEach(function (s) {
      var c = el("div", "card srow");
      var info = el("div");
      info.appendChild(el("strong", null, s.name));
      info.appendChild(el("small", null, (s.ansprechpartner ? s.ansprechpartner + " · " : "") + s.email + (s.rolle === "zentrale" ? " · Zentrale" : "")));
      c.appendChild(info);
      if (s.email.toLowerCase() !== state.email) {
        var del = el("button", "btn ghost small", "Entfernen");
        var bereit = false;
        del.onclick = function () {
          if (!bereit) { bereit = true; del.textContent = "Sicher?"; setTimeout(function () { bereit = false; del.textContent = "Entfernen"; }, 4000); return; }
          del.disabled = true;
          sb.from("standorte").delete().eq("id", s.id).then(function (r) {
            if (r.error) return fehler(r.error);
            laden();
          });
        };
        c.appendChild(del);
      }
      list.appendChild(c);
    });
  }

  $("s-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var row = {
      name: $("s-name").value.trim(), ansprechpartner: $("s-person").value.trim() || null,
      email: $("s-email").value.trim().toLowerCase(), rolle: $("s-rolle").value
    };
    if (!row.name || !row.email) return;
    sb.from("standorte").insert(row).then(function (r) {
      if (r.error) {
        if (r.error.code === "23505") { $("s-hint").textContent = "Diese E-Mail-Adresse ist schon eingetragen."; return; }
        return fehler(r.error);
      }
      ["s-name", "s-person", "s-email"].forEach(function (i) { $(i).value = ""; });
      $("s-hint").textContent = row.name + " wurde hinzugefügt. Die Person kann sich jetzt mit " + row.email + " anmelden.";
      laden();
    });
  });

  // ---------- Reiter ----------
  function tab(name) {
    ["p", "z", "s"].forEach(function (k) { $("t-" + k).setAttribute("aria-selected", String(k === name)); });
    show("partner", name === "p"); show("zentrale", name === "z"); show("standorte", name === "s");
  }
  $("t-p").onclick = function () { tab("p"); };
  $("t-z").onclick = function () { tab("z"); };
  $("t-s").onclick = function () { tab("s"); };
})();
