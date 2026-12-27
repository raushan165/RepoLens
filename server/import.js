import yauzl from 'yauzl'
import { buffer } from 'node:stream/consumers'

export function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status, publicMessage: message })
}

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

function positiveInteger(name, fallback) {
  const value = Number(process.env[name])
  return Number.isSafeInteger(value) && value > 0 ? value : fallback
}

// Limit in-memory transfers, not the number of indexed files.
export const importMiB = positiveInteger('REPOLENS_IMPORT_MIB', 128)
export const fileKiB = positiveInteger('REPOLENS_FILE_KIB', 256)
const archiveEntries = positiveInteger('REPOLENS_ARCHIVE_ENTRIES', 100000)
const archiveBytes = importMiB * 1024 * 1024
export const sizeError = 'Import exceeds ' + importMiB +
  ' MiB. Increase REPOLENS_IMPORT_MIB in .env and restart RepoLens.'

export function clean(files) {
  if (!Array.isArray(files)) fail('Choose a repository folder or GitHub URL.')
  const result = new Map()
  for (const item of files) {
    const { path, content } = item || {}
    if (
      !eligible(path) ||
      typeof content !== 'string' ||
      !content.trim() ||
      content.includes('\0')
    )
      continue
    const bytes = Buffer.byteLength(content)
    if (
      bytes > fileKiB * 1024 ||
      /-----BEGIN [^\n]*PRIVATE KEY-----|\b(?:gh[pousr]_[\w]{30,}|AIza[\w-]{35}|github_pat_[\w]{40,})/.test(
        content,
      )
    )
      continue
    result.set(path, { path, content })
  }
  if (!result.size)
    fail(
      'No supported text files found. Try a folder containing JS, TS or Python source up to ' + fileKiB + ' KiB per file.',
    )
  return [...result.values()].sort((a, b) => a.path.localeCompare(b.path))
}

export function githubName(url) {
  const name = String(url)
    .trim()
    .replace(/^https:\/\/github\.com\//i, '')
    .replace(/\/$/, '')
    .replace(/\.git$/, '')
  if (!/^[\w-]{1,39}\/[\w.-]{1,100}$/.test(name) || /\/\.+$/.test(name))
    fail('Enter a GitHub repository such as owner/project.')
  return name
}

export async function githubFiles(name, token) {
  const signal = AbortSignal.timeout(240000)
  const headers = { 'User-Agent': 'RepoLens-local' }
  if (token) headers.Authorization = 'Bearer ' + token
  const res = await fetch('https://api.github.com/repos/' + name + '/zipball', {
    signal,
    headers,
    redirect: 'manual',
  })
  if (res.status === 404)
    fail('Repository unavailable. Check the URL and repository access.')
  if (res.status === 403 || res.status === 429)
    fail(
      'GitHub denied access or rate limited this request. Try a local folder.',
    )
  if (res.status !== 302)
    fail(
      'GitHub could not open the repository. Check your token or try importing a folder.',
    )
  const link = new URL(res.headers.get('location'))
  if (link.origin !== 'https://codeload.github.com')
    fail('Unexpected GitHub archive URL.')
  const archive = await fetch(link, { signal, redirect: 'error' })
  if (!archive.ok) fail('GitHub archive unavailable. Check the default branch.')
  const chunks = []
  let size = 0
  for await (const part of archive.body) {
    size += part.length
    if (size > archiveBytes) fail(sizeError, 413)
    chunks.push(part)
  }
  const zip = await yauzl.fromBufferPromise(Buffer.concat(chunks))
  chunks.length = 0
  const files = []
  let bytes = 0
  try {
    if (zip.entryCount > archiveEntries)
      fail('Too many ZIP entries. Increase REPOLENS_ARCHIVE_ENTRIES in .env and restart RepoLens.', 413)
    for await (const entry of zip.eachEntry()) {
      const path = entry.fileName.split('/').slice(1).join('/')
      if (
        !eligible(path) ||
        entry.uncompressedSize > fileKiB * 1024 ||
        ((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000
      )
        continue
      bytes += entry.uncompressedSize
      if (bytes > archiveBytes) fail(sizeError, 413)
      const data = await buffer(await zip.openReadStreamPromise(entry))
      files.push({ path, content: data.toString('utf8') })
    }
  } finally {
    zip.close()
  }
  return clean(files)
}
