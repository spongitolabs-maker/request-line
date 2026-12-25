# The Request Line

JPM's song request system: "We play what you want, and what we wanna play."
v2 of [Chief Kivv's song request page](https://github.com/chiefkivv/SONGREQUEST).

## Pages
| Page | Who uses it |
|---|---|
| `index.html` | Guests. Scan the QR code, request a song, or tap "Me too" on a song already on the list. |
| `screen.html` | The venue screen (TV or projector). Live leaderboard, QR code, shout-out for the first person who requested the top song. |
| `dj.html` | The DJs. Sign in, start a night, open or close requests, mark songs played, remove troll requests, send songs to a Spotify playlist. |
| `me.html` | My requests: a guest's history across parties, their IG / phone / opt-in, and sign up (Google or email link). |

## How the count works
Each person counts once per song (one anonymous ID per phone). The ladder:

| People | What happens |
|---|---|
| 1 | Suggestion |
| 5 | The DJ is considering it |
| 7 | The DJ has to play it |
| 10 | Played within 2 minutes (the DJ console shows a countdown) |
| 25 | Run it back |
| 50 | Crowd fave |
| $10 tip | Money pull up (skips the line) |

No spamming: one request every 15 seconds per person, enforced by the database, not only the page.

## Setup (once)
1. **Firebase project.** At console.firebase.google.com, create a project (use the JPM Google account).
2. **Add a Web app** (Project settings → Your apps → `</>`). Copy the `firebaseConfig` values into `config.js`.
3. **Realtime Database** → Create database. Then the **Rules** tab → paste `database.rules.json` → Publish.
4. **Authentication** → Sign-in method → turn on **Anonymous** and **Email/Password**.
5. **Authentication → Settings → Authorized domains** → add `spongitolabs-maker.github.io`.
6. **DJ accounts.** Authentication → Users → Add user for each DJ (email + password). Copy each user's **UID**.
   In Realtime Database → Data, add a `djs` node with one child per DJ: key = the UID, value = `true`.
   (Signing in to `dj.html` with an account that isn't listed shows its UID so you can add it.)
7. **Spotify (optional).** At developer.spotify.com, create an app. Redirect URI:
   `https://spongitolabs-maker.github.io/request-line/dj.html`. Put the Client ID in `config.js`.
   In the app's User Management, add the Spotify accounts of the DJs who will connect.

## On the night
1. A DJ opens `dj.html`, signs in, names the night and taps **Start a new night**.
2. Open `screen.html` on the venue screen.
3. Tap **Open requests**. Guests scan the QR code on the screen or the flyer.
4. Mark songs **Played** as they go. **Remove** hides troll requests.
5. **Close requests** at the end. The night stays saved in the database.

## Notes
- The Firebase web config in `config.js` is meant to be public. The rules are what protect the data: guests can only add requests, only DJs can change or remove anything.
- Spotify streams inside Serato DJ Pro, Lite and iOS with Spotify Premium (back since Sept 2025), so the request playlist shows up in Serato for the DJs.
