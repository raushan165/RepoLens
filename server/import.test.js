import { test } from 'node:test'
import assert from 'node:assert/strict'
import { githubName, clean, fileKiB } from './import.js'
test('only accepts GitHub slug or canonical URL', () => {
  assert.equal(
    githubName('https://github.com/example/work.git/'),
    'example/work',
  )
  for (const bad of [
    'file:///foo',
    'https://other.example/u/v',
    'x/..',
    'x/y?token=1',
    'x/y/z',
  ])
    assert.throws(() => githubName(bad))
})
test('exclude generated, oversized, hidden and sensitive files', () => {
  const inputs = [
    'vendor/foo.js',
    'x/node_modules/lib.js',
    '.env',
    'secrets.json',
    'serviceAccount.json',
    'privateKey.json',
    'tmp/../x.js',
    'app.py',
  ].map((path) => ({ path, content: 'hello' }))
  inputs.push({ path: 'huge.js', content: 'x'.repeat(fileKiB * 1024 + 1) })
  assert.deepEqual(clean(inputs), [{ path: 'app.py', content: 'hello' }])
})
test('keeps more than 500 eligible files and over 4 MiB of source', () => {
  const content = 'x'.repeat(8192)
  const files = Array.from({ length: 600 }, (_, i) => ({ path: i + '.js', content }))
  assert.equal(clean(files).length, files.length)
})
