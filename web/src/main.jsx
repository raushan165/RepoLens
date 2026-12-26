import Preview, { links } from './Preview'
import { ArrowLeft } from 'lucide-react'
import React, { useState as state, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bug,
  LayoutDashboard,
  FolderCode,
  Network,
  Search,
  BookOpen,
  MessagesSquare,
  Workflow,
  Settings,
  Plus,
  FolderOpen,
  Sparkles,
  ArrowUp,
  ArrowUpRight,
  Menu,
  ChevronRight,
  ChevronsUpDown,
  X,
  CodeXml,
  Files,
  Braces,
  Waypoints,
  GitFork,
  Check,
  Trash2,
  CornerDownRight,
  Box,
  Database,
  Globe,
  Server,
  FileCode2,
  Monitor,
  Maximize2,
  LoaderCircle,
} from 'lucide-react'
import {
  ReactFlow,
  Background,
  Controls,
  Handle,
  Position,
  MarkerType,
} from '@xyflow/react'
import dagre from 'dagre'
import Markdown from 'react-markdown'
import '@fontsource-variable/inter'
import '@xyflow/react/dist/style.css'
import './style.css'
import Tools from './Tools'
const nav = {
  overview: [LayoutDashboard, 'Overview'],
  code: [FolderCode, 'Code explorer'],
  graph: [Network, 'Architecture'],
  search: [Search, 'Code search'],
  chat: [MessagesSquare, 'Ask RepoLens'],
  debug: [Bug, 'Investigate'],
  impact: [Workflow, 'Impact analysis'],
  docs: [BookOpen, 'Documentation'],
  settings: [Settings, 'Settings'],
}
const colors = ['#51deed', '#af94ff', '#ffb565', '#4dddac', '#84acff']
async function api(url, data, method = data ? 'POST' : 'GET') {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const result = r.status === 204 ? {} : await r.json()
  if (!r.ok) throw Error(result.error || 'Request failed')
  return result
}
function FileCard({ data: { path, vertical } }) {
  let i = /model|database|schema/i.test(path)
    ? 3
    : /service|controller/i.test(path)
      ? 2
      : /route|api|server/i.test(path)
        ? 1
        : /jsx|tsx|client|frontend/i.test(path)
          ? 0
          : 4
  const Icon = [Monitor, Globe, Server, Database, FileCode2][i],
    parts = path.split('/'),
    file = parts.pop()
  return (
    <div className="file-card" style={{ '--accent': colors[i] }} title={path}>
      <Handle
        type="target"
        position={vertical ? Position.Top : Position.Left}
      />
      <Icon size={21} />
      <div className="min-w-0">
        <b className="truncate block">{file}</b>
        <small className="truncate block">{parts.join('/') || 'Root'}</small>
      </div>
      <Handle
        type="source"
        position={vertical ? Position.Bottom : Position.Right}
      />
    </div>
  )
}
const types = { file: FileCard }
function MapView({ repo, open, full = false, path, pick, viewport }) {
  const file = repo.files.find((f) => f.path === path)
  const { incoming, outgoing } = links(repo, path)
  const panel = useRef()
  useEffect(() => {
    if (path && !viewport.current)
      panel.current?.scrollIntoView({ block: 'nearest' })
  }, [])
  const selectFile = (p) => {
    if (!full && p && !nodes.some((n) => n.data.path === p))
      return open('graph', p)
    pick(p)
    if (p)
      requestAnimationFrame(() =>
        panel.current?.scrollIntoView({ block: 'nearest' }),
      )
  }
  const [width, resize] = state(window.innerWidth)
  useEffect(() => {
    const onResize = () => resize(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  const vertical = !full || width < 850
  const [nodes, edges] = React.useMemo(() => {
    const g = new dagre.graphlib.Graph()
      .setGraph({
        rankdir: vertical ? 'TB' : 'LR',
        ranksep: vertical ? 36 : 60,
        nodesep: 32,
      })
      .setDefaultEdgeLabel(() => ({}))
    const paths = [
      ...new Set([
        ...repo.edges.flatMap((e) => [e.source, e.target]),
        ...repo.files.map((f) => f.path),
      ]),
    ]
    const selected = paths.slice(0, full ? 500 : 10)
    const ids = new Map(selected.map((p, i) => [p, 'n' + i]))
    selected.forEach((p) => g.setNode(ids.get(p), { width: 178, height: 60 }))
    for (const { source: s, target: t } of repo.edges)
      if (ids.has(s) && ids.has(t)) g.setEdge(ids.get(s), ids.get(t))
    dagre.layout(g)
    return [
      selected.map((path) => {
        const id = ids.get(path),
          { x, y } = g.node(id)
        return {
          id,
          type: 'file',
          data: { path, vertical },
          position: { x: x - 89, y: y - 30 },
        }
      }),
      g.edges().map(({ v, w }) => ({
        id: v + w,
        source: v,
        target: w,
        style: { stroke: '#5091aa', strokeWidth: 1.7 },
        markerEnd: { type: MarkerType.ArrowClosed, color: '#65b3ca' },
      })),
    ]
  }, [repo.id, full, vertical])
  const pathsById = new Map(nodes.map((n) => [n.id, n.data.path]))
  return (
    <section className="panel overflow-hidden">
      <div className="between p-4">
        <h2>
          <Network /> {full ? 'Dependency graph' : 'Architecture map'}
        </h2>
        {!full && (
          <button className="link" onClick={() => open('graph', path)}>
            Expand <Maximize2 size={14} />
          </button>
        )}
      </div>
      <div
        className="map"
        style={{ height: full ? 'max(440px,calc(100dvh - 286px))' : 370 }}
      >
        <ReactFlow
          key={repo.id + full + width}
          nodes={
            !file
              ? nodes
              : nodes.map((n) => ({
                  ...n,
                  className:
                    n.data.path === path
                      ? 'focus'
                      : incoming.has(n.data.path)
                        ? 'up'
                        : outgoing.has(n.data.path)
                          ? 'down'
                          : 'dim',
                }))
          }
          edges={
            !file
              ? edges
              : edges.map((e) => {
                  const from = pathsById.get(e.source)
                  const to = pathsById.get(e.target)
                  const color =
                    from === path ? '#66e4b4' : to === path ? '#c4a6ff' : null
                  return color
                    ? {
                        ...e,
                        animated: true,
                        style: { stroke: color, strokeWidth: 3 },
                        markerEnd: { ...e.markerEnd, color },
                      }
                    : { ...e, style: { opacity: 0.13 } }
                })
          }
          nodeTypes={types}
          fitView={!viewport.current}
          defaultViewport={viewport.current || undefined}
          onMoveEnd={(_, v) => {
            viewport.current = v
          }}
          onPaneClick={() => pick()}
          fitViewOptions={{ padding: '22px' }}
          minZoom={0.03}
          maxZoom={2}
          colorMode="dark"
          nodesConnectable={false}
          nodesDraggable={false}
          onNodeClick={(_, n) => selectFile(n.data.path)}
        >
          <Background color="#294256" gap={21} />
          <Controls showInteractive={false} orientation="horizontal" />
        </ReactFlow>
      </div>
      <div ref={panel}>
        {file ? (
          <Preview
            {...{ repo, file, open, incoming, outgoing }}
            pick={selectFile}
          />
        ) : (
          <div className="text-xs px-4 py-3 text-[var(--muted)]">
            {nodes.length} of {repo.files.length} files · Select a file to see
            its summary and connections
          </div>
        )}
      </div>
    </section>
  )
}
function Ask({ repo, open, ask, busy, gemini }) {
  const [value, set] = state('')
  return (
    <div className="ask">
      <h2>
        <Sparkles /> Ask RepoLens
      </h2>
      <p className="text-sm my-3">
        {gemini
          ? 'Questions and matching code are sent to Gemini.'
          : 'Search locally with file and line references.'}
      </p>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim()) {
            ask(value)
            set('')
          }
        }}
      >
        <textarea
          aria-label="Question"
          placeholder="Ask about this repository…"
          required
          value={value}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              e.target.form.requestSubmit()
            }
          }}
          onChange={(e) => set(e.target.value)}
        />
        <button
          className="btn primary"
          disabled={busy || !value.trim()}
          aria-label="Send question"
        >
          <ArrowUp />
        </button>
      </form>
      <div className="label mt-6 mb-2">Suggested questions</div>
      {[
        repo.files.some((f) => f.path.includes('Checkout'))
          ? 'How does checkout work?'
          : 'Where does this app start?',
        repo.routes.length
          ? 'How do the API routes work?'
          : 'What are the main functions?',
        'How are the files connected?',
      ].map((q) => (
        <button
          key={q}
          className="suggest"
          disabled={busy}
          onClick={() => ask(q)}
        >
          {q}
          <ArrowUpRight size={16} />
        </button>
      ))}
    </div>
  )
}
function Dashboard(p) {
  const { repo, open } = p,
    files = repo.files
  const languages = {}
  files.forEach((f) => {
    let k = f.language || 'Other'
    languages[k] = (languages[k] || 0) + 1
  })
  const langs = Object.entries(languages).sort((a, b) => b[1] - a[1])
  return (
    <>
      <div className="stats">
        {[
          [Files, 'Files', files.length],
          [
            CodeXml,
            'Lines of code',
            files.reduce((n, f) => n + f.content.split('\n').length, 0),
          ],
          [Braces, 'Symbols', files.reduce((n, f) => n + f.symbols.length, 0)],
          [Waypoints, 'Dependencies', repo.edges.length],
        ].map(([Icon, label, n], i) => (
          <div key={label} className="panel">
            <span style={{ color: colors[i] }}>
              <Icon />
            </span>
            <div>
              <p>{label}</p>
              <b>{n.toLocaleString()}</b>
            </div>
          </div>
        ))}
      </div>
      <div className="dash">
        <MapView {...p} />
        <section className="panel">
          <Ask {...p} />
        </section>
      </div>
      <section className="panel p-5 mt-5">
        <h2>
          <CodeXml /> Languages by file
        </h2>
        <div className="flex h-2 my-4 rounded-lg overflow-hidden">
          {langs.map(([k, n], i) => (
            <div
              key={k}
              style={{
                background: colors[i % 5],
                width: (n / files.length) * 100 + '%',
              }}
            />
          ))}
        </div>
        <div className="flex gap-5 flex-wrap text-sm">
          {langs.map(([k, n], i) => (
            <span key={k} className="capitalize">
              <span style={{ color: colors[i % 5] }}>●</span> {k}{' '}
              {Math.round((n / files.length) * 100)}%
            </span>
          ))}
        </div>
      </section>
    </>
  )
}
function Chat(p) {
  const ref = useRef()
  useEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight
  }, [p.busy, p.repo.history.length])
  return (
    <div className="dash">
      <section className="panel p-5 overflow-auto max-h-[68vh]" ref={ref}>
        {!p.repo.history.length && !p.busy && (
          <p>Start a conversation about {p.repo.name}.</p>
        )}
        {p.repo.history.map(({ question, answer, refs, mode }, i) => (
          <div key={i} className="turn">
            <h2>{question}</h2>
            <small className="label">
              {mode === 'gemini' ? 'Gemini' : 'Local analysis'}
            </small>
            <Markdown
              skipHtml
              components={{
                img: () => null,
                a: ({ children }) => <span>{children}</span>,
              }}
            >
              {answer}
            </Markdown>
            {refs?.map(({ path, line }, j) => (
              <button
                key={j}
                className="btn mt-2 mr-2 !text-xs"
                onClick={() => p.open('code', path, line)}
              >
                <CornerDownRight />
                {path} L{line}
              </button>
            ))}
          </div>
        ))}
        {p.busy && <p>{p.busy}…</p>}
      </section>
      <section className="panel">
        <Ask {...p} />
      </section>
    </div>
  )
}
async function folder(list) {
  const files = [],
    name = list[0].webkitRelativePath.split('/')[0]
  let size = 0
  for (const f of list) {
    const path = f.webkitRelativePath.slice(name.length + 1)
    if (!eligible(path) || f.size > 262144) continue
    if ((size += f.size) > 4194304 || files.length >= 500)
      throw Error(
        'Try a smaller subfolder with at most 500 files and 4 MiB of source.',
      )
    files.push({ path, content: await f.text() })
  }
  return { name, files }
}
function App() {
  const [info, meta] = state({ repos: [] }),
    [repo, select] = state(null),
    [page, go] = state({ view: 'overview' }),
    [modal, show] = state(false),
    [menu, toggle] = state(false),
    [busy, wait] = state(''),
    [error, warn] = state('')
  const { view, path, line } = page
  const viewport = useRef(null)
  const session = useRef(0)
  const stack = useRef([])
  const restore = (target) => {
    viewport.current = target.zoom || null
    go(target)
    toggle(false)
    requestAnimationFrame(() => window.scrollTo(0, target.scroll || 0))
  }
  const reset = () => {
    stack.current = []
    session.current += 1
    history.replaceState({ session: session.current, lens: 0 }, '')
    restore({ view: 'overview' })
  }
  const pick = (path) => go({ ...page, path })
  const open = (view, path, line) => {
    if (page.view === view && page.path === path && page.line === line) return
    const i = history.state?.lens || 0
    stack.current.splice(
      i,
      Infinity,
      { ...page, zoom: viewport.current, scroll: window.scrollY },
      { view, path, line },
    )
    history.pushState({ session: session.current, lens: i + 1 }, '')
    restore({ view, path, line })
  }
  useEffect(() => {
    history.scrollRestoration = 'manual'
    const pop = (e) => {
      if (e.state?.session !== session.current || !stack.current[e.state?.lens])
        return reset()
      restore(stack.current[e.state.lens])
    }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  async function run(task, note = 'Loading repository') {
    if (busy) return
    warn('')
    wait(note)
    try {
      await task()
    } catch (err) {
      warn(err.message)
    } finally {
      wait('')
    }
  }
  async function load(id, record) {
    const data = await api('/api/repos')
    meta(data)
    id =
      id ||
      data.repos.find((r) => r.id === localStorage.lastRepo)?.id ||
      data.repos[0]?.id
    select(record || (id ? await api('/api/repos/' + id) : null))
    if (id) localStorage.lastRepo = id
    show(!id)
    reset()
  }
  useEffect(() => {
    run(() => load())
    const esc = (e) => {
      if (e.key === 'Escape') {
        toggle(false)
        show(false)
      }
    }
    document.addEventListener('keydown', esc)
    return () => document.removeEventListener('keydown', esc)
  }, [])
  const add = (data) =>
    run(async () => {
      const r = await api(
        '/api/repos',
        typeof data === 'function' ? await data() : data,
      )
      await load(r.id, r)
    }, 'Analyzing repository')
  const ask = (question) =>
    run(async () => {
      open('chat')
      const answer = await api('/api/repos/' + repo.id + '/ask', { question })
      select({ ...repo, history: [...repo.history, { question, ...answer }] })
    }, 'Searching repository')
  const props = {
    repo,
    open,
    pick,
    viewport,
    page,
    go,
    ask,
    busy,
    gemini: info.gemini,
    view,
    path,
    line,
  }
  const hidden = !repo && view !== 'settings'
  const message = error && (
    <div
      role="alert"
      className="between text-sm text-rose-200 my-3 p-3 bg-rose-400/10 rounded-lg"
    >
      {error}
      <button onClick={() => warn('')}>
        <X size={17} />
      </button>
    </div>
  )
  return (
    <div className="shell">
      {menu && <div className="veil" onClick={() => toggle(false)} />}
      <aside className={'rail ' + (menu ? 'shown' : '')}>
        <div className="brand">
          <img width={32} src="/lens.svg" />
          RepoLens<small>AI</small>
        </div>
        <div className="pick">
          <GitFork size={18} />
          <div className="truncate">{repo?.name || 'Choose project'}</div>
          <ChevronsUpDown size={16} className="ml-auto" />
          <select
            aria-label="Select repository"
            disabled={!!busy}
            value={repo?.id || ''}
            onChange={(e) => run(() => load(e.target.value))}
          >
            {info.repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        {Object.entries(nav).map(([key, [Icon, label]]) => (
          <React.Fragment key={key}>
            {(key === 'overview' || key === 'chat') && (
              <div className="label ml-3 mb-2 mt-7">
                {key === 'overview' ? 'Workspace' : 'Intelligence'}
              </div>
            )}
            {key === 'settings' && <div className="flex-1 min-h-6" />}
            <button
              disabled={!repo && key !== 'settings'}
              className={'nav ' + (key === view ? 'on' : '')}
              onClick={() => open(key)}
            >
              <Icon size={18} />
              {label}
            </button>
          </React.Fragment>
        ))}
        <div className="profile">
          <b>{(info.user?.name || 'L').slice(0, 1)}</b>
          {info.user?.name || 'Local workspace'}
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        <header className="bar between">
          <div className="flex items-center gap-3">
            <button className="hamb" onClick={() => toggle(true)}>
              <Menu />
            </button>
            <span className="crumb">Workspace</span>
            <ChevronRight className="crumb" size={15} />
            {nav[view][1]}
          </div>
          <div className="flex items-center gap-5">
            <span className="crumb text-xs flex items-center gap-2">
              <i className="rounded-full bg-emerald-400 w-2 h-2" />
              {info.gemini ? 'Gemini enabled' : 'Local mode'}
            </span>
            <button
              className="btn primary"
              disabled={!!busy}
              onClick={() => {
                warn('')
                show(true)
              }}
            >
              <Plus />
              Import repo
            </button>
          </div>
        </header>
        <main>
          {!modal && message}
          {!modal && busy && (
            <p className="mb-3 text-sm flex items-center gap-2">
              <LoaderCircle size={15} className="animate-spin" />
              {busy}…
            </p>
          )}
          {hidden ? (
            !busy && (
              <button className="btn" onClick={() => run(() => load())}>
                Retry
              </button>
            )
          ) : (
            <>
              <div className="between mb-6">
                <div className="flex gap-3 items-center min-w-0">
                  {(history.state?.lens > 0 || view !== 'overview') && (
                    <button
                      className="btn shrink-0"
                      onClick={() =>
                        history.state?.lens > 0 ? history.back() : reset()
                      }
                    >
                      <ArrowLeft size={16} />
                      Back
                    </button>
                  )}
                  <h1 className="break-all">
                    {view === 'overview' ? repo.name : nav[view][1]}
                  </h1>
                </div>
                {view === 'overview' && (
                  <button className="btn shrink-0" onClick={() => open('chat')}>
                    <Sparkles color="var(--cyan)" /> Ask RepoLens
                  </button>
                )}
              </div>
              {view === 'overview' ? (
                <Dashboard {...props} />
              ) : view === 'graph' ? (
                <MapView {...props} full />
              ) : view === 'chat' ? (
                <Chat {...props} />
              ) : view === 'settings' ? (
                <section className="panel p-6 space-y-5 text-sm">
                  <h2>GitHub account</h2>
                  {info.user ? (
                    <button
                      className="btn"
                      onClick={() =>
                        run(async () => {
                          await api('/auth/logout', {})
                          location.reload()
                        })
                      }
                    >
                      Sign out of {info.user.name}
                    </button>
                  ) : info.githubOAuth ? (
                    <a className="btn" href="/auth/github">
                      Connect GitHub
                    </a>
                  ) : (
                    <p>
                      Set GitHub OAuth credentials in your local environment to
                      enable sign-in. You can still import public projects.
                    </p>
                  )}
                  <h2>Repository chat</h2>
                  <p>
                    {info.gemini
                      ? 'Gemini is enabled. Each question and selected code snippets can leave this computer. Remove GEMINI_API_KEY and restart to use local search.'
                      : 'Local search is active. Set GEMINI_API_KEY in your environment and restart to enable Gemini answers.'}
                  </p>
                  {repo && (
                    <>
                      <h2>{repo.name}</h2>
                      {repo.url && (
                        <button
                          className="btn mr-2"
                          disabled={!!busy}
                          onClick={() => add({ url: repo.url })}
                        >
                          Reimport from GitHub
                        </button>
                      )}
                      <button
                        className="btn text-rose-300"
                        disabled={!!busy}
                        onClick={() =>
                          confirm(
                            'Delete this local index and chat history?',
                          ) &&
                          run(async () => {
                            await api(
                              '/api/repos/' + repo.id,
                              undefined,
                              'DELETE',
                            )
                            await load()
                          })
                        }
                      >
                        <Trash2 />
                        Delete local index
                      </button>
                    </>
                  )}
                </section>
              ) : (
                <Tools {...props} />
              )}
            </>
          )}
        </main>
      </div>
      {modal && (
        <div className="veil">
          <div
            role="dialog"
            aria-label="Import repository"
            className="panel w-[460px] max-w-full p-6 space-y-5"
          >
            <div className="between">
              <h2>Import repository</h2>
              <button disabled={!!busy} onClick={() => show(false)}>
                <X />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                add({ url: e.target.url.value })
              }}
            >
              <input
                autoFocus
                required
                name="url"
                aria-label="GitHub URL"
                className="w-full border border-[var(--line)] p-3 rounded-lg text-sm mb-3"
                placeholder="https://github.com/owner/repository"
              />
              <button disabled={!!busy} className="btn primary w-full">
                <GitFork />
                Import from GitHub
              </button>
            </form>
            <label className="btn w-full cursor-pointer">
              <FolderOpen />
              Choose local folder
              <input
                type="file"
                className="sr-only"
                multiple
                webkitdirectory=""
                disabled={!!busy}
                onChange={(e) => {
                  let list = Array.from(e.target.files)
                  e.target.value = ''
                  if (list.length) add(() => folder(list))
                }}
              />
            </label>
            <p className="text-sm">
              Up to 500 files, 256 KiB each and 4 MiB total. Remove sensitive
              data before importing.{' '}
              {info.gemini &&
                'Questions and matching code may be sent to Gemini.'}
            </p>
            {busy && <p>{busy}…</p>}
            {message}
          </div>
        </div>
      )}
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
export function eligible(path) {
  if (
    typeof path !== 'string' ||
    path.length > 512 ||
    /[\\:\x00-\x1f]/.test(path)
  )
    return false
  if (
    path
      .split('/')
      .some(
        (p) =>
          !p ||
          p.startsWith('.') ||
          /^(node_modules|dist|build|target|coverage|venv|vendor|__pycache__|out|data-backup)$/i.test(
            p,
          ),
      )
  )
    return false
  return (
    !/(^|\/)(package-lock|composer.lock|[^/]*(?:secret|credential|private[-_]?key|service[-_]?account)[^/]*|.*\.min)\.[^/]+$/i.test(
      path,
    ) &&
    /\.(?:[mc]?[jt]sx?|py|java|go|rs|[ch](pp)?|rb|vue|svelte|php|html|css|scss|md|json|sql|kt|swift|cs|sh|graphql|yaml|yml)$/i.test(
      path,
    )
  )
}
