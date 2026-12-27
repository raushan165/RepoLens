import useSource from './useSource'
import React from 'react'
import { CodeXml, X } from 'lucide-react'

export function links(repo, path) {
  const incoming = new Set(),
    outgoing = new Set()
  for (const e of repo.edges) {
    if (e.source === path) outgoing.add(e.target)
    if (e.target === path) incoming.add(e.source)
  }
  return { incoming, outgoing }
}
const list = (items) =>
  new Intl.ListFormat('en').format(items.slice(0, 4)) +
  (items.length > 4 ? ' and ' + (items.length - 4) + ' more' : '')
function describe(repo, file) {
  const { path, content, language, symbols } = file
  const routes = repo.routes
    .filter((r) => r.file === path)
    .map((r) => r.method + ' ' + r.path)
  const functions = [
    ...new Set(symbols.filter((s) => s.kind !== 'variable').map((s) => s.name)),
  ]
  const requests = [
    ...new Set(
      [
        ...content.matchAll(
          /(?:fetch|axios\.(?:get|post|patch|delete|put))\s*\(\s*['"]([^'"?\s]+)['"?]/g,
        ),
      ].map((x) => x[1]),
    ),
  ]
  const sentences = []
  if (routes.length) sentences.push('This file handles ' + list(routes) + '.')
  if (/\.[jt]sx$/.test(path) && /<[A-Za-z]/.test(content)) {
    const component = functions.find((n) => /^[A-Z]/.test(n))
    const tags = [
      ...new Set([...content.matchAll(/<([A-Z]\w*)\b/g)].map((m) => m[1])),
    ]
    sentences.push(
      'It renders ' +
        (component ? 'the ' + component + ' component' : 'a user interface') +
        (tags.length ? ' using ' + list(tags) : '') +
        '.',
    )
  }
  if (functions.length) sentences.push('It defines ' + list(functions) + '.')
  if (requests.length)
    sentences.push('It sends requests to ' + list(requests) + '.')
  const dependencies = links(repo, path).outgoing
  const known = new Set(
    repo.files
      .filter((f) => dependencies.has(f.path))
      .flatMap((f) => f.symbols.map((s) => s.name)),
  )
  const calls = [
    ...new Set(
      [...content.matchAll(/\b([a-zA-Z_$][\w$]*)\s*\(/g)]
        .map((m) => m[1])
        .filter((n) => known.has(n) && !functions.includes(n)),
    ),
  ]
  if (calls.length)
    sentences.push('It calls ' + list(calls) + ' from connected files.')
  const messages = [
    ...content.matchAll(/throw new Error\(['"]([^'"]{1,80})['"]/g),
  ].map((m) => m[1])
  if (messages.length)
    sentences.push('It reports errors such as “' + messages[0] + '”.')
  if (!sentences.length) {
    if (symbols.length)
      sentences.push(
        'This ' +
          language +
          ' file declares ' +
          list(symbols.map((s) => s.name)) +
          '.',
      )
    else if (path.endsWith('.json')) {
      try {
        const obj = JSON.parse(content)
        sentences.push(
          Array.isArray(obj)
            ? 'This JSON list holds ' + obj.length + ' entries.'
            : 'This JSON document contains ' +
                (list(Object.keys(obj)) || 'no named fields') +
                '.',
        )
      } catch {}
    } else if (path.endsWith('.md'))
      sentences.push(
        'This document covers ' +
          (list([...content.matchAll(/^#+ (.+)$/gm)].map((m) => m[1])) ||
            path) +
          '.',
      )
    else if (/\.s?css$/.test(path))
      sentences.push(
        'This stylesheet defines styles for ' +
          (list([...content.matchAll(/([.#][\w-]+)\s*\{/g)].map((m) => m[1])) ||
            'the interface') +
          '.',
      )
  }
  if (!sentences.length)
    sentences.push(
      'This ' +
        language +
        ' file contains ' +
        content.split('\n').length +
        ' lines. No named symbols or routes were detected.',
    )
  const text = sentences.slice(0, 4).join(' ').replace(/^It /, 'This file ')
  return text.length > 460 ? text.slice(0, 457) + '…' : text
}
const sizeKey = 'repolens.graph.chatRatio'
const defaultChatRatio = 0.3

export function GraphPanel({ children }) {
  const panel = React.useRef(null)
  const drag = React.useRef(null)
  const [available, setAvailable] = React.useState(null)
  const [preferred, setPreferred] = React.useState(() => {
    const saved = Number(localStorage.getItem(sizeKey))
    return saved > 0 && saved < 1 ? saved : defaultChatRatio
  })
  const [mobileWidth, setMobileWidth] = React.useState(null)
  React.useLayoutEffect(() => {
    const workspace = panel.current.parentElement
    const measure = () => setAvailable(workspace.clientWidth)
    const observer = new ResizeObserver(measure)
    measure()
    observer.observe(workspace)
    return () => observer.disconnect()
  }, [])

  // On phones the panel floats above the graph instead of squeezing it.
  const overlay = available !== null && available <= 560
  const max = Math.max(0, available - (overlay ? 0 : 210))
  const min = Math.min(260, overlay ? max : Math.round(available * defaultChatRatio))
  const clamp = n => Math.round(Math.max(min, Math.min(n, max)))
  const width = clamp(overlay ? (mobileWidth ?? max) : available * preferred)
  const resize = n => {
    if (overlay) setMobileWidth(n)
    else setPreferred(n === null ? defaultChatRatio : n / available)
  }
  const save = n => {
    resize(n)
    if (overlay) return
    if (n === null) localStorage.removeItem(sizeKey)
    else localStorage.setItem(sizeKey, String(n / available))
  }
  const sizeAt = x => clamp(drag.current.width + drag.current.x - x)

  return (
    <div ref={panel} className={'graph-side' + (overlay ? ' floating' : '')} style={{ width: available === null ? preferred * 100 + '%' : width }}>
      <div
        className="graph-divider"
        role="separator"
        aria-label="Resize file and chat panel"
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={width}
        aria-valuetext={width + ' pixels'}
        tabIndex={0}
        title="Drag to resize · Double-click to reset"
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { id: e.pointerId, x: e.clientX, width }
        }}
        onPointerMove={e => {
          if (drag.current?.id === e.pointerId) resize(sizeAt(e.clientX))
        }}
        onPointerUp={e => {
          if (drag.current?.id !== e.pointerId) return
          save(sizeAt(e.clientX))
          drag.current = null
        }}
        onLostPointerCapture={() => { drag.current = null }}
        onDoubleClick={() => save(null)}
        onKeyDown={e => {
          const step = e.shiftKey ? 50 : 10
          const sizes = { ArrowLeft: width + step, ArrowRight: width - step, Home: max, End: min }
          if (typeof sizes[e.key] !== 'number' && e.key !== 'Enter') return
          e.preventDefault()
          save(e.key === 'Enter' ? null : clamp(sizes[e.key]))
        }}
      />
      {children}
    </div>
  )
}

export default function Preview({
  file,
  repo,
  open,
  pick,
  incoming,
  outgoing,
  chat,
}) {
  const {source, error} = useSource(repo.id, file)
  const description = React.useMemo(() => source && describe(repo, source), [repo, source])
  const counts = React.useMemo(() => {
    const names = new Map()
    for (const f of repo.files) {
      const name = f.path.split('/').pop()
      names.set(name, (names.get(name) || 0) + 1)
    }
    return names
  }, [repo.files])
  return (
    <aside className="preview" aria-label="Selected file">
      <div className="file-info">
      <div className="between">
        <strong>{file.path}</strong>
        <button title="Close file panel" aria-label="Close file panel" onClick={() => pick()}>
          <X size={18} />
        </button>
      </div>
      <p>{error || description || 'Loading summary…'}</p>
      {[
        [incoming, 'Used by', 'up'],
        [outgoing, 'Uses', 'down'],
      ].map(
        ([paths, label, kind]) =>
          paths.size > 0 && (
            <div className={'neighbors ' + kind} key={label}>
              <b>{label}</b>
              {[...paths].map((p) => (
                <button key={p} title={p} onClick={() => pick(p)}>
                  {counts.get(p.split('/').pop()) > 1
                    ? p
                    : p.split('/').pop()}
                </button>
              ))}
            </div>
          ),
      )}
      {!incoming.size && !outgoing.size && (
        <p>No direct connections detected.</p>
      )}
      <button
        className="btn primary"
        onClick={() => open('code', file.path, 1)}
      >
        <CodeXml size={16} />
        View source
      </button>
      </div>
      {chat}
    </aside>
  )
}
