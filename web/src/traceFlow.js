// Walk each direction independently so shared dependencies don't pull in siblings.
function reachable(graph, start) {
  const seen = new Set([start])
  const queue = [start]
  for (let i = 0; i < queue.length; i++) {
    for (const next of graph.get(queue[i]) || []) {
      if (seen.has(next)) continue
      seen.add(next)
      queue.push(next)
    }
  }
  return seen
}

export function traceFlow(edges, path) {
  const imports = new Map()
  const users = new Map()
  for (const { source, target } of edges) {
    if (!imports.has(source)) imports.set(source, [])
    if (!users.has(target)) users.set(target, [])
    imports.get(source).push(target)
    users.get(target).push(source)
  }
  const dependencies = reachable(imports, path)
  const dependents = reachable(users, path)
  return {
    node(file) {
      if (file === path) return 'focus'
      if (dependents.has(file)) return 'up'
      return dependencies.has(file) ? 'down' : 'dim'
    },
    edge(source, target) {
      if (source === path) return '#66e4b4'
      if (dependents.has(target)) return '#c4a6ff'
      return dependencies.has(source) ? '#66e4b4' : null
    },
  }
}
