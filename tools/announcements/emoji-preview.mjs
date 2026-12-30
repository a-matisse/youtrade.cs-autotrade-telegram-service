const cache = new Map()
const players = new Map()
let previous

async function fetchEmoji(id) {
  const res = await fetch('/emoji/'+id,{headers:{'X-Publisher':'local'},credentials:'omit',
    redirect:'error',signal:AbortSignal.timeout(35000)})
  if (!res.ok) throw Error()
  const type = res.headers.get('content-type')
  if (type === 'application/json') {
    await import('./lottie_light_canvas.min.js')
    return {animation:await res.json()}
  }
  if (!['video/webm','image/webp'].includes(type)) throw Error()
  return {blob:await res.blob(),video:type==='video/webm'}
}

async function play(node,id) {
  if (!cache.has(id)) {
    if (cache.size>=100) cache.delete(cache.keys().next().value)
    cache.set(id,fetchEmoji(id).catch(()=>null))
  }
  const data = await cache.get(id)
  if (!data || !node.isConnected) return
  const surface = document.createElement('span')
  surface.setAttribute('aria-hidden','true')
  node.append(surface)
  const ready = ()=>node.classList.add('playing')
  const fail = ()=>{
    players.get(node)?.()
    players.delete(node)
    node.classList.remove('playing')
    surface.remove()
  }
  try {
    if (data.animation) {
      const player = window.lottie.loadAnimation({container:surface,renderer:'canvas',
        loop:true,autoplay:true,animationData:structuredClone(data.animation)})
      players.set(node,()=>player.destroy())
      player.addEventListener('DOMLoaded',ready)
      player.addEventListener('error',fail)
      player.addEventListener('data_failed',fail)
    } else {
      const media = document.createElement(data.video ? 'video' : 'img')
      const url = URL.createObjectURL(data.blob)
      players.set(node,()=>{
        if (data.video) media.pause()
        URL.revokeObjectURL(url)
      })
      media.onerror = fail
      if (data.video) {
        media.muted = media.loop = media.playsInline = true
        media.onplaying = ready
      } else media.onload = ready
      media.src = url
      surface.append(media)
      if (data.video) await media.play()
    }
  } catch { fail() }
}

export function showPreview(preview,html,enabled) {
  if (previous===html) return
  previous = html
  const retained = new Map()
  for (const node of preview.querySelectorAll('tg-emoji')) {
    const id = node.getAttribute('emoji-id')
    if (!retained.has(id)) retained.set(id,[])
    retained.get(id).push(node)
  }
  preview.innerHTML = html
  if (!enabled) return
  for (const node of [...preview.querySelectorAll('tg-emoji')].slice(0,100)) {
    const id = node.getAttribute('emoji-id')
    const old = retained.get(id)?.shift()
    if (old && old.firstChild.data===node.textContent) {
      node.replaceWith(old)
      old.querySelector('video')?.play().catch(()=>{})
    } else void play(node,id)
  }
  for (const [node,destroy] of players) {
    if (!node.isConnected) {
      players.delete(node)
      destroy()
    }
  }
}
