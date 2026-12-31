import {useRef,useState} from 'react'
import {readPictures} from './catalog'
import {Player,SceneRetry,type Slide} from './Player'
import {PublicQuiz} from './Quiz'
import {epilogueSlide,calendarSlide,nightSlide,monthSlide,bargainSlide,timeSlide,peakSlide,bagSlide,resultSlide} from './Community'
import {candidateSkin} from './fixtures'
import {Scale} from './Scenes'
import {Lights} from './Winter'
import {categoryLabels,revealRanking,revealedMonths,type Common,type Ranking} from './common'

import type {Owner} from './bridge'
export function CommonStory({data,action,close,alternate,owner}:{owner?:Owner;alternate?:React.ReactNode;data:Common;action:(kind:string,choice:number|null)=>Promise<unknown>;close:()=>void}){
  const [index,go]=useState(0)
  const [answer,set]=useState<{value:string;ranking:Ranking;months?:Common['months']}>()
  const request=useRef(false)
  const [busy,wait]=useState(false)
  const [failure,fail]=useState<string>()
  const q=answer?.ranking??data.ranking
  async function choose(value:string){
    if(!q?.quiz||request.current||answer)return
    const choice=value==='skip'?null:q.options.findIndex(o=>o.id===value)
    if(choice===-1)return
    request.current=true
    fail(undefined)
    wait(true)
    try{
      const reply=await action('G01',choice)
      const pictures=await readPictures(reply,data.pictures)
      const ranking=revealRanking(reply,q,choice,pictures)
      if(!ranking)throw new Error()
      set({value,ranking,months:revealedMonths(reply,data.window,pictures)})
    }catch{fail(value)}
    finally{wait(false);request.current=false}
  }
  const slides:Slide[]=[]
  if(failure)slides.push({id:'G01',manual:true,render:t=>
    <SceneRetry retry={()=>void choose(failure)} next={t.next}/>})
  else if(q)slides.push({
    id:'G01',quiz:data.ranking!.quiz,manual:q.quiz,pendingRoute:q.quiz,
    response:{value:answer?.value??(q.quiz?undefined:'skip'),save:choose},
    render:t=><PublicQuiz candidates={q.options} reach={q.reach} choice={t.choice} answer={t.answer}
      phrase={q.oneIn===3?'Его покупал каждый третий трейдер Y.CS':undefined} reduced={t.reduced} busy={busy}/>,
  })
  // Illustrate only with named purchases already disclosed in this public view.
  const months=answer?.months??data.months
  const published=[...(months??[]).flatMap(m=>m.items),...(data.inventory?.items.filter(item=>item.name!==categoryLabels[item.category])??[]),
    ...(q&&!q.quiz?[...q.options].sort((a,b)=>Number(b.leader)-Number(a.leader)):[])]
  const distinct=[...new Map(published.map(item=>[item.name,item])).values()]
    .sort((a,b)=>Number(!!a.skin?.illustration)-Number(!!b.skin?.illustration))
  const samples=distinct.slice(0,3).map(candidateSkin)
  const amounts=data.amounts
  if(amounts){
    const own=owner?.rows?.find(r=>r.units<=(amounts[r.side]?.units??0))
    const leaders=q?.options.filter(o=>o.leader)??[]
    const leader=leaders.length===1?leaders[0]:undefined
    const lead=amounts.buy&&leader?.count&&leader.count<=amounts.buy.units?{id:leader.id,count:leader.count}:undefined
    const buy=leader?[leader,...distinct.filter(item=>item.name!==leader.name)]:distinct
    const split=amounts.buy&&amounts.sell?Math.min(3,Math.ceil(buy.length/2)):amounts.buy?3:0
    const art={buy:buy.slice(0,split),sell:buy.slice(split,split+3)}
    slides.push({id:'G04',timed:true,replay:true,
      detail:{title:'Как считали',body:<p>{data.period}. Учитываем каждую сторону один раз по дате исполнения. Проданные предметы могли быть куплены раньше. Иллюстрации взяты из общих итогов покупок.</p>},
      render:t=><Scale {...{amounts,lead,art}} own={own?.side} mine={own?.units} comparable previous={t.previous} reduced={t.reduced}/>})
  }
  if(data.calendar)slides.push(calendarSlide(data.calendar))
  if(data.night)slides.push(nightSlide(data.night))
  const vote=q?.options.find(o=>o.id===answer?.value&&!o.leader&&!q.reach.some(r=>r.id===o.id))
  if(months)slides.push(monthSlide(months,vote?.id))
  if(data.bargain)slides.push(bargainSlide(data.bargain,false,samples))
  if(data.holding)slides.push(timeSlide(data.holding,data.period,samples))
  if(data.peak)slides.push(peakSlide(data.peak,data.window.stop,distinct.slice(0,5).map(candidateSkin)))
  if(data.inventory)slides.push(bagSlide(data.inventory,owner?.matchedCategories))
  if(data.result)slides.push(resultSlide(data.result))
  if(slides.length)slides.push(epilogueSlide())
  return <Player title="Итоги всех" label="Год в Y.CS" period={data.period} decoration={<Lights/>}
    {...{index,go,slides,close,alternate}}/>
}
