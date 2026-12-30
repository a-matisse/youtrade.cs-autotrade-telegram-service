import {useLayoutEffect,useRef,useState} from 'react'
import type {Playback} from './Player'
import {Button,Render} from './Parts'
import {Message,type Memory} from './Purchases'
import {skins} from './fixtures'
import {timing} from './storyValues'
import {displayName} from './catalog'
import {money} from './model'
import {dayWord} from './daily'
import {ramp,smooth} from './sequence'
import {useMotion} from './motion'
import type {JourneyData} from './projection'
import './journey.css'

const usd=(v:number)=>money(v/100)
const date=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'})
export function Journey({time,path,memory}:{time:Playback;path:JourneyData;memory:Memory}){
  const {days,name,key,from,until,buy,sell,purchase,sold}=path
  const {step,end}=timing(path)
  const last=memory.last
  const familiar=path.linked&&last?.key===key&&displayName(last.name)===displayName(name)&&last.paid===purchase?last:undefined
  const finishName=name.split(/ [∣|] /)[1]??''
  const short=/^[A-Za-z0-9 -]{2,16}$/.test(finishName)?finishName:''
  const points=[
    [from,'Купили на '+buy,usd(purchase)],
    ...path.events.map(e=>[e.date,e.listed?
      (e.service?'Y.CS выставил '+(short||'предмет'):'Выставили')+' на '+e.market:
      e.service?'Y.CS изменил цену по вашим настройкам':'Цена изменилась на '+e.market,usd(e.price)]),
    [until,(short||'Предмет')+' продан на '+sell,'После комиссии площадки — '+usd(sold)],
  ]
  const [manual,select]=useState<number>()
  const active=manual??Math.min(points.length,Math.floor(time.ms/step))
  const total=active===points.length
  useLayoutEffect(()=>{if(total)memory.path=path},[total,memory,path])
  const point=points[Math.min(active,points.length-1)]
  const track=useRef<HTMLDivElement>(null)
  const title=familiar?'Помните этот '+(short||'скин')+'?':points.length===2?'От покупки до продажи':'Сколько принёс этот скин?'
  const recall=familiar&&active===0&&!time.reduced&&manual===undefined
  useMotion(end,ms=>{
    const position=manual??ms/step
    const t=Math.min(points.length-1,Math.floor(position)+smooth(ramp(position%1,.66,.34)))/(points.length-1)
    track.current!.style.setProperty('--progress',String(t))
    track.current!.style.setProperty('--tone',t*100+'%')
  })
  return <section className="rw-journey" ref={track} data-result={total} data-same={path.sameAsL17}>
    <div className="rw-copy">
      <small>После покупки</small>
      <h2>{title}</h2>
      <p>{familiar?buy+' · '+usd(purchase)+' вместо '+usd(familiar.ask):buy+' → '+sell}</p>
    </div>
    <figure><Render skin={path.skin??{...skins[key],name}}/><figcaption data-long={name.length>55}>{name}</figcaption></figure>
    <div className="rw-event" aria-live="polite">
      {recall?<div className="rw-talk rw-return"><ol><Message line={familiar.line} paid/></ol></div>:
        <div key={active}>
          <p>{total?(days?days+' '+dayWord(days)+' в пути':'Меньше суток в пути'):point[1]}</p>
          <strong>{total?'+'+money(path.profit/100,true):point[2]}</strong>
        </div>}
    </div>
    <div className="rw-path" data-interactive>
      <div>{points.map(([label],i)=><button key={i} className="site-control site-control--quiet site-control--large"
        aria-pressed={!total&&active===i} data-lit={active>=i} onClick={()=>select(i)}>{date.format(Date.parse(label))}</button>)}</div>
      <div>{manual!==undefined&&<Button onClick={()=>select(points.length)}>Итог</Button>}</div>
    </div>
  </section>
}
