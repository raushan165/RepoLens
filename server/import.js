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

const message =
  'Please choose a smaller folder with up to 500 files and 4 MiB of source.'
export function clean(files) {
  if (!Array.isArray(files)) fail('Choose a repository folder or GitHub URL.')
  const result = new Map()
  let size = 0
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
      bytes > 262144 ||
      /-----BEGIN [^\n]*PRIVATE KEY-----|\b(?:gh[pousr]_[\w]{30,}|AIza[\w-]{35}|github_pat_[\w]{40,})/.test(
        content,
      )
    )
      continue
    size += bytes
    result.set(path, { path, content })
    if (size > 4194304 || result.size > 500) fail(message)
  }
  if (!result.size)
    fail(
      'No supported text files found. Try a folder containing JS, TS or Python source under 256 KiB per file.',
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
  const signal = AbortSignal.timeout(60000)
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
    if (size > 32 * 1024 * 1024)
      fail('Archive over 32 MiB. Import a smaller folder.')
    chunks.push(part)
  }
  const zip = await yauzl.fromBufferPromise(Buffer.concat(chunks))
  const files = []
  let bytes = 0
  try {
    if (zip.entryCount > 20000) fail(message)
    for await (const entry of zip.eachEntry()) {
      const path = entry.fileName.split('/').slice(1).join('/')
      if (
        !eligible(path) ||
        entry.uncompressedSize > 262144 ||
        ((entry.externalFileAttributes >>> 16) & 0xf000) === 0xa000
      )
        continue
      bytes += entry.uncompressedSize
      if (bytes > 4194304 || files.length >= 500) fail(message)
      const data = await buffer(await zip.openReadStreamPromise(entry))
      files.push({ path, content: data.toString('utf8') })
    }
  } finally {
    zip.close()
  }
  return clean(files)
}
