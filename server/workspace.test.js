import test from 'node:test'
import assert from 'node:assert/strict'
import { workspace, investigate } from './workspace.js'

test('workspace keeps file metadata and exact line counts without leaking source into the file list', () => {
  const files = ['', 'a\r\nb\n', 'c'].map((content, i) =>
    ({path: i + '.js', language: 'JS', symbols: [], content}))
  const repo = {files, history: [], edges: [{source:'1.js', target:'2.js'}]}
  const result = workspace(repo)
  assert.deepEqual(result.files.map(f => f.lineCount), [1,3,1])
  assert.ok(result.files.every(f => !('content' in f)))
  assert.equal(result.files[0].language, 'JS')
  assert.deepEqual(result.edges, repo.edges)
  assert.equal(files[1].content, 'a\r\nb\n')
})

test('investigation resolves exact paths and limits broad matches', () => {
  const files = [{path:'b.js', content:'x'}, {path:'src/b.js', content:'one\ntwo'}]
  assert.deepEqual(investigate(files, 'at src/b.js:2:15'), [{path:'src/b.js', line:2, text:'two'}])
  assert.equal(investigate(files, 'TWO')[0].line, 2)
  assert.equal(investigate([{path:'a.js', content:'needle\n'.repeat(500)}], 'needle').length, 200)
})
