// The Request Line settings. This is the only file you need to edit to set it up.
// Firebase web config is safe to publish: the security rules (database.rules.json) are what protect the data.
window.RL_CONFIG = {
  // Firebase console → Project settings → Your apps → Web app → "firebaseConfig"
  firebase: {
    apiKey: "AIzaSyCOoVqFB-idQoAhHjUeYDjisYG2u6Z2_Ow",
    authDomain: "jpm-request-line.firebaseapp.com",
    projectId: "jpm-request-line",
    databaseURL: "https://jpm-request-line-default-rtdb.firebaseio.com",
    storageBucket: "jpm-request-line.firebasestorage.app",
    messagingSenderId: "154544499677",
    appId: "1:154544499677:web:ef82649c3b44ecd7d06434"
  },

  // Spotify developer app Client ID (optional). Leave "" to hide the Spotify panel on the DJ console.
  spotifyClientId: "",

  // Shown on the guest page after someone sends a request.
  instagram: "justplaymusic.nyc",

  // Seconds a guest has to wait between requests. Must match the rule in database.rules.json (15000 ms).
  cooldownSeconds: 15
};
