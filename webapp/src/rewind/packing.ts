export type Place={id:string;x:number;y:number;w:number;h:number;angle:number}
export const size=6

export function footprint(box?:[number,number]){
  const [a,b]=box??[]
  if(!a || !b || a<=0 || b<=0)return [3,2]
  const ratio=Math.max(a/b,b/a)
  const cells=ratio>=2.45?[3,1]:ratio>=1.36?[3,2]:[2,2]
  return b>a?cells.reverse():cells
}

// Each pair fits in a two-row strip regardless of the other items.
export function pack(items:{id:string;box?:[number,number]}[]):Place[]{
  return items.map(({id,box},i)=>{
    const [a,b]=footprint(box)
    return {id,x:i%2*3,y:Math.floor(i/2)*2,w:Math.max(a,b),h:Math.min(a,b),angle:b>a?90:0}
  })
}

// Pair equally tall items to leave contiguous room for rotation.
export function arrange(items:Parameters<typeof pack>[0]){
  const ordered=pack(items).sort((a,b)=>b.h-a.h)
  const packed=pack(ordered.map(p=>items.find(s=>s.id===p.id)!))
  return items.map(s=>packed.find(p=>p.id===s.id)!)
}

export function fits(list:Place[],p:Place){
  return p.x>=0 && p.y>=0 && p.x+p.w<=size && p.y+p.h<=size &&
    list.every(q=>p.id===q.id || p.x>=q.x+q.w || p.y>=q.y+q.h || p.x+p.w<=q.x || p.y+p.h<=q.y)
}
export function accept(list:Place[],p:Place){
  return fits(list,p)?list.map(q=>p.id===q.id?p:q):list
}
export function turn(p:Place,direction:number):Place{
  return {...p,w:p.h,h:p.w,angle:(p.angle+direction*90+360)%360}
}
export function nearest(list:Place[],p:Place){
  const candidates=Array.from({length:size*size},(_,i)=>({...p,x:i%size,y:Math.floor(i/size)}))
  const distance=(q:Place)=>Math.abs(q.x-p.x)+Math.abs(q.y-p.y)
  return candidates.sort((a,b)=>distance(a)-distance(b)).find(q=>fits(list,q))
}
