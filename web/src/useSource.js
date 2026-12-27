import { useEffect, useState } from 'react'

// A late response must never replace the newly selected file.
export default function useSource(id, file) {
  const [result, setResult] = useState(null)
  useEffect(() => {
    if (!file || file.content !== undefined) return
    const controller = new AbortController()
    fetch('/api/repos/' + id + '/source?path=' + encodeURIComponent(file.path),
      { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw Error('Cannot load this file.')
        return response.json()
      })
      .then(({content}) => {
        if (!controller.signal.aborted) setResult({file, source: {...file, content}})
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({file, error: 'Cannot load this file. Select it again to retry.'})
      })
    return () => controller.abort()
  }, [id, file])
  if (file?.content !== undefined) return {source: file}
  return result?.file === file ? result : {}
}
