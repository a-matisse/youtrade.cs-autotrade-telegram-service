import {useRef,useState} from 'react'
import {date,dayWord,unit} from './daily'
import {number} from './model'
import {useMotion} from './motion'
import {calendarProgress} from './useCalendarFill'
import {ramp,smooth} from './sequence'
import type {MapFacts} from './common'
import {type DayValue,type Range} from './daily'
const ticks=['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек']


type GridProps={
  presence?:boolean;publicMap?:boolean;locked?:boolean;first?:number;values:DayValue[]; day:number; setDay:(i:number)=>void; label:(i:number)=>string
  peaks:number[];runs:Range[];thresholds:number[];end:number;seed?:number
}
export function DayGrid({presence,publicMap,locked,first=0,values,day,setDay,label,peaks,runs,thresholds,end,seed}:GridProps){
  return <>{[0,27].map((start,j)=><div key={start}>
    <div className="rw-ticks">{ticks.slice(j*6,j*6+6).map(m=><span key={m}>{m}</span>)}</div>
    <div className="rw-days">{Array.from({length:(j?26:27)*7},(_,k)=>{
      const i=start*7+k-3
      const v=values[i]
      if(v===undefined)return <i key={i} data-level="out"/>
      if(presence&&v===null)return <i key={i} data-day={i} data-tone="out" data-level="out"/>
      if(publicMap&&v===null)return <i key={i} data-level={i<first?'out':'unknown'}/>
      const level=!v?0:1+thresholds.findIndex(t=>v<=t)
      const streak=runs.some(r=>i>=r.from&&i<=r.to)
      const description=label(i)+(streak?' · Серия':'')
      return <button key={i} type="button" aria-label={description} title={publicMap?undefined:description} disabled={!!locked}
        data-tone={level} data-level={i<end||seed===i?level:0} data-streak={!publicMap&&end===values.length&&streak} data-series={publicMap&&streak||undefined}
        data-seed={seed===i} data-peak={end===values.length&&peaks.includes(i)}
        tabIndex={i===day?0:-1} aria-pressed={i===day} data-day={i}
        onFocus={()=>setDay(i)} onClick={()=>setDay(i)} onPointerEnter={e=>{if(e.pointerType==='mouse')setDay(i)}}
        onKeyDown={e=>{
          const move:Record<string,number>={ArrowLeft:-7,ArrowRight:7,ArrowDown:1,ArrowUp:-1,Home:-i,End:values.length-1-i}
          if(e.key in move){
            e.preventDefault();e.stopPropagation()
            const map=e.currentTarget.closest('.rw-calendar')
          let index=i+move[e.key]
          if(publicMap||presence){
            const dir=e.key==='Home'?1:e.key==='End'?-1:Math.sign(move[e.key])
            while(index>=first&&index<values.length&&values[index]===null)index+=dir
            if(e.key==='Home')index=values.findIndex(v=>v!==null)
          }
          map?.querySelector<HTMLButtonElement>('[data-day="'+index+'"]')?.focus()
          }
        }}/>
    })}</div>
  </div>)}</>
}


const purchases=(n:number)=>number(n)+' '+unit(n,'покупка','покупки','покупок')
export function Calendar({data,ready,length}:{data:MapFacts;ready:boolean;length:number}){
  const {first,values,runs,streak,peaks,units,complete}=data
  const peak=peaks[0]
  const series=runs[0]
  const [day,select]=useState<number>()
  const grid=useRef<HTMLDivElement>(null)
  const copy=useRef<HTMLDivElement>(null)
  const digits=useRef<HTMLElement>(null)
  const path=useRef<HTMLElement[]>([])
  const progress=useRef(0)
  const hasPeak=peaks.length>0
  const weeks=data.weeks&&streak>=28&&streak%7===0
  const count=weeks?streak/7:streak
  const duration=(n:number)=>number(n)+' '+(weeks?unit(n,'неделя','недели','недель'):dayWord(n))+' подряд'
  const label=(i:number)=>date(i)+' · '+purchases(values[i]!)
  useMotion(length+1940,ms=>{
    if(!copy.current||!grid.current)return
    const part=length?calendarProgress(ms,310,length):1
    const shrink=hasPeak?smooth(ramp(ms,length+600,570)):0
    const flash=Math.sin(Math.PI*ramp(ms,length+320,420))
    if(digits.current)digits.current.textContent=duration(Math.max(1,Math.round(count*part)))
    copy.current.style.setProperty('--shrink',String(shrink))
    copy.current.style.setProperty('--peak',String(smooth(ramp(ms,length+(streak?970:300),530))))
    copy.current.style.setProperty('--units',String(smooth(ramp(ms,length+(streak?1310:610),540))))
    grid.current.style.setProperty('--lit',String(smooth(ramp(ms,230,540))))
    grid.current.style.setProperty('--pulse',String(flash))
    if(!length)return
    if(!path.current.length)path.current=Array.from(grid.current.querySelectorAll<HTMLElement>('[data-series]'))
    // Match the counter and let the final stroke reach the last cell before the pulse.
    const limit=Math.round(path.current.length*part)
    while(progress.current<limit){
      const i=progress.current++
      const cell=path.current[i]
      cell.dataset.streak='true'
      cell.dataset.pen='true'
      if(i>=7)delete path.current[i-7].dataset.pen
    }
    if(ms>=length+530&&path.current.at(-1)?.dataset.pen){
      for(const cell of path.current.slice(-7))delete cell.dataset.pen
    }
  })
  const low=units>500?150:5,high=units>500?250:10
  const legend=['Нет покупок','1–'+low,(low+1)+'–'+high,high+1+' и больше']
  const dates=peaks.map(date)
  return <>
    <div className="rw-copy rw-record" ref={copy} data-pair={!!streak&&hasPeak}>
      <small>Покупки в Y.CS</small>
      {!!streak&&<section className="rw-streak">
        <h2>{weeks?<><b ref={digits}>{duration(count)}</b>Ни дня без покупки</>:
          <>Ни дня без покупки. И так <b ref={digits}>{duration(count)}</b></>}</h2>
        <p>{date(series.from)} — {date(series.to)}{runs.length>1?' · Одна из серий':''}</p>
      </section>}
      {hasPeak&&<section className="rw-record-day">
        <h2>А <span><b className="rw-date-ring">{dates[0].split(' ')[0]}</b> {dates[0].split(' ')[1]}</span>
          {dates.length===2?' и '+dates[1]:dates.length>2?' и ещё в '+(dates.length-1)+' '+dayWord(dates.length-1):''} мы немного разошлись…</h2>
        <div><strong>{purchases(units)}</strong>
          <p>{dates.length>1?'В каждый из этих дней':'За одни сутки'}{!complete?' · Среди полных суток':''}</p></div>
      </section>}
    </div>
    <div ref={grid} className="rw-calendar rw-map" data-interactive>
      <strong aria-live="polite">{ready?day===undefined?'Выберите дату на карте':label(day):'Покупки по дням · UTC'}</strong>
      <DayGrid publicMap locked={!ready} {...{values,first,runs,label}} day={day??peak??series.to} setDay={select}
        peaks={ready?peaks:[]} thresholds={[low,high,Infinity]} end={values.length}/>
      <div className="rw-legend">{legend.map((v,i)=>i===0&&!values.includes(0)?null:<span key={i}><i data-level={i}/>{v}</span>)}
        {!!streak&&<span><i data-level="1" data-streak="true"/>Серия</span>}
        {hasPeak&&<span><i data-level="1" data-peak="true"/>{complete?'Рекорд':'Максимум полных суток'}</span>}
        <span>Дни с покупками</span>
        {(first>0||values.length<365)&&<span><i data-level="out"/>Вне периода</span>}
      </div>
    </div>
  </>
}
