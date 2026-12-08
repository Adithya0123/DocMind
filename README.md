# DocMind — AI Document Assistant (Serverless)

A lightweight, serverless Progressive Web App (PWA) for chatting with documents (`PDF`, `TXT`, `MD`, `CSV`, `HTML`, `JSON`) using **Claude (Anthropic)**, **ChatGPT (OpenAI)**, or any **OpenAI-compatible API** (Groq, Together AI, OpenRouter, Ollama).

## Project Structure

```text
.
├── index.html                  # App shell and UI markup
├── manifest.json               # PWA manifest
├── service-worker.js           # Offline caching for static app assets
├── assets/
│   └── icons/
│       ├── favicon.png         # Browser tab icon
│       ├── icon-192.png        # PWA icon (192x192)
│       └── icon-512.png        # PWA icon (512x512)
├── styles/
│   ├── base.css                # Theme tokens, body/selection guards, scrollbars, animations
│   ├── layout.css              # Header, provider toggle, user dropdown, main grid, toasts
│   ├── sidebar.css             # API cards, model select, upload zone, settings, doc card
│   ├── chat.css                # Chat area, message bubbles, typing indicator, input bar
│   ├── modals.css              # Splash screen, auth overlay, history drawer, help modal
│   └── responsive.css          # Tablet (<=900px) and mobile (<=600px) overrides
├── js/
│   ├── firebase.js             # Firebase Auth & Cloud Firestore session/chunk storage
│   ├── utils.js                # Shared state, themes, markdown, PDF.js, chunking
│   ├── providers.js            # Provider switching, model fetchers, API requests
│   ├── history.js              # Chat history drawer and session restoration
│   ├── auth.js                 # Login, signup, password reset, Google Sign-In, account deletion
│   └── app.js                  # File upload, chat UI, mobile navigation, help modal, init
└── worker/
    └── docmind-proxy-worker.js # Optional Cloudflare CORS proxy worker (for future URL imports)
```

## Running Locally

Serve the root directory over HTTP/HTTPS (required for ES modules and Service Worker registration):

```bash
npx serve .
# or
python -m http.server 8080
```

Then open `http://localhost:8080`.

## Firebase Firestore Security Rules

Chat sessions, messages, and document chunks are stored per user in Cloud Firestore. Ensure your Firestore rules restrict access to the signed-in user:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/{document=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```
