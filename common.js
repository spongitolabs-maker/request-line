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
  // Search covers Apple Music + Deezer (Deezer carries most indie releases Apple is missing, same as Spotify).
  RL.SOURCES = { apple: "Apple Music", spotify: "Spotify", soundcloud: "SoundCloud", youtube: "YouTube Music", deezer: "Deezer" };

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

  // Deezer's API has no CORS, but it answers JSONP.
  RL.jsonp = (url, ms) => new Promise((res, rej) => {
    const cb = "rlj" + Date.now() + Math.floor(Math.random() * 1e6);
    const el = document.createElement("script");
    const done = () => { delete window[cb]; el.remove(); clearTimeout(t); };
    window[cb] = (d) => { done(); res(d); };
    el.onerror = () => { done(); rej(new Error("jsonp")); };
    const t = setTimeout(() => { done(); rej(new Error("timeout")); }, ms || 7000);
    el.src = url + "&output=jsonp&callback=" + cb;
    document.head.appendChild(el);
  });
  const fromDeezer = (x) => ({
    title: RL.cleanTitle(x.title), artist: String((x.artist && x.artist.name) || "").slice(0, 80),
    src: "deezer", url: String(x.link || "").slice(0, 300),
    art: String((x.album && x.album.cover_medium) || "").slice(0, 300)
  });
  const searchApple = async (q) => {
    const d = await getJSON("https://itunes.apple.com/search?entity=song&limit=10&country=us&term=" + encodeURIComponent(q));
    return (d.results || []).filter((x) => x.kind === "song").map(fromApple);
  };
  const searchDeezer = async (q) => {
    const d = await RL.jsonp("https://api.deezer.com/search?limit=10&q=" + encodeURIComponent(q));
    return (d.data || []).filter((x) => x.type === "track" && x.readable !== false).map(fromDeezer);
  };

  // Both catalogs at once; results alternate, one copy per song. Fails only if both fail.
  RL.searchSongs = async function (q) {
    const got = await Promise.allSettled([searchDeezer(q), searchApple(q)]);
    if (got.every((g) => g.status === "rejected")) throw new Error("search failed");
    const lists = got.map((g) => (g.status === "fulfilled" ? g.value : []));
    const out = [], seen = new Set();
    for (let i = 0; i < 10; i++) lists.forEach((l) => {
      const s = l[i];
      if (!s || !s.title || !s.artist) return;
      const k = RL.songKey(s.title, s.artist);
      if (seen.has(k)) return;
      seen.add(k); out.push(s);
    });
    return out.slice(0, 10);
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

  // ---------- Guests: contact, sign-up, history (private: only the guest and the DJs can read it) ----------
  // "@Some.One", "instagram.com/some.one/" -> "some.one"
  RL.normIg = (v) => {
    const s = String(v || "").trim().toLowerCase()
      .replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/^@/, "").replace(/[/?#].*$/, "");
    return /^[a-z0-9._]{1,30}$/.test(s) ? s : null;
  };
  // US numbers get +1; anything starting with + keeps its country code.
  RL.normPhone = (v) => {
    const raw = String(v || "").trim();
    const d = raw.replace(/\D/g, "");
    if (raw.startsWith("+")) return d.length >= 8 && d.length <= 15 ? "+" + d : null;
    if (d.length === 10) return "+1" + d;
    if (d.length === 11 && d[0] === "1") return "+" + d;
    return null;
  };
  RL.personRef = (uid) => RL.db.ref("people/" + uid);
  RL.hasContact = (p) => !!(p && (p.ig || (p.phone && p.name))); // IG alone, or name + phone

  // Google sign-in is blocked inside Instagram/Facebook/TikTok's own browsers.
  RL.inAppBrowser = /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|Snapchat/i.test(navigator.userAgent || "");

  // After signing in to an account that already existed, carry this phone's guest data over.
  async function mergeGuest(old) {
    const u = RL.auth.currentUser;
    if (!u) return;
    await u.getIdToken(true); // the database rules check the signed-in provider and email
    const cur = (await RL.personRef(u.uid).once("value")).val() || {};
    const up = { signedUp: true, updatedAt: RL.TS };
    if (u.email) up.email = u.email;
    if (!cur.createdAt) up.createdAt = (old && old.createdAt) || RL.TS;
    if (!cur.name && u.displayName) up.name = u.displayName.slice(0, 30);
    if (old) {
      ["ig", "phone", "name"].forEach((k) => { if (!cur[k] && old[k]) up[k] = old[k]; });
      if (cur.optIn == null && old.optIn != null) up.optIn = old.optIn;
      Object.entries(old.history || {}).forEach(([ev, songs]) =>
        Object.entries(songs || {}).forEach(([k, v]) => { if (!(cur.history && cur.history[ev] && cur.history[ev][k])) up["history/" + ev + "/" + k] = v; }));
    }
    await RL.personRef(u.uid).update(up);
  }
  async function readOwn() {
    const u = RL.auth.currentUser;
    return u ? (await RL.personRef(u.uid).once("value").catch(() => null))?.val() || null : null;
  }

  // Sign up / sign in with Google. A guest's anonymous session is upgraded in place, so their requests stay theirs.
  RL.signInGoogle = async function () {
    const provider = new firebase.auth.GoogleAuthProvider();
    const u = RL.auth.currentUser;
    const old = await readOwn();
    if (u && u.isAnonymous) {
      try { await u.linkWithPopup(provider); }
      catch (e) {
        if (e.code === "auth/credential-already-in-use" && e.credential) {
          await RL.auth.signInWithCredential(e.credential); // this Google account already has a Request Line account
        } else if (e.code === "auth/email-already-in-use" || e.code === "auth/account-exists-with-different-credential") {
          // The email already has an email-link / DJ password account. Signing in with Google would replace
          // that password, so send them to the email link, which signs into the same account safely.
          const err = new Error("use email link"); err.code = "rl/use-email-link"; throw err;
        } else throw e;
      }
    } else {
      await RL.auth.signInWithPopup(provider);
    }
    try { await mergeGuest(old); } catch (e) { console.warn("Request Line: saving sign-up details failed", e); }
  };

  // Email link: no password. The link opens /me, which finishes the sign-in.
  RL.sendEmailLink = async function (email) {
    const url = location.origin + location.pathname.replace(/[^/]*$/, "") + "me";
    await RL.auth.sendSignInLinkToEmail(email, { url, handleCodeInApp: true });
    try { localStorage.setItem("rl-signin-email", email); } catch (e) {}
  };
  RL.googleError = (e) => {
    const c = (e && e.code) || "";
    if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request") return "";
    if (c === "rl/use-email-link" || c === "auth/account-exists-with-different-credential") return "That email already has an account here. Use the email link below.";
    if (c === "auth/popup-blocked") return "Your browser blocked the Google window. Allow pop-ups, or use the email link.";
    return "Google sign-in didn't work (" + (c || "unknown") + "). Try the email link.";
  };
  RL.isEmailLink = () => RL.auth.isSignInWithEmailLink(location.href);
  RL.storedEmail = () => { try { return localStorage.getItem("rl-signin-email") || ""; } catch (e) { return ""; } };
  RL.finishEmailLink = async function (email) {
    const old = await readOwn();
    await RL.auth.signInWithEmailLink(email, location.href);
    try { localStorage.removeItem("rl-signin-email"); } catch (e) {}
    try { await mergeGuest(old); } catch (e) { console.warn("Request Line: saving sign-up details failed", e); }
  };

  // Wait for the first auth state; sign in anonymously only if nobody is signed in.
  RL.ready = () => new Promise((res) => {
    const off = RL.auth.onAuthStateChanged((u) => { off(); res(u); });
  });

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
