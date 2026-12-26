import express from 'express'
import fs from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { clean, fail, githubName, githubFiles } from './import.js'
import { initStore } from './store.js'

const {
  PORT = 3210,
  GITHUB_CLIENT_ID: client_id,
  GITHUB_CLIENT_SECRET: client_secret,
  GITHUB_TOKEN,
  GEMINI_API_KEY,
  ANALYSIS_URL = 'http://127.0.0.1:8210',
} = process.env
const base = 'http://127.0.0.1:' + PORT
const githubOAuth = Boolean(client_id && client_secret)
const store = await initStore(process.env.MONGODB_URI)
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  if (!['127.0.0.1:' + PORT, 'localhost:' + PORT].includes(req.headers.host))
    fail('Open RepoLens on localhost.', 403)
  if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
    fail('Cross-origin access denied.', 403)
  if (
    req.headers['sec-fetch-site'] === 'cross-site' &&
    req.path.startsWith('/api/')
  )
    fail('Cross-site access denied.', 403)
  res.set({
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store',
  })
  next()
})
app.use(express.json({ limit: '12mb' }))
app.use(express.static('../web/dist'))

// Local single-user store. GitHub identity is for linking imports, not database isolation.
const sessions = new Map()
app.use((req, res, next) => {
  const sid = req.headers.cookie?.match(/(?:^|; *)rlsid=([a-f0-9-]+)/)?.[1]
  for (const [k, v] of sessions) if (v.until < Date.now()) sessions.delete(k)
  req.sid = sid
  req.account = sessions.get(sid)
  next()
})
const cookie = { httpOnly: true, sameSite: 'lax', maxAge: 8 * 3600000 }
app.get('/auth/github', (req, res) => {
  if (!githubOAuth) fail('Set GitHub OAuth credentials in .env.')
  if (!req.headers.host.startsWith('127.'))
    return res.redirect(base + '/auth/github')
  const state = randomUUID()
  sessions.set(state, { pending: true, until: Date.now() + 600000 })
  res.cookie('rlsid', state, cookie)
  res.redirect(
    'https://github.com/login/oauth/authorize?' +
      new URLSearchParams({
        client_id,
        state,
        scope: 'read:user',
        redirect_uri: base + '/auth/github/callback',
      }),
  )
})
app.get('/auth/github/callback', async (req, res) => {
  const { state, code } = req.query
  if (!req.account?.pending || req.sid !== state || typeof code !== 'string')
    fail('Login expired or cancelled. Return to RepoLens and retry.')
  sessions.delete(state)
  const auth = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: new URLSearchParams({ client_id, client_secret, code }),
    signal: AbortSignal.timeout(20000),
  })
  const { access_token: token } = await auth.json()
  if (!token) fail('GitHub sign in failed.')
  const profile = await fetch('https://api.github.com/user', {
    headers: { Authorization: 'Bearer ' + token },
    signal: AbortSignal.timeout(20000),
  })
  if (!profile.ok) fail('Cannot read GitHub profile.')
  const { login: name } = await profile.json()
  const id = randomUUID()
  sessions.set(id, { token, user: { name }, until: Date.now() + cookie.maxAge })
  res.cookie('rlsid', id, cookie).redirect('/')
})
app.post('/auth/logout', (req, res) => {
  sessions.delete(req.sid)
  res.clearCookie('rlsid').json({ ok: true })
})

async function engine(path, data) {
  const result = await fetch(ANALYSIS_URL + path, {
    method: 'POST',
    body: JSON.stringify(data),
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(120000),
  })
  if (!result.ok)
    fail(
      'Analysis failed. Try a smaller source folder and check the Python console.',
      502,
    )
  return result.json()
}
async function create(name, files, url) {
  const analysis = await engine('/analyze', { files })
  const repo = { id: randomUUID(), name, url, ...analysis, history: [] }
  await store.save(repo)
  return repo
}
async function seed() {
  if ((await store.list()).length) return
  const files = []
  for (const entry of await fs.readdir('../demo', {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!entry.isFile()) continue
    const full = (entry.parentPath + '/' + entry.name).replaceAll('\\', '/')
    files.push({
      path: full.split('/demo/').pop(),
      content: await fs.readFile(full, 'utf8'),
    })
  }
  await create('orbit/commerce', clean(files))
}
app.get('/api/repos', async (req, res) =>
  res.json({
    repos: await store.list(),
    gemini: Boolean(GEMINI_API_KEY),
    user: req.account?.user || null,
    githubOAuth,
  }),
)
app.post('/api/repos', async (req, res) => {
  const { name, url, files } = req.body || {}
  if (url) {
    const repo = githubName(url)
    res.json(
      await create(
        repo,
        await githubFiles(repo, GITHUB_TOKEN || req.account?.token),
        'https://github.com/' + repo,
      ),
    )
  } else {
    res.json(
      await create(
        String(name || 'Local folder')
          .trim()
          .slice(0, 120) || 'Local folder',
        clean(files),
      ),
    )
  }
})
app.param('id', async (req, res, next, id) => {
  if (!/^[a-f0-9-]{36}$/.test(id) || !(req.repo = await store.read(id)))
    fail('Repository not found.', 404)
  next()
})
app.get('/api/repos/:id', (req, res) => res.json(req.repo))
let updates = Promise.resolve()
function update(fn) {
  const task = updates.then(fn)
  updates = task.catch(() => {})
  return task
}
app.delete('/api/repos/:id', async (req, res) => {
  await update(async () => {
    await store.remove(req.repo.id)
    await seed()
  })
  res.json({ ok: true })
})
app.post('/api/repos/:id/ask', async (req, res) => {
  const question = req.body?.question
  if (
    typeof question !== 'string' ||
    !question.trim() ||
    question.length > 6000
  )
    fail('Enter a question up to 6000 characters.')
  const answer = await engine('/ask', {
    repo: { ...req.repo, history: req.repo.history.slice(-4) },
    question,
  })
  await update(async () => {
    const current = await store.read(req.repo.id)
    if (!current) fail('Repository removed.', 404)
    current.history = [...current.history, { question, ...answer }].slice(-50)
    await store.save(current)
  })
  res.json(answer)
})
app.use((err, req, res, next) => {
  const status = err.status || 500
  if (status >= 500)
    console.warn('Request failed:', err.name, err.cause?.code || '')
  res
    .status(status)
    .json({
      error:
        err.publicMessage ||
        (status === 413
          ? 'Folder too large. Select a smaller folder.'
          : status === 400
            ? 'Invalid input.'
            : 'Request failed. Check your network, storage and analysis service.'),
    })
})
await seed()
app.listen(Number(PORT), '127.0.0.1', () =>
  console.log('RepoLens running at ' + base),
)
