import {useLayoutEffect,useRef,useState,type CSSProperties,type KeyboardEvent} from 'react'
import {saving,type MonthLead,type Negotiation,type Share} from './common'
import {unit} from './daily'
import {candidateSkin,illustrations,months,skins} from './fixtures'
import {number} from './model'
import {useMotion} from './motion'
import {Counter,Render,Success} from './Parts'
import type {Playback} from './Player'
import {ramp,smooth} from './sequence'
import './year.css'

const inMonth='январе феврале марте апреле мае июне июле августе сентябре октябре ноябре декабре'.split(' ')
const fromMonth='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ')
const seasons=['sale','blue','tip','buy','emerald','ribbon','gold','amber','copper','autumn','berry','snow']
const palette=(m:number)=>'color-mix(in srgb,var(--rw-'+seasons[m-1]+') '+(70+15*(m%3))+'%,var(--rw-pearl))'
const pct=(n:number)=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})+'%'


function browse(e:KeyboardEvent<HTMLButtonElement>){
  const keys=Array.from(e.currentTarget.closest('.rw-almanac')!.querySelectorAll('button'))
  const i=keys.indexOf(e.currentTarget)
  const dest=({ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:keys.length-1} as Record<string,number>)[e.key]
  if(dest===undefined)return
  e.preventDefault()
  keys[dest]?.focus()
  keys[dest]?.click()
}

function Scale({list,selected,mark,choose,chart=false}:{
  list:(MonthLead|Share)[];selected?:number;mark?:number[];choose?:(month:number)=>void;chart?:boolean
}){
  const [peek,set]=useState<number>()
  return <div className="rw-almanac" data-chart={chart} data-compact={list.length<=5} style={{'--columns':list.length} as CSSProperties} role="group" data-interactive
    aria-label={chart?'Доля покупок через Bargain по месяцам UTC':'Лидеры покупок по месяцам UTC'}
    onPointerLeave={()=>set(undefined)} onBlur={()=>set(undefined)}>
    {list.map((row,i)=>{
      const {month:m}=row
      const ratio='ratio' in row?row.ratio:undefined
      const label=months[m-1]
      const active=selected===m
      const value=ratio===undefined?'':pct(100*ratio)
      const edge=!i||i===list.length-1
      return <div key={m} data-marked={mark?.includes(m)} data-edge={edge} style={{'--season':palette(m),'--slot':m,'--short':(m-1)%6+1,'--row':m>6&&list[0].month<=6?2:1} as CSSProperties}>
        <button type="button" data-month={m} aria-pressed={chart?undefined:active}
          className={'site-control site-control--'+(active?'solid':'quiet')}
          onKeyDown={browse} aria-label={label+(chart?' · '+value:'')}
          onFocus={()=>set(m)} onPointerEnter={e=>{if(e.pointerType==='mouse')set(m)}}
          onClick={()=>{set(m);choose?.(m)}}>{label.slice(0,3)}</button>
        {ratio!==undefined&&<div className="rw-share" aria-hidden="true">
          <i style={{height:100*ratio+'%',animationDelay:i*75+320+'ms'}}/>
          {ratio>0&&<span aria-hidden="true" className="rw-strip-flight" style={{height:100*ratio+'%'}}/>}
          <b data-visible={edge||peek===m} style={{bottom:100*ratio+'%'}}>{value}</b>
        </div>}
      </div>
    })}
  </div>
}

function solo(m?:MonthLead){return m?.items.length===1?m.items[0].name:undefined}
function plot(list:MonthLead[],vote?:string){
  let run:MonthLead[]=[],best:MonthLead[]=[]
  for(const entry of list){
    if(!solo(entry)||solo(run.at(-1))!==solo(entry)||run.at(-1)!.month+1!==entry.month)run=[]
    if(solo(entry))run.push(entry)
    if(run.length>best.length)best=run
  }
  const match=vote&&[...list].reverse().find(m=>solo(m)&&m.items[0].id===vote)
  if(match)return {headline:'А в '+inMonth[match.month-1]+' вы бы угадали',key:[match]}
  if(best.length===list.length)return {headline:'Во всех этих месяцах лидер один',key:[best[0]]}
  if(best.length<2)return {headline:'А кто побеждал по месяцам?',key:[list[0]]}
  const last=best.at(-1)!
  const after=list.find(m=>m.month===last.month+1&&solo(m))
  const count=['','','Два','Три','Четыре','Пять','Шесть','Семь','Восемь','Девять','Десять','Одиннадцать','Двенадцать'][best.length]
  return {headline:count+' '+unit(best.length,'месяц','месяца','месяцев')+' подряд его никто не мог обойти',key:best,after,
    phrase:'С '+fromMonth[best[0].month-1]+' по '+months[last.month-1].toLowerCase()+' его покупали чаще всего'}
}

export function Winners({list,vote,time}:{list:MonthLead[];vote?:string;time:Playback}){
  const {headline,key,after,phrase}=plot(list,vote)
  const [picked,pick]=useState<number>()
  const dawn=time.previous==='G07'&&!time.reduced&&time.ms<2020
  const step=time.ms>=4300?key.length-1:time.ms>=3450?Math.floor(key.length/2):0
  const change=after&&!time.reduced&&time.ms>=5800
  const row=picked?list.find(m=>m.month===picked)!:dawn?list[0]:change?after:key[step]
  const streak=!picked&&!dawn&&!change&&!!phrase
  const wins=(name:string)=>list.filter(m=>m.items.some(item=>item.name===name)).map(m=>m.month)
  const previous=useRef(row)
  const current=useRef<HTMLDivElement>(null)
  const name=solo(row)
  const mark=streak?key.map(m=>m.month):name?wins(name):[row.month]
  const title=picked||dawn?'Лидеры покупок по месяцам':change?'А в '+inMonth[row.month-1]+' его обошёл':headline
  const caption=streak?phrase:row.items.length>1?'В '+inMonth[row.month-1]+' разделили первое место':months[row.month-1]
  useLayoutEffect(()=>{
    const old=previous.current
    previous.current=row
    if(time.reduced||old===row||!current.current)return
    const before=solo(old)
    const same=before&&name&&before.split('|')[0]===name.split('|')[0]
    const beam=current.current.querySelector('.rw-scan')
    const scan=same&&before!==name?beam?.animate([{left:'-3%',opacity:0},{opacity:1,offset:.35},{left:'103%',opacity:0}],{duration:760,easing:'ease-in-out'}):undefined
    if(name&&name===before)return ()=>scan?.cancel()
    const panels=current.current.querySelectorAll<HTMLElement>('[data-finish]')
    const effects=Array.from(panels).flatMap(el=>{
      const incoming=row.items.some(o=>o.name===el.dataset.finish)
      if(!incoming&&!old.items.some(o=>o.name===el.dataset.finish))return []
      const frames=same?[{opacity:1,clipPath:incoming?'inset(0 100% 0 0)':'inset(0)'},{opacity:1,clipPath:incoming?'inset(0)':'inset(0 0 0 100%)'}]:
        [{opacity:incoming?0:1,transform:incoming?'translateY(4%) scale(.87)':'none'},{opacity:incoming?1:0,transform:incoming?'none':'scale(.8)'}]
      return [el.animate(frames,{duration:same?760:620,easing:same?'ease-in-out':'cubic-bezier(.22,.76,.24,1)'})]
    })
    return ()=>{scan?.cancel();effects.forEach(e=>e.cancel())}
  },[row,name,time.reduced])
  const all=[...new Map(list.flatMap(r=>r.items.map(item=>[item.name,item] as const))).values()]
  return <section className="rw-year" style={{'--season':palette(row.month)} as CSSProperties}>
    <h2 className="rw-month-title" key={title}>{title}</h2>
    <Scale list={list} selected={row.month} mark={mark} choose={m=>{pick(m);time.extend(4200)}}/>
    <div className="rw-winners" ref={current} data-multiple={row.items.length>1}>
      <div className="rw-halo"/>
      <div className="rw-covers" style={{'--cols':Math.ceil(Math.sqrt(row.items.length))} as CSSProperties}>
        {all.map(item=>{
          const active=row.items.some(o=>o.name===item.name)
          const n=wins(item.name).length
          return <figure key={item.name} aria-hidden={!active} data-finish={item.name}>
            <Render skin={candidateSkin(item)}/>
            <figcaption data-expanded={item.skin?true:undefined}>{item.skin?item.name.split(/(\S+-\S+)/).map((word,i)=>i%2?<span key={i}>{word}</span>:word):item.name} <b>{n} {unit(n,'победа','победы','побед')}</b></figcaption>
          </figure>
        })}
        <i className="rw-scan"/>
      </div>
      <p aria-live="polite">{caption}</p>
    </div>
  </section>
}

export function BargainYear({data,time,example}:{data:Negotiation;time:Playback;example:boolean}){
  const {shares,saved,purchases,reductions}=data
  const chart=!!shares.length
  const start=chart?3150:0
  const sum=saved?saving(saved).rounded:undefined
  const stage=useRef<HTMLElement>(null)
  const counter=useRef<HTMLElement>(null)
  const count=reductions||purchases
  const ribbons=useRef<{element:HTMLElement;dx:number;dy:number}[]>([])
  useLayoutEffect(()=>{
    if(!chart||!count||time.reduced)return
    const stack=stage.current!.querySelector('.rw-tag-stack')!.getBoundingClientRect()
    const elements=Array.from(stage.current!.querySelectorAll<HTMLElement>('.rw-strip-flight'))
    ribbons.current=elements.map(element=>{
      const bar=element.parentElement!.getBoundingClientRect()
      return {element,dx:stack.left+stack.width/2-bar.left-bar.width/2,dy:stack.top+stack.height/2-bar.bottom}
    })
  },[chart,count,time.reduced])
  const [raised,raise]=useState<string>()
  const growing=chart&&shares.at(-1)!.ratio>shares[0].ratio
  const final=!!saved&&time.ms>=start+4370
  useMotion(start+6200,ms=>{
    const el=stage.current!
    const t=ms-start
    const enter=smooth(ramp(t,0,630))
    if(t<=1250)el.querySelectorAll<HTMLElement>('.rw-ticket').forEach((ticket,i)=>{
      const p=ramp(t,i*135,760)
      ticket.style.setProperty('--stack',String(smooth(p)+Math.sin(Math.PI*ramp(p,.58,.42))*.12))
      ticket.style.opacity=String(Math.min(1,p*5))
    })
    const reveal=saved?smooth(ramp(t,2040,490)):0
    el.style.setProperty('--stack',String(enter))
    el.style.setProperty('--reveal',String(reveal))
    if(t>=-670&&t<=890)ribbons.current.forEach(({element,dx,dy},i)=>{
      const p=smooth(ramp(t,-660+i*46,940))
      element.style.transform='translate('+p*dx+'px,'+p*dy+'px) rotate('+p*(i-4)*3+'deg) scale('+(1+.8*p)+',1)'
      element.style.opacity=String(p===1?0:Math.sin(Math.PI*p))
    })
    if(t>890&&ribbons.current.length){
      ribbons.current.forEach(({element})=>{element.style.opacity='0'})
      ribbons.current=[]
    }
    if(!saved||sum===undefined||t<2000)return
    const phase=ramp(t,2380,1990)
    el.style.setProperty('--colour',String(smooth(phase)))
    const progress=phase<.32?phase*phase*(.456/.32**2):1-.544*((1-phase)/.68)**3
    const pulse=Math.sin(Math.PI*ramp(t,4350,740))
    el.style.setProperty('--pulse',String(pulse))
    if(counter.current)counter.current.textContent='$'+number(Math.round(sum*progress))
    const lights=el.closest('.rw-stage')?.querySelectorAll<HTMLElement>('.rw-lights i')
    lights?.forEach((bulb,i)=>{
      const wave=Math.sin(Math.PI*ramp(t,4320+Math.abs(i-5)*83,580))
      bulb.style.filter=wave>.01?'brightness('+(1+wave*3)+')':''
    })
  })
  useLayoutEffect(()=>{
    const bulbs=stage.current?.closest('.rw-stage')?.querySelectorAll<HTMLElement>('.rw-lights i')
    return ()=>bulbs?.forEach(bulb=>{bulb.style.filter=''})
  },[])
  return <section ref={stage} className="rw-year rw-negotiated" data-chart={chart} data-only={!count} style={{'--strike':start+820+'ms'} as CSSProperties}>
    <h2 className="rw-month-title">{growing?'В этом году мы стали чаще торговаться':'Покупки с торгом'}</h2>
    {chart&&<><Scale list={shares} chart/><p>Доля покупок через Bargain</p></>}
    {count&&<div className="rw-tags">
      <div className="rw-tag-stack" data-interactive onPointerLeave={()=>raise(undefined)}>{example?illustrations.map((id,i)=>
        <button key={id} type="button" className="rw-ticket site-control site-control--glyph" disabled={time.ms<start+2450}
          aria-label={'Иллюстрация торга · '+skins[id].name} aria-pressed={raised===id}
          onBlur={()=>raise(undefined)} onClick={()=>raise(raised===id?undefined:id)} data-ticket={id} style={{'--index':i-1} as CSSProperties}>
          <Render skin={skins[id]}/>
          {example&&i===2?<span><del>$125</del> <b>$100</b></span>:<span>Y.CS <b>Bargain</b></span>}
        </button>):['Предложение','Торг','Покупка'].map((label,i)=>
          <div className="rw-ticket rw-receipt" aria-hidden="true" key={label} style={{'--index':i-1} as CSSProperties}>
            <svg viewBox="0 0 80 60" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
              <path d="M16 22V8H65V52H16V22ZM25 18H45M25 26H54M25 34H38M25 42H33"/>
              <path d="M45 40L51 46L64 31"/>
            </svg>
            <span>Y.CS <b>{label}</b></span>
          </div>)}</div>
      <div className="rw-discount" data-final={final} data-length={sum&&String(sum).length>7?'long':'short'}>
        <div aria-hidden={!!saved&&time.ms>=start+2450}>{reductions?<><p>{chart?'И продавцы':'Продавцы'} уступили нам</p><strong><Counter items value={count} start={start} duration={1450}/> {unit(count,'раз','раза','раз')}</strong></>:
          <><strong><Counter items value={count} start={start} duration={1450}/> {unit(count,'скин','скина','скинов')}</strong><p>купили с торгом</p></>}</div>
        {saved&&<div aria-hidden={time.ms<start+2450}><p>Вот сколько удалось сторговать</p><strong ref={counter}/>
          {data.comparable!==purchases&&<small>По {number(data.comparable!)} {unit(data.comparable!,'сделке','сделкам','сделкам')}</small>}
          {final&&!time.reduced&&time.ms<start+6000&&<Success/>}</div>}
      </div>
    </div>}
  </section>
}
