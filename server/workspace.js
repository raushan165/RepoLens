// Keep source in the local snapshot until the user opens a file.
export function workspace(repo) {
  return {
    ...repo,
    files: repo.files.map(({ content, ...file }) => {
      let lineCount = 1
      for (let i = content.indexOf('\n'); i !== -1; i = content.indexOf('\n', i + 1)) lineCount++
      return { ...file, lineCount }
    }),
  }
}

export function investigate(files, q) {
  if (!q.trim()) return []
  const matches = [],
    query = q.trim().toLowerCase()
  for (const frame of q.split('\n')) {
    if (matches.length >= 200) return matches
    if (!frame.includes(':') && !frame.includes('"')) continue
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
  if (matches.length) return matches.slice(0, 200)
  const needle = query.split(/\n/)[0].split(/:\s+/).pop().split(/\s+at\s+/)[0]
  for (const f of files) {
    if (f.path.toLowerCase().includes(query))
      matches.push({ path: f.path, line: 1, text: 'File name' })
    if (matches.length >= 200) return matches
    if (!needle || !f.content.toLowerCase().includes(needle)) continue
    const lines = f.content.split('\n')
    for (let i = 0; i < lines.length; i++) {
      if (needle && lines[i].toLowerCase().includes(needle))
        matches.push({ path: f.path, line: i + 1, text: lines[i] })
      if (matches.length >= 200) return matches
    }
  }
  return matches
}
