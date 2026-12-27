import { test } from 'node:test'
import assert from 'node:assert/strict'
import { traceFlow } from './src/traceFlow.js'

function trace(pairs) {
  return traceFlow(pairs.map(([source, target]) => ({ source, target })), 'B')
}

test('highlights the complete chain and branches in both directions', () => {
  const flow = trace(['BA', 'AX', 'AY', 'CB', 'DC', 'EC'])
  assert.equal(flow.node('B'), 'focus')
  for (const file of 'AXY') assert.equal(flow.node(file), 'down')
  for (const file of 'CDE') assert.equal(flow.node(file), 'up')
  for (const [a, b] of ['BA', 'AX', 'AY']) assert.equal(flow.edge(a, b), '#66e4b4')
  for (const [a, b] of ['CB', 'DC', 'EC']) assert.equal(flow.edge(a, b), '#c4a6ff')
})

test('does not follow unrelated imports or other users of shared files', () => {
  const flow = trace(['BA', 'CB', 'XA', 'CY', 'CA', 'ZW'])
  for (const file of 'XYZW') assert.equal(flow.node(file), 'dim')
  for (const [a, b] of ['XA', 'CY', 'CA', 'ZW']) assert.equal(flow.edge(a, b), null)
})

test('cycles and duplicate links terminate without losing the selected node', () => {
  const flow = trace(['BA', 'BA', 'AC', 'CB', 'CD', 'BB'])
  assert.equal(flow.node('B'), 'focus')
  for (const file of 'ACD') assert.notEqual(flow.node(file), 'dim')
  for (const [a, b] of ['BA', 'AC', 'CB', 'CD', 'BB']) assert.ok(flow.edge(a, b))
  assert.equal(trace([]).node('B'), 'focus')
})
