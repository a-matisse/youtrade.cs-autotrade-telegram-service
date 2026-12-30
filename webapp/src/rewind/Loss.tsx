import {useRef} from 'react'
import {useMotion} from './motion'
import {ramp,smooth,soften} from './sequence'
import {Render} from './Parts'
import {skins} from './fixtures'
import {unit} from './daily'
import {amount,cent,type FamilyData} from './outcomes'
import type {Memory} from './Purchases'
import './loss.css'

const segments=[{key:'negative',label:'в минус',sign:-1},{key:'flat',label:'без изменения',sign:0},{key:'positive',label:'в плюс',sign:1}] as const
function Results({data}:{data:FamilyData}){
  const groups=segments.filter(g=>data[g.key])
  const marks=data.results?.map(n=>({sign:n>0n?1:n<0n?-1:0,label:amount(n)}))??
    (data.units<=12?groups.flatMap(g=>Array.from({length:data[g.key]},()=>g)):undefined)
  return <>
    {marks?<ol className="rw-outcomes" aria-label={data.results?'Продажи по порядку':'Продажи по группам исходов'}>
      {marks.map(({sign,label},i)=><li key={i} data-outcome={sign} title={label}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          {sign?<path d={sign>0?'M6 12H18M12 6V18':'M6 12H18'}/>:<ellipse cx="12" cy="12" rx="4.5" ry="6"/>}
        </svg>
        <span className="rw-trade-day">{label}</span>
      </li>)}
    </ol>:<div className="rw-proportions" aria-hidden="true">
      {groups.map(g=><i key={g.key} data-outcome={g.sign} style={{flex:data[g.key]}}/>)}
    </div>}
    <p>{groups.map(g=>data[g.key]+' '+g.label).join(' · ')}</p>
  </>
}

export function FamilyResult({data,memory,leader,award}:{data:FamilyData;memory:Memory;leader:boolean;award?:string}){
  const root=useRef<HTMLElement>(null)
  const art=useRef<HTMLDivElement>(null)
  const value=useRef<HTMLElement>(null)
  const {key,name,units,total}=data
  const gain=total>0n
  const known=gain&&units>1&&data.journey&&memory.path?.key===key?BigInt(memory.path.profit)*cent:undefined
  const [width,height]=(data.skin??skins[key]).box??[1,1]
  const [weapon,...tail]=name.split(/ [|∣] /)
  const finish=tail.join(' | ')
  const message=data.observedOnly?'Учтены только продажи с известным результатом':!gain&&data.journey&&memory.path?.key===key?'А это итог всех продаж этого скина':known?'Одну сделку вы уже видели. А вот результат всех '+units:
    leader?(gain?'Похоже, вы не зря к нему возвращались':'А ведь он вам так нравился…'):
    award??(units===1?(gain?'Иногда достаточно одной встречи':'Вы продали его один раз'):
      data.positive===units?'Ни одной продажи в минус':units+' '+unit(units,'продажа','продажи','продаж')+' за этот период')
  useMotion(3890,ms=>{
    const node=root.current!,style=node.style
    if(gain){
      // Start beyond the left edge of the scene even when the image occupies only the right column.
      const travel=(1-ramp(ms,0,1020))**2
      const settle=smooth(ramp(ms,1020,620))
      const tilt=2*(1-settle)-14*travel
      const x=8*(1-settle)-112*travel
      art.current!.style.transform='translateX('+x+'cqw) rotate('+tilt+'deg)'
      if(ms>=1640)memory.family=data
    }else{
      const peek=soften(ramp(ms,170,565))-smooth(ramp(ms,990,290))
      const shift=1-soften(ramp(ms,1370,835))
      const tilt=peek*shift*Math.min(5,5*width/height)
      const f=(.58-.46*peek)*shift*.92
      const offset='min('+f*100+'%,'+f*width/height+' * var(--loss-height))'
      art.current!.style.transform='translateX(calc('+shift*50+'% + '+shift*4.4+'cqw + '+offset+')) rotate('+(-tilt)+'deg)'
    }
    for(const [prop,at] of [['headline',gain?1060:1320],['label',1710],['copy-reveal',1900],['marks',2290],['sum',known?2200:2840]] as const)
      style.setProperty('--'+prop,String(smooth(ramp(ms,at,380))))
    style.setProperty('--shine',String(Math.sin(Math.PI*ramp(ms,1640,670))))
    style.setProperty('--flash',String(data.positive===units?Math.sin(Math.PI*ramp(ms,2700,580)):0))
    if(known&&amount(known)!==amount(total)){
      const progress=BigInt(Math.round(soften(ramp(ms,2770,955))*10000))
      value.current!.textContent=amount(known+(total-known)*progress/10000n)
    }
  })
  return <section ref={root} className="rw-loss" data-gain={gain}>
    <div className="rw-copy">
      <small>{gain?'Лучший':'Худший'} результат по семейству</small>
      <h2>{gain?<span>А этот можно ещё раз</span>:<>О нет… <span>снова он</span></>}</h2>
      <p>{message}</p>
    </div>
    <figure>
      <div ref={art}><Render skin={data.skin??{...skins[key],name}}/></div>
      <figcaption data-long={name.length>55} aria-label={name}>
        {finish?<><small>{weapon}</small><strong>{finish}</strong></>:<strong>{name}</strong>}
      </figcaption>
    </figure>
    <div className="rw-balance">
      <div>{units>1&&<Results data={data}/>}</div>
      <strong ref={value} data-long={amount(total).length>12}>{amount(total)}</strong>
    </div>
  </section>
}
