import React, { useEffect, useRef } from 'react'
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js'
import Worker from 'monaco-editor/esm/vs/editor/editor.worker.js?worker'
import 'monaco-editor/esm/vs/languages/definitions/javascript/register.js'
import 'monaco-editor/esm/vs/languages/definitions/typescript/register.js'
import 'monaco-editor/esm/vs/languages/definitions/python/register.js'
import 'monaco-editor/esm/vs/languages/definitions/css/register.js'
import 'monaco-editor/esm/vs/languages/definitions/html/register.js'
self.MonacoEnvironment = { getWorker: () => new Worker() }
monaco.editor.defineTheme('lens', {
  base: 'vs-dark',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#0a1320',
    'editor.lineHighlightBackground': '#16334a',
  },
})
export default function Source({ file, line }) {
  const host = useRef(),
    editor = useRef()
  useEffect(() => {
    const instance = (editor.current = monaco.editor.create(host.current, {
      model: null,
      theme: 'lens',
      automaticLayout: true,
      minimap: { enabled: false },
      readOnly: true,
      domReadOnly: true,
      links: false,
      fontSize: 14,
      lineHeight: 23,
      padding: { top: 12 },
      scrollBeyondLastLine: false,
      renderLineHighlight: 'all',
    }))
    return () => instance.dispose()
  }, [])
  useEffect(() => {
    if (!file) return
    const lang =
      {
        js: 'javascript',
        jsx: 'javascript',
        mjs: 'javascript',
        ts: 'typescript',
        tsx: 'typescript',
        py: 'python',
      }[file.path.split('.').pop()] || file.language.toLowerCase()
    const instance = editor.current
    const model = monaco.editor.createModel(file.content, lang)
    instance.setModel(model)
    return () => {
      instance.setModel(null)
      model.dispose()
    }
  }, [file])
  useEffect(() => {
    if (!file) return
    const ed = editor.current,
      n = Math.min(ed.getModel().getLineCount(), Math.max(1, Number(line) || 1))
    ed.setPosition({ lineNumber: n, column: 1 })
    ed.revealLineInCenter(n, monaco.editor.ScrollType.Immediate)
  }, [file, line])
  return <div className="source-editor" ref={host} />
}
