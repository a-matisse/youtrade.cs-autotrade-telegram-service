import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {paint,titles,type Artwork} from './artwork'
import {readPictures,type Pictures} from './catalog'
import {project,type Projection} from './projection'
import {Button,Switch} from './Parts'
import {Deck,StoryPreview} from './Poster'

type Kind='L07'|'L09'|'L12'|'L16'
export type Format=Kind|'days'
type Props={
  ranking?:Artwork['five'];data:Projection; pictures?:Pictures; initial:Format; community:boolean; permitted:()=>boolean
  action:(kind:string,choice:null)=>Promise<unknown>
}

type DayCard=Extract<Projection['scenes'][number],{id:'L09'}>
function projectionFor(data:Projection,item:DayCard,tradeDates?:string[]){
  const trades=new Set(tradeDates??data.scenes.find(s=>s.id==='L02')?.dates)
  const support=new Set(item.supportDates)
  const days=new Set([...trades,...support])
  const grid=days.size===item.days&&!!support.size===!!item.support?Array.from({length:(data.end-data.start)/86400000},(_,i)=>{
    const d=new Date(data.start+i*86400000).toISOString().slice(0,10)
    return Number(trades.has(d))+2*Number(support.has(d))
  }):undefined
  return {year:data.year,period:data.period,days:item.days,support:item.support,grid,
    offset:(new Date(data.start).getUTCDay()+6)%7,buy:item.buy,sell:item.sell}
}

// The reel paints only facts already visible on open. No export action or file before an explicit selection.
export function PostcardShelf({data,card,ranking,permitted,select}:Pick<Props,'data'|'ranking'|'permitted'>&{
  card:DayCard;select:(format:Format)=>void
}){
  const cards=useMemo(()=>{
    const projection=projectionFor(data,card)
    const base={projection,long:false,calendar:true}
    const list:{format:Format;title:string;art:Artwork}[]=[]
    if(projection.grid&&card.support)list.push({format:'days',title:'Дни',art:{...base,style:'days'}})
    list.push({format:'L09',title:'Мой год',art:{...base,style:'year'}})
    if(projection.grid&&!card.support)list.push({format:'days',title:'Дни',art:{...base,style:'days'}})
    for(const s of data.scenes)if('award' in s)
      list.push({format:s.id,title:s.id==='L12'?'Покупка':'Продажа',art:{...base,style:'skin',award:s.award}})
    if(ranking)list.push({format:'L07',title:ranking.rows.length===5?'Пятёрка':'Сделки',art:{...base,style:'five',five:ranking}})
    return list
  },[card,data,ranking])
  const [index,pick]=useState(0)
  const [failed,fail]=useState(false)
  const target=useRef<HTMLCanvasElement>(null)
  const current=cards[index]??cards[0]
  const adjacent=(direction:number)=>(index+direction+cards.length)%cards.length
  useLayoutEffect(()=>{
    const canvas=target.current!
    let live=true
    const valid=()=>live&&canvas.isConnected&&permitted()
    canvas.width=1080
    canvas.ariaBusy='true'
    fail(false)
    void paint(canvas,current.art,valid).then(()=>{if(valid())canvas.ariaBusy='false'},()=>{if(valid())fail(true)})
    return ()=>{live=false}
  },[current,permitted])
  const art=current.art
  const records=cards.filter(c=>c.art.award)
  const styles=cards.filter(c=>!c.art.award||c===records[0])
  const choose=(key:Format)=>pick(cards.findIndex(c=>c.format===key))
  const canvas=<canvas className="rw-poster" width="1080" height="1920" ref={target} data-stack={cards.length>1}
    aria-label={art.award?.title??titles[art.style]}/>
  return <>
    <div className="rw-copy" data-interactive>
      <small>Ваша открытка</small>
      <h2>{art.style==='days'?'Мои дни в Y.CS':'Ваш '+data.year+'‑й на память'}</h2>
      {styles.length>1&&<Switch<Format> label="Оформление"
        options={styles.map(c=>[c.format,c.art.award?'Рекорды года':c.title,c.art.award?'Скин':c.title])}
        value={art.award?records[0].format:current.format} choose={choose}/>}
      {records.length>1&&art.award&&<Switch<Format> label="Рекорд" options={records.map(c=>[c.format,c.title])}
        value={current.format} choose={choose}/>}
      {failed&&<p role="status">Откройте открытку, чтобы повторить загрузку</p>}
    </div>
    {cards.length>1?<Deck next={d=>cards[adjacent(d)].art} cycle={d=>pick(adjacent(d))} permitted={permitted}>{canvas}</Deck>:canvas}
    <Button kind="accent" onClick={()=>select(current.format)}>Выбрать открытку</Button>
  </>
}

export function Postcards({data,pictures,initial,community,permitted,action,ranking}:Props){
  const [format,pick]=useState<Format>(initial)
  const [art,update]=useState<Artwork>()
  const [calendar,setCalendar]=useState(()=>initial==='days'||data.scenes.some(s=>s.id==='L09'&&s.support))
  const [failed,fail]=useState(false)
  const [attempt,retry]=useState(0)
  const kind=format==='days'?'L09':format
  useEffect(()=>{
    let live=true
    async function load(){
      if(!permitted())throw Error()
      if(kind==='L07'){
        if(!ranking)throw Error()
        update({style:'five',five:ranking,prices:false,long:false,calendar:false,projection:{year:data.year,period:data.period}})
        return
      }
      const value=await action(kind,null)
      if(!live||!permitted())return
      const images=await readPictures(value,pictures,kind)
      if(!live||!permitted())return
      const raw=value as {period:unknown;projection:number;tradeDates?:string[];supportDates?:string[];buyUnits?:number;sellUnits?:number}
      if(!Number.isSafeInteger(raw?.projection)||raw.projection<1)throw Error()
      const exported=project({edition:'export',state:'READY',period:raw.period,scenes:[value]},'export',true,images)
      const item=exported?.scenes[0], source=data.scenes.find(s=>s.id===kind)
      if(!exported||exported.start!==data.start||exported.end!==data.end||!item||item.id!==kind||!source)throw Error()
      const projection={year:data.year,period:data.period}
      if(item.id==='L09'){
        if(source.id!=='L09'||source.days!==item.days||source.support!==item.support)throw Error()
        const year=projectionFor(data,item,raw.tradeDates)
        setCalendar(!!year.grid)
        if(!year.grid)pick('L09')
        update({style:'year',calendar:true,long:false,projection:year})
      }else{
        if(!('award' in source)||item.award.render!==source.award.render||item.award.name!==source.award.name||
          item.award.range!==source.award.range||item.award.price!==source.award.price||
          item.award.dateLabel!==source.award.dateLabel||item.award.tied!==source.award.tied)throw Error()
        update({projection,style:'skin',award:item.award,long:false,calendar:false})
      }
    }
    // One explicit selection. A closed dialog cannot restore a late response.
    queueMicrotask(()=>{
      if(!live)return
      void load().catch(()=>{if(live)fail(true)})
    })
    return ()=>{live=false}
  },[kind,data,pictures,action,permitted,attempt,ranking])
  const options:[Format,string][]=[]
  const has=(id:Kind)=>data.scenes.some(s=>s.id===id)
  if(has('L09'))options.push(['L09','Мой год'])
  if(calendar)options.push(['days','Дни'])
  if(has('L12'))options.push(['L12','Покупка'])
  if(has('L16'))options.push(['L16','Продажа'])
  if(ranking)options.push(['L07',ranking.rows.length===5?'Пятёрка':'Сделки'])
  return <>
    {options.length>1&&<Switch label="Открытки" value={format} options={options} choose={next=>{
      if((next==='days'?'L09':next)!==kind){update(undefined);fail(false)}
      pick(next)
    }}/>}
    {failed?<Button onClick={()=>{fail(false);retry(n=>n+1)}}>Повторить загрузку открытки</Button>:
      art?<StoryPreview art={format==='days'&&art.projection?.grid?{...art,style:'days'}:art} permitted={permitted} community={community}/>:
      <p role="status">Готовим открытку…</p>}
  </>
}
