// Shared code for the guest page, the venue screen and the DJ console.
(function () {
  const C = window.RL_CONFIG || {};
  const RL = (window.RL = {});

  RL.config = C;
  RL.configured = !!(C.firebase && C.firebase.apiKey && !/PASTE/.test(C.firebase.apiKey));

  // The ladder: how many different people asked for the same song.
  RL.TIERS = [
    { n: 50, label: "Money pull up", cls: "t50" },
    { n: 25, label: "Run it back", cls: "t25" },
    { n: 10, label: "Played within 2 minutes", cls: "t10" },
    { n: 7, label: "Must play", cls: "t7" },
    { n: 5, label: "DJ is considering it", cls: "t5" },
    { n: 1, label: "Suggestion", cls: "t1" }
  ];
  RL.tier = (c) => RL.TIERS.find((t) => c >= t.n) || null;
  RL.nextTier = (c) => RL.TIERS.slice().reverse().find((t) => t.n > c) || null;

  // One key per song, so "Gal Dem Sugar" and "gal dem sugar " count together.
  RL.songKey = (title, artist) =>
    (String(title) + "--" + String(artist))
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " and ")
      .replace(/\s(feat\.?|ft\.?|featuring)\s[^-]*/g, " ")
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/-{3,}/g, "--")
      .replace(/^-+|-+$/g, "")
      .slice(0, 120);

  RL.init = function () {
    if (!RL.configured) return false;
    if (!firebase.apps.length) firebase.initializeApp(C.firebase);
    RL.db = firebase.database();
    RL.auth = firebase.auth();
    RL.TS = firebase.database.ServerValue.TIMESTAMP;
    return true;
  };

  RL.watchCurrent = (cb) => RL.db.ref("current").on("value", (s) => cb(s.val()));

  // Live view of one night: settings + every song with its unique-request count.
  RL.watchNight = function (ev, cb) {
    const base = RL.db.ref("events/" + ev);
    let settings = {}, songs = {}, votes = {};
    const emit = () => {
      const list = Object.keys(songs)
        .filter((k) => songs[k] && songs[k].info)
        .map((k) => {
          const v = votes[k] || {};
          const times = Object.values(v).filter((x) => typeof x === "number").sort((a, b) => a - b);
          const s = songs[k];
          return {
            key: k,
            title: s.info.title,
            artist: s.info.artist,
            firstName: s.info.firstName || "",
            firstAt: s.info.firstAt || 0,
            state: s.state || {},
            count: times.length,
            times,
            voters: v
          };
        })
        .sort((a, b) => b.count - a.count || a.firstAt - b.firstAt);
      cb({ settings, songs: list });
    };
    const refs = [
      [base.child("settings"), (s) => { settings = s.val() || {}; emit(); }],
      [base.child("songs"), (s) => { songs = s.val() || {}; emit(); }],
      [base.child("votes"), (s) => { votes = s.val() || {}; emit(); }]
    ];
    refs.forEach(([r, f]) => r.on("value", f));
    return () => refs.forEach(([r, f]) => r.off("value", f));
  };

  // Small DOM helper that only ever sets text, never HTML.
  RL.h = function (tag, attrs, ...kids) {
    const el = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else if (k === "style") el.style.cssText = v;
      else el.setAttribute(k, v === true ? "" : v);
    });
    kids.flat().forEach((c) => {
      if (c == null || c === false) return;
      el.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
    });
    return el;
  };

  RL.notSetUp = function (where) {
    where.replaceChildren(
      RL.h("div", { class: "notice" },
        RL.h("b", {}, "Not set up yet."),
        " Paste the Firebase config into config.js (see README).")
    );
  };

  RL.guestUrl = () => location.href.replace(/(screen|dj)\.html.*$/, "").replace(/[?#].*$/, "");
})();
