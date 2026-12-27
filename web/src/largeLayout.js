// Keep connected components together and pack them into rows. Avoid recursive
// traversal and crossing minimization on repositories with thousands of files.
export function largeLayout(files, edges) {
  const neighbors = new Map(files.map(f => [f.path, []]))
  for (const {source, target} of edges) {
    neighbors.get(source)?.push(target)
    neighbors.get(target)?.push(source)
  }
  const seen = new Set(), groups = []
  for (const path of neighbors.keys()) {
    if (seen.has(path)) continue
    const group = [path]
    seen.add(path)
    for (let i = 0; i < group.length; i++) {
      for (const next of neighbors.get(group[i])) {
        if (seen.has(next) || !neighbors.has(next)) continue
        seen.add(next)
        group.push(next)
      }
    }
    groups.push(group)
  }
  const columns = Math.ceil(Math.sqrt(files.length * 0.7))
  const nodes = [], byPath = new Map()
  let x = 0, y = 0
  for (const group of groups.sort((a,b) => b.length - a.length)) {
    if (x && group.length > 1 && x + group.length > columns) { x = 0; y++ }
    for (const path of group) {
      const node = {data: {path}, position: {x: x * 226, y: y * 98}}
      nodes.push(node)
      byPath.set(path, node.position)
      if (++x === columns) { x = 0; y++ }
    }
  }
  const links = edges.map(({source,target}) => ({
    source, target, a: byPath.get(source), b: byPath.get(target),
  })).filter(e => e.a && e.b)
  // React Flow only needs the extent for its built-in pan, zoom and fit controls.
  const bounds = [{
    id: 'extent', position: {x: 0, y: 0}, data: {}, selectable: false,
    style: {width: columns * 226 - 48, height: (nodes.at(-1)?.position.y ?? 0) + 60,
      opacity: 0, pointerEvents: 'none'},
  }]
  return {nodes, links, bounds, byPath}
}
