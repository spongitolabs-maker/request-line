// The Request Line settings. This is the only file you need to edit to set it up.
// Firebase web config is safe to publish: the security rules (database.rules.json) are what protect the data.
window.RL_CONFIG = {
  // Firebase console → Project settings → Your apps → Web app → "firebaseConfig"
  firebase: {
    apiKey: "PASTE_API_KEY",
    authDomain: "PASTE_PROJECT.firebaseapp.com",
    projectId: "PASTE_PROJECT",
    databaseURL: "https://PASTE_PROJECT-default-rtdb.firebaseio.com",
    storageBucket: "PASTE_PROJECT.firebasestorage.app",
    messagingSenderId: "PASTE",
    appId: "PASTE"
  },

  // Spotify developer app Client ID (optional). Leave "" to hide the Spotify panel on the DJ console.
  spotifyClientId: "",

  // Shown on the guest page after someone sends a request.
  instagram: "justplaymusic.nyc",

  // Seconds a guest has to wait between requests. Must match the rule in database.rules.json (15000 ms).
  cooldownSeconds: 15
};
