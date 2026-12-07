# AudioStory Studio frontend

This React/Vite app is the browser UI for the FastAPI service in `../../backend/txttosph-main`.

## Run locally

Prerequisites: Node.js 20.19+ or 22.12+.

1. Start the backend first (see `../../README.md`).
2. Copy `.env.example` to `.env.local` and set `VITE_API_URL=http://localhost:8000`.
3. Install and start the frontend:

   ```powershell
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000` and enter the same `TEAM_PASSCODE` configured for the backend.

`VITE_API_URL` is compiled into the browser app. It must be a URL reachable by each user's browser, not a private container-only hostname.

For video exports, the default renderer uses FFmpeg motion. The optional Gemini Omni renderer creates a generated six-second video for each scene and uses paid Gemini API quota; failed scene requests fall back to FFmpeg motion. Antigravity itself is not called by the hosted app.

## Scripts

- `npm run dev` starts the development server on port 3000.
- `npm run build` creates the production bundle in `dist/`.
- `npm run lint` runs the TypeScript compiler without emitting files.
- `npm run clean` removes generated build files on Windows, macOS, and Linux.
