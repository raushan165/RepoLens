import LargeMap, { FileFinder } from './LargeMap'
import { largeLayout } from './largeLayout'
import { traceFlow } from './traceFlow'
import Preview, { GraphPanel, links } from './Preview'
import { ArrowLeft } from 'lucide-react'
import React, { useState as state, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bug,
  LayoutDashboard,
  FolderCode,
  Network,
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
function MapView({ repo, open, full = false, path, pick, viewport, ask, busy, gemini }) {
  const file = repo.files.find((f) => f.path === path)
  const { incoming, outgoing } = links(repo, path)
  const trace = React.useMemo(
    () => path ? traceFlow(repo.edges, path) : null,
    [repo.edges, path],
  )
  const flow = useRef(null)
  const large = React.useMemo(() => full && (repo.files.length > 400 || repo.edges.length > 1200)
    ? largeLayout(repo.files, repo.edges) : null, [full, repo.files, repo.edges])
  const focusPoint = useRef(null)
  React.useLayoutEffect(() => {
    focusPoint.current = large?.byPath.get(path)
  }, [large, path])
  const fitOnOpen = useRef(!viewport.current)
  const canvas = useRef(null)
  const selectFile = (p) => {
    if (!full && p)
      return open('graph', p)
    pick(p)
  }
  const [vertical, setVertical] = state(!full || window.innerWidth < 850)
  useEffect(() => {
    const pane = canvas.current
    let frame
    let lastWidth = pane.clientWidth
    let lastHeight = pane.clientHeight
    const observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = pane
      if (!clientWidth || !clientHeight) return
      if (clientWidth === lastWidth && clientHeight === lastHeight) return
      lastWidth = clientWidth
      lastHeight = clientHeight
      setVertical(!full || window.innerWidth < 850)
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const point = focusPoint.current
        if (point) {
          const graph = flow.current
          graph?.setCenter(point.x + 89, point.y + 30, { zoom: graph.getZoom() })
        } else flow.current?.fitView({ padding: '22px', duration: 0 })
      })
    })
    observer.observe(pane)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [full])
  const [nodes, edges] = React.useMemo(() => {
    if (large) return [large.nodes, []]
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
    const selected = full ? paths : paths.slice(0, 10)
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
  }, [repo.id, full, vertical, large])
  useEffect(() => {
    if (!file || !canvas.current) return
    const frame = requestAnimationFrame(() => {
      const graph = flow.current
      const node = nodes.find(n => n.data.path === path)
      if (!graph || !node || !canvas.current) return
      if (large) return graph.setCenter(node.position.x + 89, node.position.y + 30, {zoom: 1})
      const { x, y, zoom } = graph.getViewport()
      const cx = node.position.x + 89
      const cy = node.position.y + 30
      const { clientWidth: w, clientHeight: h } = canvas.current
      // Keep a selected node visible when the details pane takes some graph space.
      if (Math.abs(cx * zoom + x - w / 2) + 89 * zoom > w / 2 ||
          Math.abs(cy * zoom + y - h / 2) + 30 * zoom > h / 2)
        graph.setCenter(cx, cy, { zoom })
    })
    return () => cancelAnimationFrame(frame)
  }, [path, nodes])
  const pathsById = React.useMemo(() => large ? null :
    new Map(nodes.map(n => [n.id, n.data.path])), [nodes, large])
  const jump = target => {
    selectFile(target)
    const point = large.byPath.get(target)
    if (point && path === target)
      flow.current?.setCenter(point.x + 89, point.y + 30, {zoom: 1})
  }
  return (
    <section
      className={'panel graph-panel overflow-hidden' + (full ? '' : ' map-preview') + (file ? ' inspecting' : '')}
      onClickCapture={full ? undefined : event => {
        // File nodes expand with a selection. Keep the attribution link and Expand button independent.
        if (!event.target.closest('a, button, .react-flow__node'))
          open('graph', path)
      }}
    >
      <div className="between p-4">
        <h2>
          <Network /> {full ? 'Dependency graph' : 'Architecture map'}
        </h2>
        {large && <FileFinder layout={large} select={jump} />}
        {!full && (
          <button className="link" onClick={() => open('graph', path)}>
            Expand <Maximize2 size={14} />
          </button>
        )}
      </div>
      <div className={'graph-workspace' + (full ? ' expanded' : '')}>
      <div ref={canvas} className="map">
        <ReactFlow
          key={repo.id + full}
          onInit={instance => {
            flow.current = instance
            // The side panel measures itself during mount, after the first graph layout.
            if (fitOnOpen.current) requestAnimationFrame(() => {
              const point = focusPoint.current
              if (point) instance.setCenter(point.x + 89, point.y + 30, {zoom: 1})
              else if (canvas.current) instance.fitView({ padding: '22px', duration: 0 })
            })
          }}
          nodes={large ? large.bounds :
            !file
              ? nodes
              : nodes.map((n) => ({
                  ...n,
                  className: trace.node(n.data.path),
                }))
          }
          edges={
            !file
              ? edges
              : edges.map((e) => {
                  const from = pathsById.get(e.source)
                  const to = pathsById.get(e.target)
                  const color = trace.edge(from, to)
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
          onPaneClick={full ? event => {
            if (!large) return pick()
            const point = flow.current.screenToFlowPosition({x:event.clientX, y:event.clientY})
            const hit = nodes.find(({position:p}) => point.x >= p.x && point.x <= p.x+178 &&
              point.y >= p.y && point.y <= p.y+60)
            if (hit) jump(hit.data.path)
            else pick()
          } : undefined}
          panOnDrag={full}
          zoomOnScroll={full}
          zoomOnDoubleClick={full}
          zoomOnPinch={full}
          preventScrolling={full}
          fitViewOptions={{ padding: '22px' }}
          minZoom={0.001}
          maxZoom={2}
          colorMode="dark"
          nodesConnectable={false}
          nodesDraggable={false}
          onNodeClick={(_, n) => selectFile(n.data.path)}
        >
          <Background color="#294256" gap={21} />
          {large && <LargeMap layout={large} trace={trace} />}
          {full && <Controls showInteractive={false} orientation="horizontal" />}
        </ReactFlow>
      </div>
      {file && (
        <GraphPanel>
          <Preview
            key={file.path}
            {...{ repo, file, open, incoming, outgoing }}
            chat={<FileChat {...{ repo, file, open, ask, busy, gemini }} />}
            pick={large ? jump : selectFile}
          />
        </GraphPanel>
      )}
      </div>
      {!file && (
          <div className="text-xs px-4 py-3 text-[var(--muted)]">
            {nodes.length} of {repo.files.length} files · {full
              ? 'Select a file to see its summary and connections'
              : 'Click to expand the map or select a file to inspect it'}
          </div>
      )}
    </section>
  )
}
function ConnectGemini({ open }) {
  return <button className="btn primary" onClick={() => open('settings')}>
    <Sparkles size={16} /> Connect Gemini
  </button>
}
function Ask({ repo, open, ask, busy, gemini }) {
  const [value, set] = state('')
  return (
    <div className="ask">
      {!gemini ? <ConnectGemini open={open} /> : <>
      <h2>
        <Sparkles /> Ask RepoLens
      </h2>
      <p className="text-sm my-3">
        {gemini
          ? 'Questions and matching code are sent to Gemini.'
          : null}
      </p>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault()
          if (value.trim()) {
            ask(value, undefined, () => set(''))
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
      </>}
    </div>
  )
}
function Dashboard(p) {
  const { repo, open } = p,
    files = repo.files
  const { langs, lines, symbols } = React.useMemo(() => {
    const languages = {}
    files.forEach((f) => {
      let k = f.language || 'Other'
      languages[k] = (languages[k] || 0) + 1
    })
    return {
      langs: Object.entries(languages).sort((a, b) => b[1] - a[1]),
      lines: files.reduce((n, f) => n + (f.lineCount ?? f.content.split('\n').length), 0),
      symbols: files.reduce((n, f) => n + f.symbols.length, 0),
    }
  }, [files])
  return (
    <>
      <div className="stats">
        {[
          [Files, 'Files', files.length],
          [
            CodeXml,
            'Lines of code',
            lines,
          ],
          [Braces, 'Symbols', symbols],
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
function Turn({ question, answer, refs, mode, open, filePath }) {
  return (
    <div className="turn">
      {filePath && <small className="text-[var(--cyan)]">{filePath}</small>}
      <h2>{question}</h2>
      <small className="label">
        Gemini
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
          onClick={() => open('code', path, line)}
        >
          <CornerDownRight />
          {path} L{line}
        </button>
      ))}
    </div>
  )
}
function FileChat({ repo, file, open, ask, busy, gemini, explorer = false }) {
  const [value, set] = state('')
  const log = useRef(null)
  const [failure, setFailure] = state('')
  const [pending, setPending] = state(false)
  const turns = repo.history.filter(t => t.mode === 'gemini' && t.filePath === file.path)
  useEffect(() => {
    if (!log.current) return
    if (failure || pending) log.current.scrollTop = log.current.scrollHeight
    else if (log.current.lastElementChild)
      log.current.scrollTop = log.current.lastElementChild.offsetTop
  }, [turns.at(-1), failure, pending])
  return (
    <section className="file-chat" aria-label="File chat">
          <h2><Sparkles size={16} color="var(--cyan)" /> RepoLens AI</h2>
          <div ref={log} className="file-messages" role="log">
            <div className="welcome">Hi! How can I help you with <strong>{file.path.split('/').pop()}</strong>?</div>
            {explorer && !turns.length && (
              <p>I can review the code, suggest fixes, or help you add a feature.</p>
            )}
            {turns.map((turn, i) => <Turn key={i} {...turn} open={open} />)}
            {pending && <div role="status" className="py-3 text-cyan-200">Waiting for Gemini…</div>}
            {failure && <div role="alert" className="rounded-lg bg-rose-400/10 p-3 text-rose-200">
              {failure} Your question is still below.
            </div>}
          </div>
          {!gemini ? <ConnectGemini open={open} /> : <form className="flex gap-2" onSubmit={e => {
            e.preventDefault()
            if (!value.trim() || busy || pending) return
            setFailure('')
            setPending(true)
            ask(value.trim(), file.path, () => set(''), setFailure)
              .finally(() => setPending(false))
          }}>
            <input aria-label="Question about selected file" maxLength={6000}
              className="min-w-0 flex-1 rounded-lg border border-white/20 bg-black/20 px-3 py-2"
              placeholder="Ask about this file…" value={value}
              disabled={!!busy || pending} onChange={e => { set(e.target.value); setFailure('') }} />
            <button className="btn" disabled={!!busy || !value.trim()}>{pending ? 'Working…' : failure ? 'Retry' : 'Send'}</button>
          </form>}
    </section>
  )
}
function Chat(p) {
  const messages = p.repo.history.filter(t => t.mode === 'gemini')
  const ref = useRef()
  useEffect(() => {
    ref.current.scrollTop = ref.current.scrollHeight
  }, [p.busy, p.repo.history.length])
  return (
    <div className="dash">
      <section className="panel p-5 overflow-auto max-h-[68vh]" ref={ref}>
        {!messages.length && !p.busy && (
          <p>{p.gemini ? 'Start a conversation about ' + p.repo.name : 'Connect Gemini in Settings to start chatting.'}</p>
        )}
        {messages.map((turn, i) => (
          <Turn key={i} {...turn} open={p.open} />
        ))}
        {p.busy && <p>{p.busy}…</p>}
      </section>
      <section className="panel">
        <Ask {...p} />
      </section>
    </div>
  )
}
async function folder(list, { fileKiB, importMiB }) {
  const files = [],
    name = list[0].webkitRelativePath.split('/')[0]
  let size = 0
  for (const f of list) {
    const path = f.webkitRelativePath.slice(name.length + 1)
    if (!eligible(path) || f.size > fileKiB * 1024) continue
    size += f.size
    if (size > importMiB * 1024 * 1024)
      throw Error('Increase REPOLENS_IMPORT_MIB in .env above ' + importMiB + ' and restart RepoLens.')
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
  const removal = useRef(null)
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
  async function run(task, note = 'Loading repository', onError = warn) {
    if (busy) return
    warn('')
    wait(note)
    try {
      await task()
    } catch (err) {
      onError(err.message || 'Request failed. Please retry.')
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
    select(record || (id ? await api('/api/repos/' + id + '?compact=1') : null))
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
  const removeRepository = () => {
    if (!repo || busy) return
    removal.current.close()
    toggle(false)
    run(async () => {
      await api('/api/repos/' + repo.id, undefined, 'DELETE')
      localStorage.removeItem('lastRepo')
      await load()
    }, 'Removing repository')
  }
  const add = (data) =>
    run(async () => {
      const r = await api(
        '/api/repos?compact=1',
        typeof data === 'function' ? await data() : data,
      )
      await load(r.id, r)
    }, 'Analyzing repository')
  const ask = (question, filePath, onSuccess, onError) =>
    run(async () => {
      const answer = await api('/api/repos/' + repo.id + '/ask', { question, filePath })
      if (answer.mode !== 'gemini' || !answer.answer?.trim())
        throw Error('Gemini returned no text. Please retry.')
      select(current => current?.id === repo.id
        ? { ...current, history: [...current.history, { question, filePath, ...answer }].slice(-50) }
        : current)
      if (!filePath) open('chat')
      onSuccess?.()
    }, 'Waiting for Gemini', onError)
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
  const isGraph = view === 'graph'
  const goBack = () => history.state?.lens > 0 ? history.back() : reset()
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
      {repo && (
        <dialog ref={removal} className="remove-dialog" aria-labelledby="remove-title"
          aria-describedby="remove-description">
          <h2 id="remove-title"><Trash2 size={18} /> Remove repository?</h2>
          <p id="remove-description">
            This permanently removes the saved copy of <strong>{repo.name}</strong> and
            its chat history from RepoLens. Your GitHub repository and original files stay unchanged.
          </p>
          {info.repos.length === 1 && (
            <p>RepoLens will open a fresh copy of the example project.</p>
          )}
          <div className="flex justify-end gap-3">
            <button className="btn" onClick={() => removal.current.close()}>Cancel</button>
            <button className="btn confirm-remove" disabled={!!busy} onClick={removeRepository}>
              Remove
            </button>
          </div>
        </dialog>
      )}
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
        {repo && (
          <button
            className="remove-repo"
            disabled={!!busy}
            onClick={() => removal.current.showModal()}
          >
            <Trash2 size={14} /> Remove repository
          </button>
        )}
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
            {isGraph ? (
              <button className="workspace-back" onClick={goBack} title="Go back">
                <ArrowLeft size={15} /> Workspace
              </button>
            ) : (
              <span className="crumb">Workspace</span>
            )}
            <ChevronRight className={isGraph ? 'text-[var(--muted)]' : 'crumb'} size={15} />
            {nav[view][1]}
          </div>
          <div className="flex items-center gap-5">
            <span className="crumb text-xs flex items-center gap-2">
              <i className="rounded-full bg-emerald-400 w-2 h-2" />
              {info.gemini ? 'Gemini enabled' : 'Gemini disconnected'}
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
              <span className={isGraph ? 'max-[520px]:sr-only' : undefined}>Import repo</span>
            </button>
          </div>
        </header>
        <main className={isGraph ? 'architecture-page' : undefined}>
          {!modal && message}
          {!modal && busy && !((isGraph || view === 'code') && busy === 'Waiting for Gemini') && (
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
              {!isGraph && (
                <div className="between mb-6">
                  <div className="flex gap-3 items-center min-w-0">
                    {(history.state?.lens > 0 || view !== 'overview') && (
                      <button
                        className="btn shrink-0"
                        onClick={goBack}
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
              )}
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
                  <h2>Gemini chat</h2>
                  <p>{info.gemini ? 'Gemini enabled. ' : ''}Gemini receives your questions, the selected file (or an excerpt for large files), and related code excerpts.
                    A key entered here stays in server memory until you disconnect or stop RepoLens.</p>
                  <form className="flex flex-wrap items-center gap-3" onSubmit={e => {
                    e.preventDefault()
                    const input = e.currentTarget.elements.namedItem('apiKey')
                    const key = input.value.trim()
                    input.value = ''
                    run(async () => {
                      await api('/api/gemini', { key })
                      meta(await api('/api/repos'))
                    }, 'Verifying Gemini access')
                  }}>
                    <input type="password" name="apiKey" autoComplete="off" required
                      className="min-w-0 rounded-lg border border-white/20 bg-black/20 px-3 py-2"
                      aria-label="Gemini API key" placeholder="Gemini API key" />
                    <button className="btn primary" disabled={!!busy}>
                      {info.sessionKeyActive ? 'Replace key' : 'Connect Gemini'}
                    </button>
                    {info.sessionKeyActive && <button type="button" className="btn" disabled={!!busy}
                      onClick={() => run(async () => {
                        await api('/api/gemini', undefined, 'DELETE')
                        meta(await api('/api/repos'))
                      }, 'Removing session key')}>Remove session key</button>}
                    <a className="link" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Get API key</a>
                  </form>
                  <p className="text-xs">For automatic connection at startup, set GEMINI_API_KEY in .env. A session key overrides that setting.</p>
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
                        onClick={() => removal.current.showModal()}
                      >
                        <Trash2 />
                        Remove repository
                      </button>
                    </>
                  )}
                </section>
              ) : (
                <Tools
                  {...props}
                  renderChat={file => (
                    <FileChat key={file.path} {...props} file={file} explorer />
                  )}
                />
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
            {!info.fileKiB || !info.importMiB ? (
              <p role="alert" className="text-sm text-amber-200">
                This server is running an older version of RepoLens. Stop it, restart
                RepoLens, then refresh this page to enable larger imports.
              </p>
            ) : (
              <>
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
                      if (list.length) add(() => folder(list, info))
                    }}
                  />
                </label>
                <p className="text-sm">
                  Files over {info.fileKiB} KiB are skipped. Remove sensitive
                  data before importing.{' '}
                  {info.gemini &&
                    'Questions and matching code may be sent to Gemini.'}
                </p>
              </>
            )}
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
