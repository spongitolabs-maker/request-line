// Shared code for the guest page, the venue screen and the DJ console.
(function () {
  const C = window.RL_CONFIG || {};
  const RL = (window.RL = {});

  RL.config = C;
  RL.configured = !!(C.firebase && C.firebase.apiKey && !/PASTE/.test(C.firebase.apiKey));

  // The ladder: how many different people asked for the same song.
  RL.TIERS = [
    { n: 50, label: "Crowd fave", cls: "t50" },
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

  // ---------- Songs only come from streaming services ----------
  // Search: Apple Music catalog (free, no key). Links: Apple Music, Spotify, SoundCloud, YouTube Music.
  RL.SOURCES = { apple: "Apple Music", spotify: "Spotify", soundcloud: "SoundCloud", youtube: "YouTube Music" };

  // "Song (feat. X) [Remastered]" -> "Song"
  RL.cleanTitle = (t) => String(t || "")
    .replace(/\s*[([](feat\.?|ft\.?|featuring|with)\s[^)\]]*[)\]]/gi, "")
    .replace(/\s*[([][^)\]]*(official|video|audio|lyrics?|visuali[sz]er|remaster(ed)?|explicit|clean)[^)\]]*[)\]]/gi, "")
    .replace(/\s+-\s+(remaster(ed)?|single version|radio edit)(\s+\d{4})?$/i, "")
    .replace(/\s{2,}/g, " ").trim().slice(0, 80);

  const getJSON = async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error("http " + r.status);
    return r.json();
  };
  const fromApple = (x) => ({
    title: RL.cleanTitle(x.trackName), artist: String(x.artistName || "").slice(0, 80),
    src: "apple", url: String(x.trackViewUrl || "").replace(/[?&]uo=\d+/, "").slice(0, 300),
    art: String(x.artworkUrl100 || "").slice(0, 300)
  });

  RL.searchSongs = async function (q) {
    const d = await getJSON("https://itunes.apple.com/search?entity=song&limit=12&country=us&term=" + encodeURIComponent(q));
    const seen = new Set();
    return (d.results || []).filter((x) => x.kind === "song").map(fromApple).filter((s) => {
      const k = RL.songKey(s.title, s.artist);
      if (!s.title || !s.artist || seen.has(k)) return false;
      seen.add(k); return true;
    }).slice(0, 8);
  };

  // Turn a pasted link into a song. Throws Error with a guest-facing message.
  RL.songFromLink = async function (raw) {
    let u;
    try { u = new URL(String(raw).trim().match(/https?:\/\/\S+/)[0]); } catch (e) { throw new Error("That doesn't look like a link."); }
    const host = u.hostname.replace(/^(www|m)\./, "");
    const clean = "https://" + host + u.pathname.replace(/\/+$/, "");

    if (host === "music.apple.com" || host === "itunes.apple.com") {
      const id = u.searchParams.get("i") || (/\/song\//.test(u.pathname) && u.pathname.split("/").pop());
      if (!id || !/^\d+$/.test(id)) throw new Error("Send a link to one song, not an album or playlist.");
      const d = await getJSON("https://itunes.apple.com/lookup?country=us&id=" + id);
      const x = (d.results || []).find((r) => r.kind === "song");
      if (!x) throw new Error("Couldn't find that song on Apple Music.");
      return fromApple(x);
    }

    if (host === "open.spotify.com" || host === "play.spotify.com") {
      const m = u.pathname.match(/\/track\/([A-Za-z0-9]+)/);
      if (!m) throw new Error("Send a link to one song, not an album or playlist.");
      const url = "https://open.spotify.com/track/" + m[1];
      const d = await getJSON("https://open.spotify.com/oembed?url=" + encodeURIComponent(url));
      const title = RL.cleanTitle(d.title);
      if (!title) throw new Error("Couldn't read that Spotify link.");
      // Spotify's public preview gives the title only: find the artist in the Apple catalog.
      let artist = "";
      try {
        const hits = await RL.searchSongs(title);
        const hit = hits.find((s) => RL.songKey(s.title, "") === RL.songKey(title, ""));
        if (hit) artist = hit.artist;
      } catch (e) {}
      return { title, artist, src: "spotify", url, art: String(d.thumbnail_url || "").slice(0, 300), needsArtist: !artist };
    }

    if (host === "soundcloud.com") {
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length < 2 || ["sets", "likes", "reposts", "tracks", "albums"].includes(parts[1])) throw new Error("Send a link to one track, not a playlist or profile.");
      const d = await getJSON("https://soundcloud.com/oembed?format=json&url=" + encodeURIComponent(clean));
      const artist = String(d.author_name || "").slice(0, 80);
      let title = String(d.title || "");
      if (artist && title.endsWith(" by " + artist)) title = title.slice(0, -(" by " + artist).length);
      return { title: RL.cleanTitle(title), artist, src: "soundcloud", url: clean.slice(0, 300), art: String(d.thumbnail_url || "").slice(0, 300) };
    }

    if (host === "music.youtube.com" || host === "youtube.com" || host === "youtu.be") {
      const id = host === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v");
      if (!id || !/^[\w-]{6,20}$/.test(id)) throw new Error("Send a link to one song, not a playlist or channel.");
      const url = "https://music.youtube.com/watch?v=" + id;
      const d = await getJSON("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id));
      let title = String(d.title || ""), artist = String(d.author_name || "");
      if (/ - Topic$/.test(artist)) artist = artist.replace(/ - Topic$/, "");
      else if (title.includes(" - ")) { const i = title.indexOf(" - "); artist = title.slice(0, i); title = title.slice(i + 3); }
      return { title: RL.cleanTitle(title), artist: artist.trim().slice(0, 80), src: "youtube", url, art: String(d.thumbnail_url || "").slice(0, 300) };
    }

    throw new Error("Use a link from Apple Music, Spotify, SoundCloud or YouTube Music.");
  };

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
            src: s.info.src || "",
            url: s.info.url || "",
            art: s.info.art || "",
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
