import { useMemo, useState, type FormEvent } from 'react'
import './App.css'

type GameStatus = 'to-play' | 'playing' | 'finished' | 'abandoned' | 'paused'
type Filter = 'all' | 'unsorted' | GameStatus

interface SteamGame {
  appid: number
  name: string
  playtime_forever: number
}

interface StatusOption {
  value: GameStatus
  label: string
}

const STATUS_OPTIONS: StatusOption[] = [
  { value: 'to-play', label: 'To Play' },
  { value: 'playing', label: 'Playing' },
  { value: 'finished', label: 'Finished' },
  { value: 'abandoned', label: 'Abandoned' },
  { value: 'paused', label: 'Paused' },
]

const STORAGE_KEY = 'playlog-game-statuses'

function isGameStatus(value: unknown): value is GameStatus {
  return STATUS_OPTIONS.some((option) => option.value === value)
}

function readStoredCategories(): { categories: Record<number, GameStatus>; error: string } {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (!saved) return { categories: {}, error: '' }

    const parsed: unknown = JSON.parse(saved)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Saved categories are not in the expected format.')
    }

    const categories: Record<number, GameStatus> = {}
    for (const [appId, status] of Object.entries(parsed)) {
      if (!/^\d+$/.test(appId) || !isGameStatus(status)) {
        throw new Error('Saved categories contain an invalid entry.')
      }
      categories[Number(appId)] = status
    }
    return { categories, error: '' }
  } catch (caught) {
    return {
      categories: {},
      error:
        caught instanceof Error
          ? caught.message
          : 'Saved categories could not be read from this browser.',
    }
  }
}

function App() {
  const [storedCategories] = useState(readStoredCategories)
  const [steamId, setSteamId] = useState('')
  const [games, setGames] = useState<SteamGame[]>([])
  const [categories, setCategories] = useState(storedCategories.categories)
  const [filter, setFilter] = useState<Filter>('all')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [storageError, setStorageError] = useState(storedCategories.error)

  const counts = useMemo(() => {
    const result: Record<Filter, number> = {
      all: games.length,
      unsorted: 0,
      'to-play': 0,
      playing: 0,
      finished: 0,
      abandoned: 0,
      paused: 0,
    }
    for (const game of games) {
      const status = categories[game.appid]
      if (status) result[status] += 1
      else result.unsorted += 1
    }
    return result
  }, [categories, games])

  const filteredGames = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase()
    return games.filter((game) => {
      const matchesFilter =
        filter === 'all' ||
        (filter === 'unsorted' ? !categories[game.appid] : categories[game.appid] === filter)
      return matchesFilter && game.name.toLowerCase().includes(normalizedSearch)
    })
  }, [categories, filter, games, search])

  const totalHours = Math.round(
    games.reduce((total, game) => total + game.playtime_forever, 0) / 60,
  )

  async function loadLibrary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      const response = await fetch(`/api/games?steamId=${encodeURIComponent(steamId.trim())}`)
      const payload: unknown = await response.json()
      if (!response.ok) {
        const message =
          payload && typeof payload === 'object' && 'error' in payload &&
          typeof payload.error === 'string'
            ? payload.error
            : 'Could not load this Steam library.'
        throw new Error(message)
      }
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('games' in payload) ||
        !Array.isArray(payload.games)
      ) {
        throw new Error('Steam returned an unexpected library response.')
      }
      setGames(payload.games as SteamGame[])
      setSteamId(steamId.trim())
      setFilter('all')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load this Steam library.')
    } finally {
      setLoading(false)
    }
  }

  function updateStatus(appId: number, status: string) {
    const next = { ...categories }
    if (isGameStatus(status)) next[appId] = status
    else delete next[appId]
    setCategories(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      setStorageError('')
    } catch {
      setStorageError('Your browser could not save category changes.')
    }
  }

  function resetCategories() {
    try {
      localStorage.removeItem(STORAGE_KEY)
      setCategories({})
      setStorageError('')
    } catch {
      setStorageError('Your browser could not reset saved categories.')
    }
  }

  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: 'All games' },
    { value: 'unsorted', label: 'Unsorted' },
    ...STATUS_OPTIONS.map(({ value, label }) => ({ value, label })),
  ]

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Playlog home">
          <span className="brand-mark" aria-hidden="true">P</span>
          <span>playlog</span>
        </a>
        <p className="topbar-note">Your library, your pace.</p>
        <span className="local-badge"><span /> Saved on this device</span>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">A better kind of backlog</p>
            <h1>Make room for<br /><em>your next adventure.</em></h1>
            <p className="hero-description">
              Bring your Steam library together and keep track of what you want to play,
              what you love, and what you have left behind.
            </p>
          </div>
          <form className="connect-card" onSubmit={loadLibrary}>
            <label htmlFor="steam-id">Connect your Steam library</label>
            <p>Enter your 17-digit SteamID64 to import your games.</p>
            <div className="connect-input-row">
              <input
                id="steam-id"
                inputMode="numeric"
                pattern="[0-9]{17}"
                placeholder="76561198000000000"
                value={steamId}
                onChange={(event) => setSteamId(event.target.value)}
                required
                aria-describedby={error ? 'connection-error' : undefined}
              />
              <button type="submit" disabled={loading}>
                {loading ? 'Loading…' : 'Import library'}
                {!loading && <span aria-hidden="true">↗</span>}
              </button>
            </div>
            <div className="privacy-note">
              <span aria-hidden="true">▣</span>
              Your Steam game details must be public. Categories stay in this browser.
            </div>
            {error && <p className="form-error" id="connection-error" role="alert">{error}</p>}
          </form>
          <div className="hero-orbit orbit-one" />
          <div className="hero-orbit orbit-two" />
          <div className="hero-spark">✳</div>
        </section>

        {storageError && (
          <div className="storage-warning" role="alert">
            <span>{storageError}</span>
            <button
              type="button"
              onClick={resetCategories}
            >
              Reset saved categories
            </button>
          </div>
        )}

        <section className="library-section" aria-label="Game library">
          <div className="library-heading">
            <div>
              <p className="eyebrow">Your collection</p>
              <h2>{games.length ? 'The library' : 'Your library starts here'}</h2>
            </div>
            {games.length > 0 && (
              <div className="library-stats">
                <div><strong>{games.length}</strong><span>games</span></div>
                <i />
                <div><strong>{totalHours.toLocaleString()}</strong><span>hours played</span></div>
              </div>
            )}
          </div>

          {games.length > 0 ? (
            <>
              <div className="library-toolbar">
                <div className="filter-list" role="tablist" aria-label="Filter games by status">
                  {filters.map(({ value, label }) => (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={filter === value}
                      className={filter === value ? 'filter-chip active' : 'filter-chip'}
                      key={value}
                      onClick={() => setFilter(value)}
                    >
                      {label}<span>{counts[value]}</span>
                    </button>
                  ))}
                </div>
                <label className="search-box">
                  <span aria-hidden="true">⌕</span>
                  <input
                    type="search"
                    placeholder="Find a game"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    aria-label="Find a game"
                  />
                </label>
              </div>

              {filteredGames.length > 0 ? (
                <div className="game-grid">
                  {filteredGames.map((game) => (
                    <GameCard
                      game={game}
                      status={categories[game.appid]}
                      onStatusChange={updateStatus}
                      key={game.appid}
                    />
                  ))}
                </div>
              ) : (
                <div className="empty-filter">
                  <span aria-hidden="true">◌</span>
                  <h3>No games found</h3>
                  <p>Try a different search or status filter.</p>
                </div>
              )}
            </>
          ) : (
            <div className="empty-library">
              <div className="empty-icon" aria-hidden="true">✳</div>
              <h3>Your next favorite is already in there.</h3>
              <p>Import your public Steam library above, then give every game a place.</p>
              <div className="status-preview">
                {STATUS_OPTIONS.map((status) => (
                  <span className={`status-pill status-${status.value}`} key={status.value}>
                    {status.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
      <footer>
        <span>playlog</span>
        <span>Made for the games you mean to get back to.</span>
      </footer>
    </div>
  )
}

function GameCard({
  game,
  status,
  onStatusChange,
}: {
  game: SteamGame
  status?: GameStatus
  onStatusChange: (appId: number, status: string) => void
}) {
  const [imageFailed, setImageFailed] = useState(false)
  const hours = Math.floor(game.playtime_forever / 60)
  const selectedStatus = STATUS_OPTIONS.find((option) => option.value === status)

  return (
    <article className="game-card">
      <div className="game-art">
        {!imageFailed ? (
          <img
            src={`https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`}
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <div className="art-fallback" aria-hidden="true">{game.name.slice(0, 1)}</div>
        )}
        <span className={`game-status-dot ${status ? `dot-${status}` : 'dot-unsorted'}`} />
      </div>
      <div className="game-card-info">
        <div className="game-title-row">
          <h3 title={game.name}>{game.name}</h3>
          <span className="playtime">{hours}h</span>
        </div>
        <label className="status-select-label">
          <span className={selectedStatus ? `status-indicator indicator-${status}` : 'status-indicator'} />
          <select
            aria-label={`Category for ${game.name}`}
            value={status ?? ''}
            onChange={(event) => onStatusChange(game.appid, event.target.value)}
          >
            <option value="">Choose a status</option>
            {STATUS_OPTIONS.map((option) => (
              <option value={option.value} key={option.value}>{option.label}</option>
            ))}
          </select>
          <span className="select-chevron" aria-hidden="true">⌄</span>
        </label>
      </div>
    </article>
  )
}

export default App
