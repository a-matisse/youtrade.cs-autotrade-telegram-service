import {useEffect,useState} from 'react'
import type {Artwork} from './artwork'
import {readPictures,type Pictures} from './catalog'
import {project,type Projection} from './projection'
import {Button,Switch} from './Parts'
import {StoryPreview} from './Poster'

type Kind='L07'|'L09'|'L12'|'L16'
type Format=Kind|'days'
type Props={
  ranking?:Artwork['five'];data:Projection; pictures?:Pictures; initial:Kind; community:boolean; permitted:()=>boolean
  action:(kind:string,choice:null)=>Promise<unknown>
}

export function Postcards({data,pictures,initial,community,permitted,action,ranking}:Props){
  const [format,pick]=useState<Format>(initial)
  const [art,update]=useState<Artwork>()
  const [calendar,setCalendar]=useState(()=>data.scenes.some(s=>s.id==='L09'&&s.support))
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
        const fallback=data.scenes.find(s=>s.id==='L02')?.dates
        const trades=new Set(raw.tradeDates??(!item.support?fallback:undefined)),support=new Set(raw.supportDates)
        const days=new Set([...trades,...support])
        const grid=days.size===item.days?Array.from({length:(data.end-data.start)/86400000},(_,i)=>{
          const d=new Date(data.start+i*86400000).toISOString().slice(0,10)
          return Number(trades.has(d))+2*Number(support.has(d))
        }):undefined
        setCalendar(!!grid)
        if(!grid)pick('L09')
        const units=(n?:number)=>n&&Number.isSafeInteger(n)&&n>0?n:undefined
        update({style:'year',calendar:true,long:false,projection:{...projection,days:item.days,support:item.support,
          grid,offset:(new Date(data.start).getUTCDay()+6)%7,buy:units(raw.buyUnits),sell:units(raw.sellUnits)}})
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
