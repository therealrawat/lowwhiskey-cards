# Lowwhiskey

A browser-based card table supporting offline single-player games and real-time online multiplayer. Built with React, TypeScript, and Tailwind CSS on the client, and Node.js, Express, and Socket.IO on the server.

---

## Features

### Single Player (Offline)
- **Klondike Solitaire** (`/single-player/klondike`) — Runs 100% client-side with a decoupled game engine (`client/src/games/solitaire/engine.ts`):
  - 1-card and 3-card stock draw modes
  - Drag-and-drop and click-to-move controls with valid destination highlighting
  - Move hints, undo history, timer, move counter, and auto-complete
  - 8 selectable card back styles, optional card/win sound effects, tutorial modal, and persistent local statistics (`localStorage`)

### Multiplayer (Socket.IO)
- **Smart Game Recommendation & Lobby Setup** (`/multiplayer`):
  - Automatic `GET /health` wake-up ping before establishing a Socket.IO connection (designed for Render free-tier cold starts)
  - Player-count selector (`2`, `3`, `4`, `5–6`, or `Any`) that ranks and badges multiplayer titles:
    - **Court Piece (Rung)** — 2–4 players (best at 4 in 2v2 partnerships)
    - **Rummy** — 2–4 players (best at 2)
    - **Bluff (Cheat)** — 2–6 players (best for 3+ and party groups)

> **Status:** Single-player Klondike Solitaire, server health/Socket.IO connection flow, and the multiplayer game selector are implemented. Authoritative multiplayer rooms (4-character room codes, seat management, reconnection) and server-side game engines (`courtPiece.js`, `rummy.js`, `bluff.js`) are specified in [PROJECT_SPEC.md](./PROJECT_SPEC.md) and scheduled next.

---

## Tech Stack

- **Frontend (`client/`):** React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, `socket.io-client`, `lucide-react`
- **Backend (`server/`):** Node.js (ESM), Express, Socket.IO, `cors`, `dotenv`
- **Deployment Targets:** Netlify (static SPA with `client/public/_redirects`) & Render (Node.js Web Service)

---

## Project Structure

```text
.
├── client/
│   ├── public/
│   │   ├── _redirects                  # Netlify SPA fallback (/* /index.html 200)
│   │   └── assets/
│   │       ├── Cards/                  # PNG card faces, jokers, and 8 card backs
│   │       └── Sounds/                 # OGG sound effects for card moves and wins
│   ├── src/
│   │   ├── components/                 # Layout, Card
│   │   ├── config/                     # cardAssets.ts, gameRegistry.ts, soundEffects.ts
│   │   ├── games/solitaire/            # Decoupled Klondike engine, UI, modals, tutorial
│   │   ├── pages/                      # LandingPage, SinglePlayerPage, MultiplayerPage, PreviewPage
│   │   ├── socket/                     # socketClient.ts (Socket.IO + /health ping)
│   │   └── App.tsx
│   ├── .env.example                    # VITE_SERVER_URL
│   └── package.json
├── server/
│   ├── src/
│   │   └── index.js                    # Express (/health) + Socket.IO server
│   ├── .env.example                    # PORT, CLIENT_URL
│   └── package.json
└── PROJECT_SPEC.md                     # Full Phase 1 architecture & game rules specification
```

---

## Getting Started

### Prerequisites
- Node.js 18+ and npm

### 1. Clone the repository
```bash
git clone <your-repo-url>
cd card-game
```

### 2. Run the Backend Server
```bash
cd server
npm install
cp .env.example .env
npm run dev
```
The server starts on `http://localhost:3001` by default and exposes `GET /health`.

**`server/.env` variables:**
| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3001` | Port the Express + Socket.IO server listens on |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin for the frontend client |

### 3. Run the Frontend Client
In a separate terminal:
```bash
cd client
npm install
npm run dev
```
The Vite dev server runs on `http://localhost:5173`. When `VITE_SERVER_URL` is unset, `client/src/socket/socketClient.ts` defaults to `http://localhost:3001`.

**`client/.env` variables:**
| Variable | Default | Description |
| --- | --- | --- |
| `VITE_SERVER_URL` | `http://localhost:3001` | Base URL of the deployed or local Socket.IO game server |

---

## Scripts

### Client (`client/`)
- `npm run dev` — Start Vite development server
- `npm run build` — Type-check (`tsc -b`) and build production bundle to `client/dist/`
- `npm run preview` — Preview the production build locally

### Server (`server/`)
- `npm run dev` — Start server with file watching (`node --watch src/index.js`)
- `npm start` — Start server in production (`node src/index.js`)

---

## Deployment

- **Frontend (Netlify):**
  - Base directory: `client`
  - Build command: `npm run build`
  - Publish directory: `client/dist`
  - Environment variable: `VITE_SERVER_URL=https://<your-render-service>.onrender.com`
  - SPA routing is handled by `client/public/_redirects`.

- **Backend (Render):**
  - Root directory: `server`
  - Build command: `npm install`
  - Start command: `npm start`
  - Health check path: `/health`
  - Environment variable: `CLIENT_URL=https://<your-netlify-site>.netlify.app`
