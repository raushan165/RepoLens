import test from 'node:test'
import assert from 'node:assert/strict'
import { largeLayout } from './src/largeLayout.js'

test('large graphs retain all files including isolated files, cycles and branches', () => {
  const files = Array.from({length: 3126}, (_, i) => ({path: String(i)}))
  const edges = [{source:'1',target:'2'}, {source:'2',target:'1'}, {source:'1',target:'3'}]
  const graph = largeLayout(files, edges)
  assert.equal(graph.byPath.size, files.length)
  assert.equal(new Set(graph.nodes.map(n => JSON.stringify(n.position))).size, files.length)
  assert.equal(graph.links.length, edges.length)
  for (const link of graph.links) {
    assert.equal(link.a, graph.byPath.get(link.source))
    assert.equal(link.b, graph.byPath.get(link.target))
  }
  const {width, height} = graph.bounds[0].style
  for (const {x, y} of graph.byPath.values()) {
    assert.ok(x >= 0 && x + 178 <= width && y >= 0 && y + 60 <= height)
  }
})
