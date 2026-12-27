import React, {useLayoutEffect, useRef, useState} from 'react'
import {useViewport} from '@xyflow/react'

export function FileFinder({layout, select}) {
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const matches = term ? layout.nodes.filter(n => n.data.path.toLowerCase().includes(term)).slice(0, 8) : []
  const choose = path => { select(path); setQuery('') }
  return (
    <div className="map-finder" onKeyDown={e => {
      if (e.key === 'Escape') setQuery('')
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && matches.length)
        choose(matches[0].data.path)
    }}>
      <input aria-label="Find file in graph" placeholder="Find file…" value={query}
        onChange={e => setQuery(e.target.value)} />
      {term && <div>
        {!matches.length && <span>No matching files</span>}
        {matches.map(({data}) => <button key={data.path} onClick={() => choose(data.path)}>
          {data.path}
        </button>)}
      </div>}
    </div>
  )
}

export default function LargeMap({layout, trace}) {
  const canvas = useRef(null)
  const {x, y, zoom} = useViewport()
  useLayoutEffect(() => {
    const el = canvas.current
    const draw = () => {
      const w = el.clientWidth, h = el.clientHeight
      const scale = Math.min(window.devicePixelRatio, 2)
      if (!w || !h) return
      if (el.width !== Math.round(w * scale) || el.height !== Math.round(h * scale)) {
        el.width = Math.round(w * scale)
        el.height = Math.round(h * scale)
      }
      const ctx = el.getContext('2d')
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.translate(x, y)
      ctx.scale(zoom, zoom)
      const left = -x/zoom, top = -y/zoom, right = left+w/zoom, bottom = top+h/zoom
      for (const {source,target,a,b} of layout.links) {
        if (a === b) continue
        if (Math.min(a.x,b.x)>right || Math.max(a.x,b.x)+178<left ||
            Math.min(a.y,b.y)>bottom || Math.max(a.y,b.y)+60<top) continue
        const color = trace?.edge(source,target)
        ctx.strokeStyle = color || (trace ? '#5091aa18' : '#5091aa70')
        ctx.lineWidth = Math.max(color ? 3 : 1.5, (color ? 1.5 : 0.6)/zoom)
        const dx = b.x-a.x, dy = b.y-a.y
        const factor = 1-1/Math.max(Math.abs(dx)/89, Math.abs(dy)/30)
        const tx = a.x+89+dx*factor, ty = a.y+30+dy*factor
        ctx.beginPath()
        ctx.moveTo(a.x+89,a.y+30)
        ctx.lineTo(tx,ty)
        if (zoom > 0.25 || color) {
          const angle = Math.atan2(dy,dx)
          for (const offset of [-0.5,0.5]) {
            ctx.moveTo(tx,ty)
            ctx.lineTo(tx-12*Math.cos(angle+offset),ty-12*Math.sin(angle+offset))
          }
        }
        ctx.stroke()
      }
      for (const {data:{path},position:{x:px,y:py}} of layout.nodes) {
        if (px>right || px+178<left || py>bottom || py+60<top) continue
        const kind = trace?.node(path)
        const color = {focus:'#51deed',up:'#c4a6ff',down:'#66e4b4'}[kind] || '#6896bb'
        ctx.globalAlpha = kind === 'dim' ? 0.24 : 1
        ctx.fillStyle = zoom < 0.22 ? color : kind === 'focus' ? '#123d4c' : '#112338'
        ctx.fillRect(px,py,178,60)
        if (zoom < 0.22) continue
        ctx.lineWidth = Math.max(2,1/zoom)
        ctx.strokeStyle = color
        ctx.strokeRect(px,py,178,60)
        const split = path.lastIndexOf('/')
        ctx.fillStyle = '#eff7ff'
        ctx.font = '600 15px sans-serif'
        ctx.fillText(path.slice(split+1),px+9,py+25,160)
        ctx.fillStyle = '#a4b4ca'
        ctx.font = '12px sans-serif'
        ctx.fillText(split < 0 ? 'Root' : path.slice(0,split).slice(-28),px+9,py+45,160)
      }
      ctx.globalAlpha = 1
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(el)
    return () => observer.disconnect()
  }, [layout, trace, x, y, zoom])
  return <canvas ref={canvas} className="absolute inset-0 w-full h-full pointer-events-none" />
}
