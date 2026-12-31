import {winterArt} from './winterArt'
import {useEffect,useRef,useState} from 'react'
import {Player,SceneRetry,type Slide} from './Player'
import {InventoryTime,Speed} from './SaleStories'
import {useMotion} from './motion'
import {DayGrid} from './Charts'
import {calendarProgress,useCalendarFill} from './useCalendarFill'
import {storyPortrait,readPictures,type Pictures} from './catalog'
import {FirstTrade,coverDuration,NeutralCover,TradeCalendar} from './Opening'
import {Peak,Months,Favourites,TradeTotals} from './TradingCards'
import {Lights} from './Winter'
import {Quiz} from './Quiz'
import {candidateSkin,notes,skins} from './fixtures'
import {date,unit,dayWord} from './daily'
import type {Projection} from './projection'
import {illustrations,modelFor,revealOutcomes} from './projection'
import {utcDate} from './saleTime'
import {bargainTiming} from './sequence'
import {Award,Bargain,Shift,type Memory} from './Purchases'
import {familySlide,podiumSlide,journeySlide} from './PersonalSlides'
import {Service} from './Scenes'
import {Postcards,PostcardShelf,type Format} from './Postcards'
import {purchaseStage} from './sequence'
import {readPortfolioPrivacy} from '../components/portfolio/portfolioPrivacy'
import {Button,Portrait,Render,Switch} from './Parts'
import './story.css'

const month=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',month:'long',year:'numeric'})
const day=86400000

const january=Date.UTC(2026,0,1)
function YearActivity({start,end,dates:all,buyDates,sellDates,streak,ms}:{
  start:number;end:number;dates:string[];buyDates?:string[];sellDates?:string[];streak?:number;ms:number
}){
  const [filter,choose]=useState<'all'|'buy'|'sell'>('all')
  const dates=filter==='buy'?buyDates!:filter==='sell'?sellDates!:all
  const tone=filter==='buy'?'покупок':filter==='sell'?'продаж':'торгов'
  const event=filter==='buy'?'покупками':filter==='sell'?'продажами':'сделками'
  const grid=useRef<HTMLDivElement>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  const seed=(utcDate(dates[0])-january)/day
  const [focus,select]=useState(seed)
  const active=new Set(dates.map(utcDate))
  const values=Array.from({length:(end-january)/day},(_,i)=>{
    const t=january+day*i
    return t<start?null:Number(active.has(t))
  })
  const label=(i:number)=>date(i)+(values[i]?' · День с '+event:'')
  const [changed,finish]=useState(false)
  const progress=changed?1:calendarProgress(ms,340,1720)
  useCalendarFill(grid,values,progress<1,340,1720,n=>{
    heading.current!.querySelector('span')!.textContent=String(n)
    heading.current!.querySelector('b')!.textContent=dayWord(n)
  },seed)
  const count=progress<1?1:dates.length
  return <>
    <div className="rw-copy"><small>Ваш календарь</small>
      <h2 ref={heading}><span className="rw-hero">{count}</span> <b>{dayWord(count)}</b> {tone}</h2>
      {filter==='all'&&streak&&streak>1&&<p>{streak} {dayWord(streak)} подряд</p>}
    </div>
    <div ref={grid} className="rw-calendar rw-trades" data-interactive data-filter={filter} data-presence>
      {!!buyDates?.length&&!!sellDates?.length&&<Switch label="Сделки в календаре" value={filter}
        options={[['all','Все сделки'],['buy','Покупки'],['sell','Продажи']]} choose={next=>{
          finish(true)
          choose(next)
          select((utcDate((next==='buy'?buyDates:next==='sell'?sellDates:all)[0])-january)/day)
        }}/>}
      <small>Каждая клетка — один день по UTC</small>
      <DayGrid presence values={values} day={focus} setDay={select} label={label} peaks={[]} runs={[]}
        thresholds={[0,0,1]} end={Math.floor(progress*values.length)} seed={progress<1?seed:undefined}/>
      <div className="rw-legend"><span><i data-level="3"/>Дни с {event}</span></div>
      <strong aria-live="polite">{label(focus)}</strong>
    </div>
  </>
}

function Activity({start,end,dates,streak}:{start:number;end:number;dates:string[];streak?:number}){
  const [current,set]=useState(()=>Date.parse(dates[0]))
  const date=new Date(current)
  const first=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),1)
  const next=Date.UTC(date.getUTCFullYear(),date.getUTCMonth()+1,1)
  const active=new Set(dates)
  const grid=useRef<HTMLDivElement>(null)
  const n=useRef<HTMLSpanElement>(null)
  const word=useRef<HTMLElement>(null)
  useMotion(2060,ms=>{
    const count=Math.max(1,Math.floor(calendarProgress(ms,340,1720)*dates.length))
    const last=dates[count-1]
    n.current!.textContent=String(count)
    word.current!.textContent=dayWord(count)
    grid.current!.querySelectorAll<HTMLElement>('[data-stamp]').forEach(cell=>{
      cell.style.opacity=cell.dataset.stamp!<=last?'1':'.25'
    })
  })
  return <>
    <div className="rw-copy"><small>Ваш календарь</small>
      <h2><span ref={n} className="rw-hero">{dates.length}</span> <b ref={word}>{dayWord(dates.length)}</b> торгов</h2>
      <p>Выделены дни со сделками по UTC</p>
      {streak&&streak>1&&<p>{streak} {dayWord(streak)} подряд</p>}
    </div>
    <div ref={grid} className="rw-calendar rw-activity" data-interactive>
      <div>
        {first>start&&<Button icon="chevron-down" label="Предыдущий месяц" onClick={()=>set(first-day)}/>}
        <strong>{month.format(current).replace(/ г\.$/,'')}</strong>
        {next<end&&<Button icon="chevron-down" label="Следующий месяц" onClick={()=>set(next)}/>}
      </div>
      <div>{Array.from({length:(next-first)/day},(_,i)=>{
        const t=first+i*day
        const on=active.has(new Date(t).toISOString().slice(0,10))
        return <span key={t} data-active={on} data-stamp={on?new Date(t).toISOString().slice(0,10):undefined} style={!i?{gridColumnStart:(new Date(t).getUTCDay()+6)%7+1}:undefined}>
          {t>=start&&t<end&&<>{i+1}{on&&<span className="rw-trade-day"> · день торгов</span>}</>}
        </span>
      })}</div>
    </div>
  </>
}

const permitted=()=>!readPortfolioPrivacy()
type TiedScene=Extract<Projection['scenes'][number],{slots:unknown}>
type Sources={images?:Record<string,unknown>;imageAlternatives?:Record<string,unknown>}

// Decode only the visible page of a tie. Some editions contain hundreds of winners.
function TiedLeaders({scene,answer,pictures}:{scene:TiedScene;answer:Answer;pictures?:Pictures}){
  const [page,pick]=useState(0)
  const [loaded,set]=useState<{page:number;images:Pictures}>()
  const pages=Math.ceil(scene.slots.length/3),high=answer.counts[0]
  const start=page*3,items=scene.slots.slice(start,start+3)
  useEffect(()=>{
    let live=true
    const options=scene.slots.slice(start,start+3)
    const body={type:scene.id,options,images:{...scene.images,...answer.images},imageAlternatives:{...scene.imageAlternatives,...answer.imageAlternatives}}
    void readPictures(body,pictures,scene.id).then(images=>{if(live)set({page,images})})
    return ()=>{live=false}
  },[answer,page,pictures,scene,start])
  const ready=loaded?.page===page
  return <>
    <div className="rw-copy" data-interactive>
      <small>{scene.id==='L04'?'Ваши покупки':'Ваши продажи'}</small>
      <h2>Первое место разделили {scene.slots.length} {unit(scene.slots.length,'скин','скина','скинов')}</h2>
      <p>У каждого по {high} {scene.id==='L04'?unit(high,'покупке','покупки','покупок'):unit(high,'продаже','продажи','продаж')}</p>
      <div className="rw-tie-pages"><Button onClick={()=>pick((page+pages-1)%pages)} label="Предыдущие лидеры" icon="chevron-down"/>
      <span aria-live="polite">{page+1} / {pages}</span>
      <Button onClick={()=>pick((page+1)%pages)} label="Следующие лидеры" icon="chevron-down"/></div>
    </div>
    <div className="rw-quiz" aria-busy={!ready} data-size={items.length} data-personal>
      {items.map(({render,name})=>{
        const ref=ready&&storyPortrait(render,name,loaded.images)
        return <div key={name} className="rw-option"><div className="rw-answer">
          {ready?<Render skin={ref?candidateSkin(ref):winterArt(name)}/>:<span/>}
          <strong>{name}</strong>
        </div></div>
      })}
    </div>
  </>
}
type Answer=Sources&{items?:import('./catalog').PortraitRef[];linked?:string[];value:string;counts:number[];model?:unknown;first?:number;double?:boolean}
export function Story({data,close,action,gift,community,pictures}:{pictures?:Pictures;gift?:Slide;community?:()=>void;data:Projection;close:()=>void;action:(kind:string,choice:number|null)=>Promise<unknown>}){
  const [index,go]=useState(0)
  const [answers,save]=useState<Record<string,Answer>>({})
  const [memory]=useState<Memory>({})
  const busy=useRef<number>()
  const [opening,setOpening]=useState(false)
  const [failed,fail]=useState<{id:string;choice:number|null}>()
  const active=useRef(0)
  const viewed=useRef({buy:false,sale:false})
  const [first,setFirst]=useState<{key:string;skin:import('./model').Skin;caption:string;stamp:number;label:string}>()
  async function explicit(id:string,choice:number|null,applyResult:(body:unknown,images:Pictures)=>void){
    const revision=active.current
    if(busy.current===revision||!permitted())return
    busy.current=revision
    if(id==='L01')setOpening(true)
    fail(undefined)
    try{
      const result=await action(id,choice)
      if(revision!==active.current||!permitted())return
      const images=await readPictures(result,pictures,id)
      if(revision===active.current&&permitted())applyResult(result,images)
    }catch{
      if(revision===active.current&&permitted())fail({id,choice})
    }finally{
      if(busy.current===revision){
        busy.current=undefined
        if(id==='L01')setOpening(false)
      }
    }
  }
  const [scenes,release]=useState(data.scenes)
  const ranking=scenes.find(s=>s.id==='L07')?.podium
  const postcards=(initial:Format)=>({title:'Ваши открытки',period:data.period,
    body:<Postcards {...{data,action,initial,permitted,pictures,ranking}} community={!!community}/>})
  const firstCard=(['L09','L12','L16','L07'] as const).find(id=>scenes.some(s=>s.id===id))
  const calendar=data.scenes.find(s=>s.id==='L02')
  const quiz=data.scenes.find(s=>s.id==='L04')
  const counts=answers.L04?.counts
  const max=counts&&Math.max(...counts)
  const leaders=counts&&quiz?.id==='L04'?quiz.slots.filter((_,i)=>counts[i]===max):[]
  const slides=scenes.map((s):Slide=>{
    const id=s.id
    const note=id==='L02'?'В серию входят дни подряд с подтверждёнными сделками. День с покупками и продажами учитываем один раз по UTC.':notes[id]
    const common={id,detail:note?{title:'Как считали',body:<p>{note}</p>}:undefined}
    switch(s.id){
      case 'L01':return {id,invitation:!first,manual:true,timed:!!first,intro:first&&data.year===2026?coverDuration:undefined,render:t=>{
        if(s.neutral)return <NeutralCover editionYear={data.year} next={t.next}/>
        return <>
          <div className="rw-copy"><small>Итоги торговли</small><h2>Ваш {data.year}<br/><em>на перемотке</em></h2>
            {!first&&<Button kind="accent" disabled={opening} onClick={()=>explicit(id,null,(value,images)=>{
              const item=value as {type:string;render:string;name:string;side:string;date:string;observedOnly?:boolean}
              if(typeof item?.date!=='string'||typeof item.name!=='string')throw Error()
              const ref=storyPortrait(item.render,item.name,images),stamp=utcDate(item.date)
              if(item.type==='L01'&&ref&&item.date.length===10&&['BUY','SELL'].includes(item.side)&&stamp>=data.start&&stamp<data.end){
                const date=new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'}).format(stamp)
                setFirst({key:ref.id,skin:candidateSkin(ref),stamp,caption:date,label:(item.side==='BUY'?'Первая покупка':'Первая продажа')+(item.observedOnly||s.observedOnly?' в истории':'')})
                t.repeat()
              }else throw Error()
            })}>{opening?'Открываем первую сделку…':failed?.id===id?'Повторить загрузку сделки':'Смотреть итоги'}</Button>}
            {!first&&(opening||failed?.id===id)&&<Button onClick={t.next}>{opening?'Пропустить загрузку':'Продолжить просмотр'}</Button>}
          </div>
          {first&&data.year===2026&&first.stamp<Date.UTC(2027,0,1)?
            <FirstTrade skin={first.skin} day={(first.stamp-january)/day} last={(data.end-january)/day-1}
              rolling={!t.reduced&&t.ms<coverDuration} label={first.label} fromStart={data.start===january}/>:
            first?<Portrait mark={String(data.year).slice(-2)} skin={first.skin} caption={<span>{first.caption} · {first.label}</span>}/>:
            <div className="rw-neutral" aria-hidden="true">{data.year}</div>}
        </>
      }}
      case 'L08g':return {id,timed:true,render:()=> <Service short={!calendar} service={s} portraits="private"/>}
      case 'L09':case 'L12':case 'L16':{
        const preview=(show:Parameters<Slide['render']>[0]['show'])=>show(postcards(s.id))
        if(s.id==='L09')return {id,manual:true,render:t=>
          <PostcardShelf {...{data,ranking,permitted}} card={s} select={format=>t.show(postcards(format))}/>}
        const sale=id==='L16'
        const detail=s.award.range?{title:'Как считали',body:<p>Сравнили цены отдельных предметов по подтверждённым {sale?'продажам':'покупкам'} с известной ценой.</p>}:common.detail
        return {...common,detail,timed:true,replay:true,lights:ms=>Math.min(1,ms/900),
          cues:[1400,purchaseStage.reveal,purchaseStage.caption,purchaseStage.price+400,3950],
          render:t=><Award time={t} award={s.award} long={false} preview={()=>preview(t.show)}
            intro={s.award.range?'Среди продаж с известной ценой…':viewed.current.buy?'У этого года есть ещё один победитель':'Ваша самая крупная продажа'}
            recognition={sale&&!s.award.range&&viewed.current.buy&&s.sameInstance} seen={()=>{viewed.current[sale?'sale':'buy']=true}}/>}
      }
      case 'L02':return {...common,settle:2320,cues:[2320],timed:true,render:t=>s.calendar?
        <TradeCalendar data={s.calendar} automatic={false} ms={t.ms}/>:data.year===2026&&data.end<=Date.UTC(2027,0,1)?
        <YearActivity start={data.start} end={data.end} {...s} ms={t.ms}/>:<Activity start={data.start} end={data.end} dates={s.dates} streak={s.streak}/>}
      case 'L03':return {...common,timed:true,replay:true,render:()=><TradeTotals rows={s.rows} days={calendar?.days} continuation={!!calendar}/>}
      case 'L08':return {...common,timed:true,replay:true,render:t=><Peak data={s.data} initial="buy" time={t}/>}
      case 'L13':return {...common,timed:true,replay:true,render:t=><Months data={s.data} initial="buy" time={t}/>}
      case 'L14':return {...common,timed:true,replay:true,render:()=><Favourites answered={!!answers.L04} items={answers.L04?.items?.length?answers.L04.items:s.items}
        data={{collection:{...s.collection,...modelFor(answers.L04?.model)},champion:leaders.length===1?leaders[0].id:undefined}}/>}
      case 'L08b':return {...common,timed:true,replay:true,lights:ms=>Math.max(0,Math.min(1,(ms-950)/2150)),
        detail:{title:'Как считали',body:<p>{s.all?'Все покупки':'Автопокупки'} с 00:00 до 06:00 UTC, без шести утра.</p>},
        render:t=><Shift data={{complete:s.auto!==undefined,night:s.night,auto:s.auto,allPurchases:s.all}} time={t}/>}
      case 'L08d':{
        const timing=bargainTiming(s.deal)
        return {...common,manual:true,timed:true,cues:timing.cues,replay:true,replayAfter:timing.end,endAt:timing.end,render:t=><Bargain time={t} data={s.deal} memory={memory}/>}
      }
      case 'L08c':case 'L18':return {...common,timed:true,replay:true,cues:[id==='L18'?1540:1300],
        detail:{title:'Как считали',body:<p>Время от первого успешного выставления до продажи. Повторное размещение не обнуляет срок.</p>},
        render:t=><Speed time={t} usual={id==='L18'} long={false} projected={s.skin?s.skin.skin??{...skins[s.skin.key],name:s.skin.name}:undefined}
          pace={{fastest:s.seconds,median:s.seconds,tied:s.tied,included:s.record?undefined:1}}/>}
      case 'L08e':return journeySlide(s.path,memory)
      case 'L05':case 'L06':{
        const leader=answers.L04?.linked?.includes(id)
        const award=s.loss.buy&&viewed.current.buy?'А эта покупка себя оправдала':
          s.loss.sale&&viewed.current.sale?'Помните эту продажу?':undefined
        return familySlide(s.loss,memory,leader,award)
      }
      case 'L07':return podiumSlide(s.podium,memory,undefined,postcards('L07'))
      case 'L17':return {...common,timed:true,replay:true,render:()=><InventoryTime data={s.held} seenBuy={viewed.current.buy} seenSale={viewed.current.sale}/>}
      case 'L04':case 'L08f':{
        const result=answers[id]
        const respond=(value:string)=>explicit(id,value==='skip'?null:s.slots.findIndex(o=>o.id===value),(response,images)=>{
          const body=response as Record<string,unknown>
          release(previous=>revealOutcomes(previous,body.outcomes,images))
          const {counts,linked,model,first,double,images:sources,imageAlternatives}=response as Answer
          save(a=>({...a,[id]:{counts,linked,model,first,double,value,images:sources,imageAlternatives,items:illustrations(body,8,images)}}))
        })
        if(failed?.id===id)return {id,manual:true,render:t=>
          <SceneRetry retry={()=>respond(failed.choice===null?'skip':s.slots[failed.choice].id)} next={t.next}/>}
        if(!s.quiz&&!result)return {id,manual:true,quiz:true,response:{save:respond},render:()=>
          <div className="rw-copy"><h2>{id==='L04'?'Ваши покупки':'Ваши продажи'}</h2>
            <Button kind="accent" onClick={()=>respond('skip')}>Показать итог</Button></div>}
        if(result&&s.slots.length>3)return {...common,manual:true,render:()=><TiedLeaders scene={s} answer={result} pictures={pictures}/>}
        return {...common,quiz:true,timed:!!result,replay:!!result,manual:!result,response:{value:result?.value,save:respond},
          render:t=><Quiz personal double={viewed.current.sale&&result?.double&&!data.scenes.some(x=>x.id==='L16'&&x.award.range)} sales={id==='L08f'} reduced={t.reduced} choice={result?.value} answer={t.answer}
            options={s.slots.map((item,i)=>({skin:candidateSkin(item),count:result?.counts[i],note:result?.first===i&&first?.key===item.id?'А с него всё начиналось!':undefined}))}/>}
      }
    }
  })
  if(gift&&data.year===2026)slides.push(gift)
  return <Player postcards={firstCard&&postcards(firstCard)} community={community} title={'Мой '+data.year} label="Мой год" period={data.period} slides={slides}
    index={Math.min(index,slides.length-1)} go={i=>{active.current++;setOpening(false);fail(undefined);go(i)}} close={()=>{active.current++;close()}} decoration={<Lights/>}/>
}
