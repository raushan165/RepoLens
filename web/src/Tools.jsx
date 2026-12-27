import useSource from './useSource'
import { investigate } from '../../server/workspace.js'
import React, { useState, useMemo, lazy, Suspense } from 'react'
import {
  Search,
  FileCode2,
  ArrowUpRight,
  Download,
  ArrowRight,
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
function documentation(repo, files = repo.files) {
  const byFile = new Map()
  for (const edge of repo.edges) {
    if (!byFile.has(edge.source)) byFile.set(edge.source, [])
    byFile.get(edge.source).push(edge)
  }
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
    ...files.map((f) => {
      const deps = byFile.get(f.path) || []
      return (
        '### `' +
        safe(f.path) +
        '`\n\n' +
        f.language +
        ' · ' +
        (f.lineCount ?? f.content.split('\n').length) +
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
function Tools({ repo, view, path, line, open, page, go: update, renderChat }) {
  const q = page.query || '',
    setQ = (query) => update({ ...page, query }),
    [copied, copy] = useState(false)
  const files = repo.files,
    file = files.find((f) => f.path === path) || files[0]
  const go = (p, l = 1) => view === 'code'
    ? update({ ...page, path: p, line: l })
    : open('code', p, l)
  const {source, error} = useSource(repo.id, view === 'code' ? file : null)
  const [search, setSearch] = useState(null)
  const rows = search?.query === q ? search.rows : []
  React.useEffect(() => {
    if (!q.trim() || view !== 'debug') return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        let results
        if (files[0]?.content !== undefined) results = investigate(files, q)
        else {
          const response = await fetch('/api/repos/' + repo.id + '/investigate', {
            method: 'POST', signal: controller.signal,
            headers: {'Content-Type': 'application/json'}, body: JSON.stringify({query:q}),
          })
          const data = await response.json()
          if (!response.ok) throw Error(data.error || 'Search failed.')
          results = data
        }
        if (!controller.signal.aborted) setSearch({query:q, rows:results})
      } catch (err) {
        if (!controller.signal.aborted) setSearch({query:q, rows:[], error:err.message})
      }
    }, 350)
    return () => { clearTimeout(timer); controller.abort() }
  }, [q, view, files, repo.id])
  const [docPage, setDocPage] = useState(0)
  const md = useMemo(() => view === 'docs'
    ? documentation(repo, files.slice(docPage * 25, docPage * 25 + 25)) : '',
    [repo, view, docPage, files])
  const impacts = useMemo(
    () => (view === 'impact' && file ? affected(repo, file.path) : []),
    [view, repo, file],
  )
  if (!file) return <p>No source files available.</p>
  const chooser = files.length > 200 ? (
    <FilePicker files={files} file={file} choose={p => view === 'code' ? go(p) : open(view, p, 1)} />
  ) : (
    <select
      aria-label="Select file"
      value={file.path}
      onChange={(e) =>
        view === 'code' ? go(e.target.value) : open(view, e.target.value, 1)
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
            <FileList key={q} files={files} query={q} file={file} go={go} />
          </aside>
          <div className="source-column">
            <div className="rlbar">{chooser}</div>
            <Suspense fallback={<p>Opening source…</p>}>
              {!source && <p role="status">{error || 'Opening source…'}</p>}
              <Source file={source} line={line} />
            </Suspense>
            <div className="rlbar">
              <small>
                {file.language} · {file.lineCount ?? file.content.split('\n').length} lines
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
          {renderChat(file)}
        </div>
      )}
      {view === 'debug' && (
        <div className="panel rlbox">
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
          <p>
            {q.trim()
              ? search?.query !== q ? 'Searching…' : search.error || (rows.length
                ? (rows.length === 200 ? 'First 200' : rows.length) + ' matches'
                : 'No matches. Try a shorter phrase.')
              : 'Matches will appear here.'}
          </p>
          {rows.map((r, i) => (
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
          {rows[0] && (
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
                await navigator.clipboard.writeText(documentation(repo))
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
                  new Blob([documentation(repo)], { type: 'text/markdown' }),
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
          {files.length > 25 && <div className="rlbar">
            <button className="btn" disabled={!docPage} onClick={() => setDocPage(docPage - 1)}>Previous</button>
            File reference · {docPage + 1} / {Math.ceil(files.length / 25)}
            <button className="btn" disabled={(docPage + 1)*25 >= files.length}
              onClick={() => setDocPage(docPage + 1)}>Next</button>
          </div>}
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

function FileList({files, query, file, go}) {
  const [page, setPage] = useState(0)
  const filtered = useMemo(() => {
    const term = query.toLowerCase()
    return term ? files.filter(f => f.path.toLowerCase().includes(term)) : files
  }, [files, query])
  const size = 50
  return <>
    {filtered.length > size && <div className="file-pages">
      <button aria-label="Previous files" disabled={!page} onClick={() => setPage(page-1)}>‹</button>
      {page+1}/{Math.ceil(filtered.length/size)}
      <button aria-label="Next files" disabled={(page+1)*size >= filtered.length}
        onClick={() => setPage(page+1)}>›</button>
    </div>}
    {!filtered.length && <p>No matching files</p>}
    {filtered.slice(page*size, (page+1)*size).map(f => (
      <button title={f.path} key={f.path} className={f === file ? 'sel' : ''} onClick={() => go(f.path)}>
        <FileCode2 size={15} /><span>{f.path}</span>
      </button>
    ))}
  </>
}

function FilePicker({files, file, choose}) {
  const [expanded, setExpanded] = useState(false)
  const [query, setQuery] = useState('')
  return <div className="file-picker" onKeyDown={e => {
    if (e.key === 'Escape') setExpanded(false)
  }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setExpanded(false) }}>
    <button aria-label="Select file" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {file.path} ▾
    </button>
    {expanded && <div>
      <label><Search size={16} /><input autoFocus placeholder="Find file by path" value={query}
        onChange={e => setQuery(e.target.value)} /></label>
      <FileList key={query} files={files} file={file} query={query}
        go={p => { choose(p); setExpanded(false); setQuery('') }} />
    </div>}
  </div>
}
