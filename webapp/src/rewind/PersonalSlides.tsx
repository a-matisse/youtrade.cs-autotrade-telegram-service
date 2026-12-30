import type {Slide} from './Player'
import {FamilyResult} from './Loss'
import {Journey} from './Journey'
import type {Memory} from './Purchases'
import type {JourneyData} from './projection'
import {money} from './model'
import {timing} from './storyValues'
import {amount,type FamilyData,type PodiumData} from './outcomes'
import {Preview} from './Poster'
import {Podium} from './Podium'
const usd=(v:number)=>money(v/100)

export function journeySlide(path:JourneyData,memory:Memory):Slide{
  const {end,cues}=timing(path)
  return {id:'L08e',manual:true,timed:true,replay:true,replayAfter:end,endAt:end,cues,
    detail:{title:'Как считали',body:<>
      <p>Цена продажи после комиссии площадки — {usd(path.sold)}. Цена покупки — {usd(path.purchase)}.</p>
      <p>Прибыль по методике кабинета с учётом комиссий — {money(path.profit/100,true)}. Скидка уже учтена в цене покупки. Даты указаны по UTC.</p>
    </>},
    render:time=><Journey time={time} path={path} memory={memory}/>}
}

export function familySlide(data:FamilyData,memory:Memory,leader=false,award?:string):Slide{
  return {id:data.total>0n?'L06':'L05',timed:true,replay:true,render:()=><FamilyResult {...{data,memory,leader,award}}/>,
    detail:{title:'Как считали',body:<>
      <p>Сложили результаты закрытых продаж одного семейства по методике кабинета. Учитывали прибыльные, убыточные и нулевые сделки. Итог округлили один раз.</p>
      {data.units>1&&<p>{data.negative>0&&<>{data.negative} в минус · {amount(data.minus)}<br/></>}
        {data.positive>0&&<>{data.positive} в плюс · {amount(data.plus)}</>}
        {data.flat>0&&<><br/>{data.flat} без изменения</>}</p>}
      {data.results&&data.units>1&&<p>По порядку продаж — {data.results.map(v=>amount(v)).join(' · ')}</p>}
    </>}}
}

export function podiumSlide(data:PodiumData,memory:Memory,permitted?:()=>boolean,postcards?:Slide['detail']):Slide{
  return {id:'L07',timed:true,replay:true,settle:3850,
    detail:{title:'Как считали',body:<p>Отдельные прибыльные сделки по методике кабинета. Равная прибыль даёт одно место. Итог включает только показанные сделки, каждую один раз.</p>},
    render:time=><Podium {...{data,memory,time}} preview={postcards?()=>time.show(postcards):permitted&&data.rows.length===5?()=>time.show({title:'Ваша открытка',body:
      <Preview art={{style:'five',calendar:false,five:data,long:false}} permitted={permitted}/> }):undefined}/>}
}
