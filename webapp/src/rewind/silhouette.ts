import {type Place,size} from './packing.ts'

// Occupied rows only. Left/top padding, item order and rotations are immaterial.
export const shapes:Record<string,string>={
  '01111/01111/01111/111111':'bell',
  '011/011/1111/1111/1111/011':'bell',
  '011/1111/1111/1111/011/011':'+',
  '11011/11011/11011/0111/0111':'Y',
  '111111/111111/0011/0011/0011':'T',
  '11111/00011/11111/111/0111':'2',
  '0111/11011/11011/11011/0111':'0',
  '11111/11111/00011/0111/0111':'7',
  // Two long, two medium and one square portrait.
  '0111/0111/11111/11111/0111/0111':'+',
  '0111/0111/11111/11111/11111/001':'bell',
  '11011/11011/11111/0111/0111/0111':'Y',
  '11111/11111/0111/0111/0111/0111':'T',
  '11111/00011/11111/11/1111/1111':'2',
  '11111/11011/11011/11011/11111':'0',
  '11111/11111/00111/00111/0111/0111':'7',
}

export function silhouette(items:Place[]){
  const left=Math.min(...items.map(p=>p.x))
  const top=Math.min(...items.map(p=>p.y))
  const cells=Array.from({length:size},()=>Array(size).fill('0'))
  for(const p of items){
    for(let y=0;y<p.h;y++)for(let x=0;x<p.w;x++)cells[p.y+y-top][p.x+x-left]='1'
  }
  return shapes[cells.map(line=>line.join('').replace(/0+$/,'')).join('/').replace(/\/+$/,'')]
}

export type Pattern={last?:string;prefix?:string;effect?:string}
export function sequence(previous:Pattern,items:Place[]):Pattern{
  const last=silhouette(items)
  if(!last||last===previous.last)return previous
  const path=(previous.prefix??'')+last
  const effect=last==='bell'||last==='+'?last:path==='2027'||path==='YT'?path:undefined
  const prefix=['202','20','2','Y'].find(p=>path.endsWith(p))
  return {last,prefix,effect}
}
