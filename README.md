# Listen Together — Frontend Prototype

This is a frontend-only prototype that reproduces the main ideas of "Listen Together":
- Create / join a room
- Host controls playback (play/pause/seek)
- Realtime sync using Firebase Realtime Database
- Live chat per room
- YouTube IFrame as the audio/video source

> Note: This is a demonstration/prototype. For production you must review licensing, security, and scale.

## Files
- `index.html` — main UI and firebaseConfig placeholder
- `styles.css` — app styles
- `app.js` — main app logic (auth, db, player, chat)
- `firebase/database-rules.json` — starter Realtime DB rules
- `scripts/player.js` — optional helper module (future)
- `assets/logo.png` — optional logo

## Setup
1. Create a Firebase project: https://console.firebase.google.com
2. Enable Authentication → Google & Anonymous
3. Create a Realtime Database, set rules (see `firebase/database-rules.json`)
4. Copy your Firebase config into `index.html` (replace `firebaseConfig` placeholder)
5. Serve the folder (Live Server / static host / Firebase Hosting)

### Run locally with VS Code Live Server
- Install Live Server extension
- Open `index.html` and "Open with Live Server"

### Deploy to Firebase Hosting (optional)
```bash
npm install -g firebase-tools
firebase login
firebase init hosting
# choose this folder as public
firebase deploy
