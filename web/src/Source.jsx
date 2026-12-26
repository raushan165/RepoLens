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
    const lang =
      {
        js: 'javascript',
        jsx: 'javascript',
        mjs: 'javascript',
        ts: 'typescript',
        tsx: 'typescript',
        py: 'python',
      }[file.path.split('.').pop()] || file.language.toLowerCase()
    const instance = (editor.current = monaco.editor.create(host.current, {
      value: file.content,
      language: lang,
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
    return () => {
      const model = instance.getModel()
      instance.dispose()
      model?.dispose()
    }
  }, [file])
  useEffect(() => {
    const ed = editor.current,
      n = Math.min(ed.getModel().getLineCount(), Math.max(1, Number(line) || 1))
    ed.setPosition({ lineNumber: n, column: 1 })
    ed.revealLineInCenter(n, monaco.editor.ScrollType.Immediate)
  }, [file, line])
  return <div style={{ height: 'max(340px,58vh)', width: '100%' }} ref={host} />
}
