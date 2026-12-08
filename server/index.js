import express from 'express'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const app = express()
const port = Number(process.env.PORT || 4174)
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDirectory = path.join(projectRoot, 'dist')
const indexFile = path.join(distDirectory, 'index.html')

app.disable('x-powered-by')

app.get('/api/games', async (request, response) => {
  const { steamId } = request.query
  if (typeof steamId !== 'string' || !/^\d{17}$/.test(steamId)) {
    return response.status(400).json({ error: 'Enter a valid 17-digit SteamID64.' })
  }

  const apiKey = process.env.STEAM_API_KEY
  if (!apiKey) {
    return response.status(503).json({
      error: 'Steam API is not configured. Add STEAM_API_KEY to your local .env file.',
    })
  }

  const steamUrl = new URL('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/')
  steamUrl.search = new URLSearchParams({
    key: apiKey,
    steamid: steamId,
    include_appinfo: 'true',
    include_played_free_games: 'true',
  }).toString()

  let steamResponse
  try {
    steamResponse = await fetch(steamUrl, { signal: AbortSignal.timeout(15000) })
  } catch (error) {
    console.error('Steam API request failed:', error)
    return response.status(502).json({ error: 'Steam could not be reached. Please try again.' })
  }

  if (!steamResponse.ok) {
    console.error(`Steam API returned HTTP ${steamResponse.status}.`)
    return response.status(502).json({
      error: 'Steam could not load this library. Check your SteamID64 and try again.',
    })
  }

  let data
  try {
    data = await steamResponse.json()
  } catch (error) {
    console.error('Steam API returned invalid JSON:', error)
    return response.status(502).json({ error: 'Steam returned an unreadable library response.' })
  }

  const steamGames = data?.response?.games
  if (!Array.isArray(steamGames)) {
    return response.status(422).json({
      error: 'Steam did not return a game library. Check that your Game details are public.',
    })
  }

  const games = steamGames
    .filter((game) => Number.isInteger(game?.appid) && typeof game?.name === 'string')
    .map((game) => ({
      appid: game.appid,
      name: game.name,
      playtime_forever: Number.isFinite(game.playtime_forever) ? game.playtime_forever : 0,
    }))
    .sort((left, right) => left.name.localeCompare(right.name))

  return response.json({ games })
})

if (existsSync(indexFile)) {
  app.use(express.static(distDirectory))
  app.use((request, response, next) => {
    if (request.method !== 'GET' || request.path.startsWith('/api/')) return next()
    response.sendFile(indexFile, (error) => {
      if (error) next(error)
    })
  })
}

app.listen(port, '127.0.0.1', () => {
  console.log(`Playlog API listening at http://127.0.0.1:${port}`)
})
