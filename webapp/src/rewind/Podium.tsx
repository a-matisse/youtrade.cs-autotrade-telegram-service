import {useRef} from 'react'
import icons from '../../../shared/site/icons.svg?no-inline'
import {skins} from './fixtures'
import {Button,Render,ItemDetail} from './Parts'
import {useMotion} from './motion'
import type {Memory} from './Purchases'
import type {Playback} from './Player'
import {smooth,ramp,soften} from './sequence'
import {amount,type PodiumData} from './outcomes'
import './podium.css'

type Trade=PodiumData['rows'][number]
const formatter=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})
function details(row:Trade){
  return <ItemDetail skin={row.skin??{...skins[row.key],name:row.name}} value={amount(row.profit)}>
    {[[row.acquired,row.buy,row.purchase],[row.sold,row.sell,row.sale]].map(([date,market,price],i)=>
      (date||market||price)?<p key={i}>{[i?'Продажа':'Покупка',date&&formatter.format(Date.parse(String(date))),market,
        typeof price==='bigint'&&amount(price,false)].filter(Boolean).join(' · ')}</p>:null)}
    {row.days!==undefined&&<p>Полных суток в инвентаре — {row.days}</p>}
    <p>Из суммы продажи вычли стоимость покупки и учли комиссии по методике кабинета.</p>
  </ItemDetail>
}

export function Podium({data,memory,time,preview}:{preview?:()=>void;data:PodiumData;memory:Memory;time:Playback}){
  const {rows,total}=data
  const root=useRef<HTMLElement>(null)
  const sum=useRef<HTMLElement>(null)
  const family=memory.family
  const matches=rows.filter(r=>r.fromFamily&&r.key===family?.key)
  const linked=matches.find(r=>r.profit===matches[0].profit&&r.best)??matches[0]
  const count=family?.units
  const tied=linked&&matches[1]?.profit===linked.profit
  const note=linked?.best&&count&&count>1?(tied?'Одна из лучших':'Лучшая')+
    (count===8?' из тех восьми':' из '+count+' продаж этого скина'):undefined
  const n=rows.length
  const reveal=rows.map(r=>220+(n-r.rank)*235)
  useMotion(3060,ms=>{
    const node=root.current!
    node.querySelectorAll<HTMLElement>('li').forEach((el,i)=>{
      const t=soften(ramp(ms,reveal[i],430))
      el.style.setProperty('--open',String(t))
      el.style.setProperty('--blink',String(Math.sin(Math.PI*ramp(ms,1480+(n-i)*88,410))))
      el.style.setProperty('--spark',String(Math.sin(Math.PI*ramp(ms,reveal[i]+230,760))))
      el.inert=t<.15
    })
    if(sum.current){
      const v=BigInt(Math.round(smooth(ramp(ms,1960,900))*10000))
      sum.current.style.opacity=String(smooth(ramp(ms,1790,360)))
      sum.current.textContent=amount(total*v/10000n)
    }
  })
  return <section className="rw-podium" ref={root}>
    <div className="rw-copy">
      <small>{data.observedOnly?'Среди сделок с известной прибылью':'По прибыли · USD'}</small>
      <h2>{n===5?'Вот это пятёрка!':'Ваши лучшие сделки'}</h2>
      <p>Нажмите на предмет, чтобы увидеть сделку</p>
      {preview&&<Button onClick={preview}>Открытка</Button>}
      {n>1&&<div className="rw-together">Вместе они принесли вам<strong ref={sum}>{amount(total)}</strong></div>}
    </div>
    <ol>{rows.map(row=><li key={row.slot} data-rank={row.rank} data-transfer={linked===row&&time.previous==='L06'} style={{'--size':[0,1.65,1.16,1.06,.86,.86][row.rank]} as React.CSSProperties}>
      <button type="button" className="site-control site-control--quiet site-control--row site-control--large" onClick={()=>time.show({title:'Сделка · '+row.rank+' место',body:details(row)})}>
        <b>{row.rank}</b><Render skin={row.skin??{...skins[row.key],name:row.name}}/>
        <span>{row.name}{linked===row&&note?<small>{note}</small>:row.sold&&<small>{formatter.format(Date.parse(row.sold))}</small>}</span>
        <strong>{amount(row.profit)}</strong>
        <svg aria-hidden="true"><use href={icons+'#chevron-down'}/></svg>
      </button>
    </li>)}</ol>
  </section>
}
