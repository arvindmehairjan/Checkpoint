# Playlog

A local web app for importing a public Steam library and sorting games into **To Play**, **Playing**, **Finished**, **Abandoned**, or **Paused**. Category choices are stored in the browser's local storage.

## Setup

1. Install Node.js 20.19+.
2. Create a Steam Web API key at https://steamcommunity.com/dev/apikey.
3. Copy `.env.example` to `.env` and add your key as `STEAM_API_KEY`.
4. Run `npm install`, then `npm run dev`.
5. Open the local URL printed by Vite and enter your 17-digit SteamID64.

The Steam account's **Game details** privacy setting must be public. The API key is used only by the local server and is not sent to the browser. Do not commit `.env`.

For a production build, run `npm run build`, then `npm start`. The server serves the built app and Steam API endpoint on `http://127.0.0.1:4174`.
