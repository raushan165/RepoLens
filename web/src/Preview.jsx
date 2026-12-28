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

export default function Preview({
  file,
  repo,
  open,
  pick,
  incoming,
  outgoing,
  chat,
}) {
  return (
    <aside className="preview" aria-label="Selected file">
      <div className="file-info">
      <div className="between">
        <strong>{file.path}</strong>
        <button title="Close file panel" aria-label="Close file panel" onClick={() => pick()}>
          <X size={18} />
        </button>
      </div>
      <p>{describe(repo, file)}</p>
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
                  {repo.files.filter(
                    (f) => f.path.split('/').pop() === p.split('/').pop(),
                  ).length > 1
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
