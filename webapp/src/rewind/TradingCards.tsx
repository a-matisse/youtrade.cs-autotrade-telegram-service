import {useMotion,useTimeline} from './motion'
import {useRef,useState} from 'react'
import type {Edition} from './access'
import {date,dayWord,unit} from './daily'
import {candidateSkin,skins} from './fixtures'
import {share} from './highlights'
import {money,number,type Side} from './model'
import {Counter,Render,SideSwitch} from './Parts'
import type {Playback} from './Player'

const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const purchaseWord=(n:number)=>unit(n,'покупка','покупки','покупок')
const periods=['январе','феврале','марте','апреле','мае','июне','июле','августе','сентябре','октябре','ноябре','декабре']
const short=['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек']
const names=['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь']
type Props<T>={data:T;time:Playback;initial:Side}
type Illustration=string|import('./catalog').PortraitRef
const illustration=(item:Illustration)=>typeof item==='string'?skins[item]:candidateSkin(item)
export type PeakData=Pick<Edition,'peakSides'|'peaks'>&{peakItems:Record<Side,Illustration[]>;labels?:Partial<Record<Side,string>>}
export type MonthData=Pick<Edition,'months'|'money'>

export function Totals({data}:{data:Edition}){
  return <TradeTotals days={data.calendar?data.trading.all.count:undefined} continuation={data.routes.personal.includes('L02')}
    rows={data.sides.map(side=>({side,units:data.trading[side].total,price:data.prices[side]?data.money[side].total:undefined,items:data.examples[side]}))}/>
}

export type TradeRow={side:Side;units:number;price?:number;subtotal?:{units:number;usd:number};items?:Illustration[]}
export function TradeTotals({rows,days,continuation}:{rows:TradeRow[];days?:number;continuation:boolean}){
  const sides=rows.map(r=>r.side)
  const root=useRef<HTMLDivElement>(null)
  useMotion(1800*(sides.length-1)+1300,ms=>{
    root.current!.querySelectorAll<HTMLElement>('.rw-trade').forEach((row,index)=>{
      const elapsed=ms-index*1800
      if(elapsed<0&&row.style.opacity==='0')return
      if(elapsed>1350&&row.style.opacity==='1')return
      row.style.opacity=String(clamp(elapsed/220))
      const price=row.querySelector<HTMLElement>('.rw-price')
      if(price)price.style.opacity=String(clamp((elapsed-820)/340))
      row.querySelectorAll<HTMLElement>('.rw-flight>span').forEach((el,i)=>{
        const t=1-clamp((elapsed-i*170)/920)
        el.style.opacity=String(1-t*t)
        el.style.transform='translateX('+(sides[index]==='buy'?1:-1)*t*t*250+'%) rotate('+((i-1)*13-9+t*32)+'deg)'
      })
    })
  })
  return <div ref={root} className="rw-totals">
    <div className="rw-copy">
      <small>{days?<>{days} {dayWord(days)} торгов</>:'Итоги торговли'}</small>
      <h2>{!continuation?'Ваши сделки за год':sides.length>1?'И за это время вы успели…':'За это время вы успели…'}</h2>
    </div>
    {sides.map((s,index)=>{
      const {price,units,subtotal,items=[]}=rows[index],buy=s==='buy'
      const start=index*1800
      const amount=price??subtotal?.usd
      const noun=unit(units,'предмет','предмета','предметов')
      return <div key={s} className="rw-trade" data-side={s}>
        <div>
          <p data-quantity={amount===undefined}>{buy?'Купить':index?'И продать':'Продать'} <b><Counter items value={units} start={start} duration={1150}/> {noun}</b>{price!==undefined&&' на'}</p>
          {amount!==undefined&&<div className="rw-price">
            {subtotal&&<small>Сумма за {number(subtotal.units)} из {number(units)}<br/></small>}
            <Counter value={amount} fixed start={start+820} duration={720}/>
          </div>}
        </div>
        {items.length>0&&<div className="rw-flight" aria-hidden="true">
          {items.slice(0,3).map((key,i)=>{
            return <span key={i} style={{left:(buy?5+i*25:55-i*25)+'%',top:[10,28,3][i]+'%'}}>
              <Render skin={illustration(key)}/>
            </span>
          })}
        </div>}
      </div>
    })}
  </div>
}

function Pile({items,offset}:{items:Illustration[];offset:number}){
  const root=useRef<HTMLDivElement>(null)
  useMotion(offset+1900,time=>{
    const ms=time-offset
    Array.from(root.current!.children).forEach((el,i)=>{
      const start=1250*Math.sqrt(i/items.length)
      const t=clamp((ms-start)/570)
      const bounce=Math.sin(Math.PI*clamp((t-.72)/.28))
      const drop=1-Math.min(1,t/.72)**2+.056*bounce
      const next=i+1<items.length?1250*Math.sqrt((i+1)/items.length):Infinity
      const impact=Math.sin(Math.PI*clamp((ms-next-400)/240))
      const spin=(i%2?1:-1)*(5+i*2+impact*8+52*drop)
      const item=el as HTMLElement
      item.style.transform='translateY('+(-drop*110/.32)+'%) rotate('+spin+'deg)'
    })
  })
  return <div ref={root} className="rw-pile" aria-hidden="true">
    {items.map((key,i)=>{
      const x=[7,44,24,49,1,29,12,42][i]
      const y=[0,0,5,9,11,16,21,26][i]
      return <span key={i} style={{left:x+'%',bottom:y+'%'}}>
        <Render skin={illustration(key)}/>
      </span>
    })}
  </div>
}

export function Peak({data,time,initial}:Props<PeakData>){
  const [selection,pick]=useState({side:data.peakSides.includes(initial)?initial:data.peakSides[0],start:0})
  const {side,start}=selection
  const peak=data.peaks[side]!
  const {day,count,tied,comparison}=peak
  const buy=side==='buy'
  const clock=useTimeline()
  const heading=useRef<HTMLElement>(null)
  useMotion(start+2040,ms=>{
    heading.current!.dataset.glint=String(!time.reduced&&ms-start>=1780&&ms-start<2040)
  })
  const items=data.peakItems[side]
  return <>
    <div className="rw-copy rw-peak">
      <SideSwitch sides={data.peakSides} value={side} choose={s=>{
        if(side!==s){
            time.extend(4700)
            pick({side:s,start:time.paused||time.reduced?-2100:clock.ms})
          }
      }}/>
      <h2>{data.labels?.[side]??date(day)}</h2>
      <p>Кажется, в этот день мы немного увлеклись.</p>
      <strong data-side={side} ref={heading}>
        <Counter items value={count} start={start} duration={1780}/> <span>{buy?purchaseWord(count):unit(count,'продажа','продажи','продаж')}</span>
      </strong>
      <p>{tied?'Один из ваших самых активных дней':'Больше всего за день по данным Y.CS'}</p>
      {comparison&&<small>В {comparison} {unit(comparison,'раз','раза','раз')} больше, чем в среднем за день с {buy?'покупками':'продажами'}</small>}
    </div>
    {items.length>0&&<Pile items={items} offset={start}/>}
  </>
}

export function Months({data,initial,time}:Props<MonthData>){
  const {money:series,months}=data
  const [side,pick]=useState(months.includes(initial)?initial:months[0])
  const [focus,set]=useState<number>()
  const [switched,finish]=useState(false)
  const chart=series[side].chart!
  const {rows,records,values,max}=chart
  const edges=rows.flatMap(m=>m.range?[m.range]:[])
  const largest=Math.max(...months.flatMap(s=>series[s].chart!.values.map(v=>v??0)))
  const scale=largest>=1000?1000*Math.ceil(largest/1000):largest
  function inspectMonth(i:number){set(i)}
  const bars=useRef<HTMLDivElement>(null)
  const [visible,reveal]=useState(false)
  const ready=switched||visible
  useMotion(1600,ms=>{
    bars.current!.querySelectorAll<HTMLElement>('button>i').forEach((bar,i)=>{
      const t=switched?1:clamp((ms-i*95)/540)
      bar.style.transform='scaleY('+(1-(1-t)**3)+')'
    })
    if(!ready&&ms>=records[0]*95+540)reveal(true)
  })
  const label=(i:number)=>names[i]+(values[i]===null?'':' · '+money(values[i]!))
  return <>
    <div className="rw-copy rw-season" data-season={chart.season}>
      <SideSwitch sides={months} value={side} choose={s=>{time.extend(3300);pick(s);set(undefined);finish(true)}}/>
      <div className="rw-season-copy">{months.map(s=>{
        const c=series[s].chart!
        return <div key={s} aria-hidden={s!==side}>
          <h2>{c.title}</h2>
          <p>В {c.records.map(i=>periods[i]).join(' и ')} вы {s==='buy'?'купили':'продали'} скинов {c.records.length>1?'на одну и ту же сумму':'на'}</p>
        </div>
      })}</div>
      <strong data-side={side} className="rw-amount" style={{opacity:ready?1:0}}>{money(max)}</strong>
    </div>
    <div className="rw-months" data-interactive data-side={side}>
      <strong aria-live="polite">{focus===undefined?'До '+money(scale)+' · USD':label(focus)}</strong>
      <div ref={bars} className="rw-bars">
        {values.map((value,i)=>{
          const record=records.includes(i)&&ready
          return <button key={i} aria-label={label(i)+(record?' · Рекорд':'')} data-record={record} disabled={value===null}
            aria-pressed={i===focus} onClick={()=>inspectMonth(i)} onFocus={()=>inspectMonth(i)} onPointerEnter={()=>inspectMonth(i)}>
            <i style={{height:(value??0)/scale*100+'%'}}>
              {record&&<svg viewBox="0 0 32 24" aria-hidden="true"><path d="M2 5 10 11 16 1 22 11 30 5 27 19H5ZM5 21H27V24H5Z"/></svg>}
            </i>
            <span>{short[i]}</span>
          </button>
        })}
      </div>
      {edges.length>0&&<small>{edges.join(', ')} · UTC</small>}
    </div>
  </>
}

export function Favourites({data,answered,items=[]}:{items?:Illustration[];data:Pick<Edition,'collection'|'champion'>;answered:boolean}){
  const art=useRef<HTMLDivElement>(null)
  useMotion(2680,ms=>{
    if(!art.current)return
    const t=1-(1-clamp((ms-650)/780))**3
    art.current.style.opacity=String(t)
    art.current.style.transform='translateY('+(1-t)*5+'cqh)'
    const pair=art.current.querySelectorAll<HTMLElement>('.rw-finishes[data-fade=true] .rw-render')
    if(pair.length===2){
      const phase=clamp((ms-1860)/820)
        const fade=phase*phase*(3-2*phase)
      pair[0].style.opacity=String(1-fade)
      pair[1].style.opacity=String(fade)
    }
  })
  const {families,leaders,weapons}=data.collection
  const single=leaders?.length===1?leaders[0]:undefined
  const percent=single&&weapons&&single.count<weapons?share(single.count,weapons):undefined
  const together=answered&&data.champion&&families&&families>1
  return <>
    <div className="rw-copy rw-diversity">
      <small>Ваши покупки</small>
      {families&&families>1?<><h2>{together?'Одним любимчиком дело не ограничилось':'За это время вы купили…'}</h2>
        {together&&<p>За год вы купили</p>}
        <strong><Counter items value={families} start={0} duration={620}/> <span>{unit(families,'разный предмет','разных предмета','разных предметов')}</span></strong>
      </>:<h2>{families===1?'Одно семейство в коллекции':'Ваш выбор оружия'}</h2>}
    </div>
    {(leaders||items.length>0)&&<div ref={art} className="rw-model">
      {items.length>0&&<Pile items={items} offset={0}/>}
      {leaders&&<>
      {single&&single.finishes.length>0&&<div className="rw-finishes" data-fade={single.finishes.length>1}>
        {single.finishes.map(k=><Render key={k} skin={skins[k]}/>)}
      </div>}
      <p>{!single?'Первое место разделили две модели':single.count===weapons?'Вы выбирали одну модель':families?'Но среди оружия был явный фаворит.':'Чаще всего вы покупали'}</p>
      {leaders.map(m=><strong key={m.name}>{m.name} <span>· {number(m.count)} {purchaseWord(m.count)}</span></strong>)}
      {percent&&<p><b>{percent}</b> всех покупок оружия</p>}
      </>}
    </div>}
  </>
}
