import {Epilogue,epilogueEnd} from './Moments'
import {Backpack} from './Backpack'
import {Traders} from './Traders'
import {ItemDetail} from './Parts'
import {candidateSkin} from './fixtures'
import {categoryLabels,type Inventory,type TradersResult} from './common'
import {BargainYear,Winners} from './Year'
import {InventorySum,Peak} from './Showcase'
import {durationLabel,saving,type MonthLead,type Negotiation,type Holding} from './common'
import type {Skin} from './model'
import type {PeakHour} from './common'
import {unit} from './daily'
import {Calendar} from './Charts'
import type {MapFacts,NightFacts} from './common'
import {number} from './model'
import type {Slide} from './Player'
import {ramp,smooth} from './sequence'
import {Night} from './Night'
import './community.css'

const lengthOf=(data:MapFacts)=>data.streak>=7?2180:data.streak?820:0

export function calendarSlide(data:MapFacts):Slide{
  const end=lengthOf(data)+(data.peaks.length?1940:900)
  return {id:'G13',timed:true,replay:true,cues:[end],settle:end,
    detail:{title:'Как считали',body:<p>День входит в серию, если за сутки по UTC прошла хотя бы одна покупка.
      Каждую покупку, в том числе через торг, учитываем один раз. Для сравнения берём только полные сутки.</p>},
    render:time=><Calendar data={data} length={lengthOf(data)} ready={time.reduced||time.ms>=end}/>}
}

const percent=(v:number)=>v.toLocaleString('ru-RU',{style:'percent',maximumFractionDigits:2})
export function nightSlide(data:NightFacts):Slide{
  const {night,basis,ratio,automatic}=data
  const detail=basis==='ALL'?'Подтверждённые покупки всех пользователей. Способ исполнения не определён.':
    ratio!==undefined&&automatic?'Из '+number(automatic)+' автоматических покупок на ночные часы пришлось '+number(night)+' ('+percent(ratio)+').':
      'Учитываем подтверждённые автоматические покупки, включая торг один раз.'
  const share=ratio===undefined||ratio<.1?undefined:
    ratio===.25?'Четверть всех автопокупок':ratio>=.29&&ratio<1/3?'Почти треть всех автопокупок':
      percent(ratio)+' всех автопокупок'
  return {id:'G07',timed:true,replay:true,settle:5700,lights:ms=>smooth(ramp(ms,2100,960)),
    detail:{title:'Как считали',body:<p>С 00:00 включительно до 06:00 по UTC за весь период. {detail}</p>},
    render:t=> <Night data={data} share={share} transfer={t.previous==='G13'}/>}
}

export function monthSlide(list:MonthLead[],vote?:string):Slide{
  return {id:'G05',timed:true,replay:true,cues:[2020,3450,4300,5800],settle:6600,
    detail:{title:'Как считали',body:<p>Сравнили число купленных скинов по семействам за доступные даты каждого месяца UTC. Покупка через торг учитывается один раз.</p>},
    render:t=><Winners list={list} vote={vote} time={t}/>}
}


export function bargainSlide(data:Negotiation,example=false,items?:Skin[]):Slide{
  const {saved,comparable,purchases,reductions}=data
  const start=data.shares.length?3150:0
  const end=start+(saved?6000:purchases?1910:0)
  return {id:'G08a',timed:true,settle:end,cues:[start+2450,start+4370,end],replay:true,replayAfter:end,
    detail:{title:'Как считали',body:<>
      {!!items?.length&&<p>На карточках — скины из общих итогов покупок. Способ покупки отдельного предмета здесь не указан.</p>}
      {!!data.shares.length&&<p>Доля покупок через Bargain среди всех подтверждённых покупок за те же даты месяца UTC с известным способом покупки.</p>}
      {purchases&&<p>Купили с торгом — {number(purchases)}. Повторные предложения не считаем.</p>}
      {comparable&&<p>Сопоставили цены по {number(comparable)} {unit(comparable,'сделке','сделкам','сделкам')}. Снижений цены — {number(reductions!)}.</p>}
      {saved&&<p>Из исходной цены продавца вычли цену покупки того же лота. Сложили разницы до округления. Точная сумма — <b>{saving(saved).exact}</b>.</p>}
    </>},render:t=><BargainYear data={data} time={t} example={example} items={items}/>}
}

export function peakSlide(data:PeakHour,until:number,items:Skin[]=[]):Slide{
  return {id:'G12',timed:true,endAt:12500,settle:9600,replay:true,
    detail:{title:'Как считали',body:<p>{data.observedOnly?'Сравнили продажи, попавшие в историю за полные календарные часы. История может быть неполной.':'Мы сравнили количество подтверждённых продаж за каждый календарный час и нашли самый насыщенный.'} Время указано по UTC.</p>},
    render:t=><Peak data={data} until={until} transfer={t.previous==='G09'&&!t.reduced} items={items}/>}
}

export function timeSlide(data:Holding,period:string,items?:Skin[]):Slide{
  return {id:'G09',timed:true,endAt:16800,settle:13600,replay:true,
    detail:{title:'Как считали',body:<>
      <p>{period}. Закрытых позиций с известным сроком — {number(data.linked)}.</p>
      <p>Сложили сроки от покупки до продажи для позиций, проданных за этот период. Покупка могла быть раньше. Каждый срок учли один раз. Итог округлили после сложения. В году 365 суток.</p>
      {data.medianNs&&<p>Медиана времени от покупки до продажи — {durationLabel(data.medianNs,true)}.</p>}
      {!!items?.length&&<p>На иллюстрациях — предметы из общих итогов покупок. Сроки рассчитаны по всем подтверждённым закрытиям с известной датой покупки.</p>}
    </>},render:t=><InventorySum data={data} items={items} delay={!t.reduced&&t.previous==='G08a'?1100:0}/>}
}

export function bagSlide(data:Inventory,personal?:readonly string[]):Slide{
  const items=data.items.map(entry=>({...candidateSkin(entry),kind:entry.category,category:categoryLabels[entry.category]}))
  const matches=personal&&items.filter(it=>personal.includes(it.kind)).map(it=>it.id)
  const basis=[data.pricedOnly?'Сравнили только покупки с известной ценой.':'',data.classifiedOnly?'Учитывали покупки с подтверждённой категорией.':''].join(' ').trim()
  return {id:'G06',manual:true,timed:true,settle:1960,
    detail:{title:'Как считали',body:<p>В каждой категории выбрали самую дорогую подтверждённую покупку одного предмета в USD. {basis} При одинаковой цене выбрали более раннюю покупку.</p>},
    render:t=><Backpack {...{items,matches}} classifiedOnly={data.classifiedOnly} pricedOnly={data.pricedOnly} hold={t.hold}
      delay={t.previous==='G12'||t.previous==='G09'?960:0} detail={item=>t.show({title:item.category!,body:<ItemDetail skin={item} value="Самая дорогая покупка">
        <p>Лидер по цене одного предмета в категории «{item.category}» за этот период. {basis}</p>
        <details><summary>Как Y.CS покупает такие скины?</summary>
          <p>Учебный пример. Y.CS ищет лот по заданным условиям. Если продавец принимает предложения, можно поторговаться. После покупки и снятия ограничений включённый модуль продажи может выставить предмет на выбранной площадке.</p>
        </details></ItemDetail>})}/>}
}

export function resultSlide(data:TradersResult):Slide{
  return {id:'G19',timed:true,settle:13700,replay:true,endAt:14800,
    detail:{title:'Как считали',body:<>
      <p>Сложили результаты закрытых сделок трейдеров Y.CS, включая убыточные. Расчёт выполнен по методике личного кабинета с учётом коэффициентов пополнения и вывода на торговых площадках. Стоимость услуг Y.CS в расчёт не входит.</p>
      <p>Закрытых сделок — {number(data.matched)}</p>
    </>},render:()=> <Traders data={data}/>}
}

export function epilogueSlide():Slide{
  return {id:'G14',manual:true,timed:true,replay:true,settle:epilogueEnd,endAt:epilogueEnd,render:()=> <Epilogue/>}
}
