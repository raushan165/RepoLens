import React, { useState, useMemo, lazy, Suspense } from 'react'
import {
  Search,
  FileCode2,
  ArrowUpRight,
  Download,
  ArrowRight,
  GitFork,
  Copy,
  Check,
} from 'lucide-react'
import Markdown from 'react-markdown'
import './tools.css'

const Source = lazy(() => import('./Source'))
function affected(repo, path) {
  const seen = new Set([path]),
    list = [],
    queue = [{ path, depth: 0 }],
    incoming = new Map()
  for (const e of repo.edges) {
    if (!incoming.has(e.target)) incoming.set(e.target, [])
    incoming.get(e.target).push(e)
  }
  for (const item of queue)
    for (const e of incoming.get(item.path) || []) {
      if (seen.has(e.source)) continue
      seen.add(e.source)
      const row = {
        path: e.source,
        depth: item.depth + 1,
        via: e.target,
        line: e.line,
      }
      queue.push(row)
      list.push(row)
    }
  return list
}
function documentation(repo) {
  const safe = (s) => String(s).replace(/[`\r\n]/g, '')
  return [
    '# ' + safe(repo.name),
    '## Repository overview',
    repo.files.length +
      ' files · ' +
      repo.edges.length +
      ' dependencies · ' +
      repo.routes.length +
      ' API routes',
    '## API routes',
    repo.routes
      .map(
        (r) =>
          '- `' +
          safe(r.method + ' ' + r.path) +
          '` — `' +
          safe(r.file) +
          ':' +
          r.line +
          '`',
      )
      .join('\n') || 'No routes detected.',
    '## File reference',
    ...repo.files.map((f) => {
      const deps = repo.edges.filter((e) => e.source === f.path)
      return (
        '### `' +
        safe(f.path) +
        '`\n\n' +
        f.language +
        ' · ' +
        f.content.split('\n').length +
        ' lines\n\n' +
        f.symbols
          .map(
            (s) =>
              '- ' + s.kind + ' `' + safe(s.name) + '` (line ' + s.line + ')',
          )
          .join('\n') +
        (deps.length
          ? '\n\nDepends on ' +
            deps.map((e) => '`' + safe(e.target) + '`').join(', ')
          : '')
      )
    }),
  ].join('\n\n')
}
function Tools({ repo, view, path, line, open, page, go: update }) {
  const q = page.query || '',
    setQ = (query) => update({ ...page, query }),
    [copied, copy] = useState(false)
  const files = repo.files,
    file = files.find((f) => f.path === path) || files[0]
  const go = (p, l = 1) => open('code', p, l)
  const rows = useMemo(() => {
    if (!q.trim() || !['debug', 'search'].includes(view)) return []
    const matches = [],
      query = q.trim().toLowerCase()
    if (view === 'debug') {
      for (const frame of q.split('\n')) {
        const clean = frame.replaceAll('\\', '/')
        const hit =
          files
            .filter(
              (f) =>
                clean.includes(f.path + ':') ||
                clean.includes('"' + f.path + '"'),
            )
            .sort((a, b) => b.path.length - a.path.length)[0] ||
          files.find(
            (f) =>
              clean.includes(f.path.split('/').pop() + ':') ||
              clean.includes(f.path.split('/').pop() + '"'),
          )
        if (hit) {
          const n =
            Number(
              clean
                .split(hit.path.split('/').pop())
                .pop()
                .match(/^(?::|", line )(\d+)/)?.[1],
            ) || 1
          matches.push({
            path: hit.path,
            line: n,
            text: hit.content.split('\n')[n - 1] || frame,
          })
        }
      }
      if (matches.length) return matches
    }
    const needles =
      view === 'debug'
        ? query
            .split(/\n/)[0]
            .split(/:\s+/)
            .pop()
            .split(/\s+at\s+/)
            .slice(0, 1)
        : [query]
    for (const f of files) {
      if (f.path.toLowerCase().includes(query))
        matches.push({ path: f.path, line: 1, text: 'File name' })
      const lines = f.content.split('\n')
      for (let i = 0; i < lines.length; i++) {
        if (needles.some((k) => k && lines[i].toLowerCase().includes(k)))
          matches.push({ path: f.path, line: i + 1, text: lines[i] })
        if (matches.length >= 200) return matches
      }
    }
    return matches
  }, [q, view, files])
  const md = useMemo(
    () => (view === 'docs' ? documentation(repo) : ''),
    [repo, view],
  )
  const impacts = useMemo(
    () => (view === 'impact' && file ? affected(repo, file.path) : []),
    [view, repo, file],
  )
  if (!file) return <p>No source files available.</p>
  const chooser = (
    <select
      aria-label="Select file"
      value={file.path}
      onChange={(e) =>
        open(view === 'code' ? 'graph' : view, e.target.value, 1)
      }
    >
      {files.map((f) => (
        <option key={f.path}>{f.path}</option>
      ))}
    </select>
  )
  return (
    <div className="rltools">
      {view === 'code' && (
        <div className="panel rl-editor">
          <aside>
            <label>
              <Search size={16} />
              <input
                placeholder="Filter files"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            {files
              .filter((f) => f.path.toLowerCase().includes(q.toLowerCase()))
              .map((f) => (
                <button
                  title={f.path}
                  key={f.path}
                  className={f === file ? 'sel' : ''}
                  onClick={() => open('graph', f.path)}
                >
                  <FileCode2 size={15} />
                  <span>{f.path}</span>
                </button>
              ))}
          </aside>
          <div style={{ minWidth: 0 }}>
            <div className="rlbar">
              {chooser}
              <button
                className="btn"
                onClick={() => open('impact', file.path, 1)}
              >
                <GitFork size={15} />
                Impact
              </button>
            </div>
            <Suspense fallback={<p>Opening source…</p>}>
              <Source file={file} line={line} />
            </Suspense>
            <div className="rlbar">
              <small>
                {file.language} · {file.content.split('\n').length} lines
              </small>
              {file.symbols.length > 0 && (
                <select
                  value=""
                  aria-label="Jump to symbol"
                  onChange={(e) => go(file.path, Number(e.target.value))}
                >
                  <option value="" disabled>
                    Jump to symbol
                  </option>
                  {file.symbols.map((s, i) => (
                    <option key={i} value={s.line}>
                      {s.name} · L{s.line}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>
      )}
      {['search', 'debug'].includes(view) && (
        <div className="panel rlbox">
          {view === 'search' ? (
            <label>
              <Search size={18} />
              <input
                autoFocus
                placeholder="Search file names, functions or source text…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
          ) : (
            <>
              <p>
                Paste a stack trace or error message to find matching lines in
                this snapshot. Check the first matching frame and its callers.
              </p>
              <textarea
                rows={5}
                placeholder={
                  'Error: Cart is empty\n    at checkout (server/services/checkout.js:6:51)'
                }
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </>
          )}
          <p>
            {q.trim()
              ? rows.length
                ? (rows.length === 200 ? 'First 200' : rows.length) + ' matches'
                : 'No matches. Try a shorter phrase.'
              : view === 'search'
                ? 'Search across ' +
                  files.length +
                  ' files or select an API route below.'
                : 'Matches will appear here.'}
          </p>
          {(q.trim()
            ? rows
            : view === 'search'
              ? repo.routes.map((r) => ({
                  path: r.file,
                  line: r.line,
                  text: r.method + ' ' + r.path,
                }))
              : []
          ).map((r, i) => (
            <button
              className="rlrow"
              key={i}
              onClick={() => go(r.path, r.line)}
            >
              <span>
                {r.path}:{r.line}
                <code>{r.text}</code>
              </span>
              <ArrowUpRight size={17} />
            </button>
          ))}
          {view === 'debug' && rows[0] && (
            <button
              className="btn primary"
              onClick={() => open('impact', rows[0].path, 1)}
            >
              View potential callers <ArrowRight size={16} />
            </button>
          )}
        </div>
      )}
      {view === 'impact' && (
        <div className="panel rlbox">
          <p>
            Select the file you plan to change. Each potential dependency is
            listed once, along its shortest known path.
          </p>
          {chooser}
          <h3>
            {impacts.length} potentially affected{' '}
            {impacts.length === 1 ? 'file' : 'files'}
          </h3>
          <p>
            {impacts.filter((i) => i.depth === 1).length} direct ·{' '}
            {impacts.filter((i) => i.depth > 1).length} indirect · Static
            analysis can miss dynamic calls.
          </p>
          {impacts.map((r) => (
            <button
              className="rlrow"
              key={r.path}
              onClick={() => go(r.path, r.line)}
            >
              <span>
                {r.path}
                <code>
                  {r.depth === 1 ? 'Direct' : r.depth + ' steps'} · via {r.via}
                </code>
              </span>
              <ArrowUpRight size={18} />
            </button>
          ))}
        </div>
      )}
      {view === 'docs' && (
        <div className="panel rlbox">
          <div className="rlbar">
            <button
              className="btn"
              onClick={async () => {
                await navigator.clipboard.writeText(md)
                copy(true)
                setTimeout(() => copy(false), 1600)
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}{' '}
              {copied ? 'Copied' : 'Copy Markdown'}
            </button>
            <button
              className="btn primary"
              onClick={() => {
                const a = document.createElement('a')
                a.href = URL.createObjectURL(
                  new Blob([md], { type: 'text/markdown' }),
                )
                a.download = 'REPOSITORY.md'
                a.click()
                setTimeout(() => URL.revokeObjectURL(a.href), 1000)
              }}
            >
              <Download size={16} />
              Download
            </button>
          </div>
          <article>
            <Markdown skipHtml components={{ img: () => null }}>
              {md}
            </Markdown>
          </article>
        </div>
      )}
    </div>
  )
}
export default function ToolView(props) {
  return <Tools key={props.repo.id + props.view} {...props} />
}
