import type {Skin} from './model'

type Point=[number,number]
const cache=new Map<string,Promise<Shape>>()
export type Shape=ReturnType<typeof extract>

// Keep directed edges between foreground and background. Each closed ring, including
// the inside of a trigger guard, retains its own winding and animation length.
function rings(mask:Uint8Array,w:number){
  const edges=new Map<number,number[]>()
  const stride=w+1
  function edge(a:number,b:number){
    const adjacent=edges.get(a)
    if(adjacent)adjacent.push(b)
    else edges.set(a,[b])
  }
  for(let i=0;i<mask.length;i++){
    if(!mask[i])continue
    const x=i%w,a=i+Math.floor(i/w),b=a+stride
    if(!mask[i-w])edge(a,a+1)
    if(x===w-1||!mask[i+1])edge(a+1,b+1)
    if(!mask[i+w])edge(b+1,b)
    if(!x||!mask[i-1])edge(b,a)
  }
  const result:Point[][]=[]
  for(const origin of edges.keys()){
    while(edges.has(origin)){
      const points:Point[]=[]
      let pos=origin
      do{
        const next=edges.get(pos)!
        points.push([pos%stride,Math.floor(pos/stride)])
        if(next.length===1)edges.delete(pos)
        pos=next.pop()!
      }while(pos!==origin)
      if(points.length>=14)result.push(points)
    }
  }
  return result.sort((a,b)=>b.length-a.length)
}

function simplify(points:Point[]){
  const kept=[points[0]]
  function segment(i:number,j:number){
    const [x,y]=points[i],dx=points[j][0]-x,dy=points[j][1]-y
    let best=.8*Math.hypot(dx,dy),split=0
    for(let k=i+1;k<j;k++){
      const distance=Math.abs((points[k][0]-x)*dy-(points[k][1]-y)*dx)
      if(distance>best){best=distance;split=k}
    }
    if(split){segment(i,split);segment(split,j)}
    else kept.push(points[j])
  }
  segment(0,points.length-1)
  // A quadratic round-over follows each vertex without clipping the original alpha.
  const mix=([a,b]:Point,[x,y]:Point,t=.5):Point=>[a+(x-a)*t,b+(y-b)*t]
  const start=mix(kept.at(-1)!,kept[0])
  let d='M'+start.join(' '),length=0,from=start
  const segments=kept.map((p,i)=>{
    const to=mix(p,kept[(i+1)%kept.length])
    const segment={from,p,to,index:d.length,at:length}
    // Chord and control polygon give lower and upper bounds on arc length.
    const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])
    length+=(distance(from,to)+distance(from,p)+distance(p,to))/2
    d+='Q'+p.join(' ')+' '+to.join(' ')
    from=to
    return {...segment,end:length}
  })
  const full=d+'Z'
  function prefix(progress:number){
    if(progress<=0)return ''
    if(progress>=1)return full
    // Split only the active quadratic. Completed curves always keep their exact
    // geometry, including the closing edge. No wrapping dash on the far end.
    const distance=progress*length
    const s=segments.find(seg=>seg.end>distance)
    if(!s)return full
    const t=(distance-s.at)/(s.end-s.at)
    const control=mix(s.from,s.p,t)
    return d.slice(0,s.index)+'Q'+control.join(' ')+' '+mix(control,mix(s.p,s.to,t),t).join(' ')
  }
  return {full,prefix}
}

function extract(image:HTMLImageElement){
  const w=image.naturalWidth,h=image.naturalHeight
  const source=document.createElement('canvas')
  source.width=w
  source.height=h
  const c=source.getContext('2d')!
  c.drawImage(image,0,0)
  const pixels=c.getImageData(0,0,w,h)
  const mask=new Uint8Array(w*h)
  let n=0,x=0,y=0,xx=0,yy=0,xy=0
  for(let i=0;i<mask.length;i++){
    const j=i*4,d=pixels.data
    if(d[j+3]<110)continue
    const u=i%w,v=Math.floor(i/w)
    mask[i]=1
    n++
    x+=u;y+=v;xx+=u*u;yy+=v*v;xy+=u*v
  }
  const loops=rings(mask,w).filter(loop=>loop.length>30)
  if(!loops.length||n===w*h)throw Error('No silhouette')
  // Level the principal axis while retaining a slight diagonal for the podium.
  const angle=-.13-.5*Math.atan2(2*(xy*n-x*y),(xx-yy)*n-x*x+y*y)
  const cos=Math.cos(angle),sin=Math.sin(angle)
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity
  for(const ring of loops)for(const [u,v] of ring){
    const a=u*cos-v*sin,b=u*sin+v*cos
    left=Math.min(left,a);right=Math.max(right,a)
    top=Math.min(top,b);bottom=Math.max(bottom,b)
  }
  const width=right-left,height=bottom-top
  const curves=loops.map(simplify)
  const paths=curves.map(c=>c.full)
  return {source,curves,paths,w,h,left,top,width,height,angle,n}
}

export function silhouette(skin:Skin){
  let pending=cache.get(skin.url)
  if(!pending){
    const img=new Image()
    img.src=skin.url
    pending=img.decode().then(()=>extract(img)).catch(error=>{
      cache.delete(skin.url)
      throw error
    })
    if(cache.size>=10)cache.delete(cache.keys().next().value!)
    cache.set(skin.url,pending)
  }
  return pending
}

export function drawAward(c:CanvasRenderingContext2D,shape:Shape){
  const {source,width,height,left,top,angle}=shape
  const ratio=Math.min(970/width,670/height)
  c.save()
  c.translate(540,920)
  c.scale(ratio,ratio)
  c.translate(-left-width/2,-top-height/2)
  c.rotate(angle)
  c.drawImage(source,0,0)
  c.restore()
}
