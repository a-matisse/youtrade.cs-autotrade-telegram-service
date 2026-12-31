import {familySlide,podiumSlide,journeySlide} from './PersonalSlides'
import {lossExample,gainExample,bestExample} from './LossExamples'
import {fullPath,independentPath} from './journeyFacts'
import {Award,Shift,Bargain,type Memory} from './Purchases'
import {bargainTiming,purchaseStage,ramp,smooth} from './sequence'
import type {Edition} from './access'
import type {GiftMode} from './model'
import {PublicQuiz,Quiz} from './Quiz'
import {epilogueSlide,calendarSlide,nightSlide,monthSlide,bargainSlide,timeSlide,peakSlide,bagSlide,resultSlide} from './Community'
import {Favourites,Months,Peak,Totals} from './TradingCards'
import {Gift} from './Moments'
import {coverDuration,Opening,TradeCalendar} from './Opening'
import {period,notes,skins,illustrations,type Scene} from './fixtures'
import {number,type Scenario} from './model'
import {Speed,InventoryTime} from './SaleStories'
import {PublicAddress} from './Poster'
import {Service,Volume} from './Scenes'
import {Poster,PurchasePreview} from './Poster'
import type {Playback,Slide} from './Player'
import './rewind.css'
import './scenes.css'
import './opening.css'
import './highlights.css'
import './purchases.css'

function durationNote(usual:boolean){
  return (usual?'Продажи расположили по длительности и взяли середину ряда. Если центральных значений два, взяли их среднее. Дуга показывает долю продаж. ':'')+
    'Время считаем от первого успешного выставления до продажи. Повторное размещение не обнуляет срок.'
}


export type Actions={
  status:GiftMode; changeGift:(state:'issued'|'active')=>void;mayActivate:()=>boolean
  community?:()=>void; refresh:()=>void;canExport:()=>boolean
}

type Session={publicOrder:string[];vote?:string;voteFor:(s:string)=>void;memory:Memory;seenBuy:boolean;seenSale:boolean;seen:(key:'seenBuy'|'seenSale')=>void;order:string[];value?:string;save:(s:string)=>void}

export function edition(ids:readonly Scene[],scenario:Scenario,data:Edition,actions:Actions,sharedPoster:boolean,session:Session):Slide[]{
  return ids.map((id):Slide=>{
    if(id==='G14')return epilogueSlide()
    if(id==='G05'){
      const {months,winner,buyers}=data.community
      const vote=session.vote
      return monthSlide(months!,vote&&vote!==winner?.id&&!buyers.includes(vote)?vote:undefined)
    }
    if(id==='G08a')return bargainSlide(data.community.bargain!,!scenario.publicVariant,illustrations.map(key=>skins[key]))
    if(id==='G06')return bagSlide(data.community.inventory!,data.matches)
    if(id==='G19')return resultSlide(data.community.result!)
    if(id==='G12')return peakSlide(data.community.peak!,Date.UTC(2026,11,28),[skins.kill,skins.talon,skins.asi,skins.blood])
    if(id==='G09')return timeSlide(data.community.holding!,period,illustrations.map(key=>skins[key]))
    if(id==='G13')return calendarSlide(data.community.map!)
    if(id==='G07')return nightSlide(data.community.night!)
    if(id==='L08e')return journeySlide(scenario.variant==='cycle'?{...fullPath,sameAsL17:true}:
      scenario.variant==='similar'||data.bargain==='counter'?fullPath:independentPath,session.memory)
    if(id==='L05'){
      const item=lossExample(scenario.variant)
      return familySlide(item,session.memory,!!session.value&&item.key===data.champion)
    }
    if(id==='L06')return familySlide(gainExample(scenario.variant),session.memory)
    if(id==='L07')return podiumSlide(bestExample(scenario.variant),session.memory,actions.canExport)
    const intro=id==='L01'&&(data.calendar&&data.trading.first||!data.sides.length)?coverDuration:undefined
    const isQuiz=id==='L04'?data.quiz.playable:id==='L08f'?data.sales.playable:id==='G01'&&data.community.playable
    const note=id==='L17'?notes.L17:
      id==='L18'||id==='L08c'?durationNote(id==='L18'):
      id==='L01'?data.calendar&&data.trading.first?notes.L01:undefined:
      id==='L14'&&data.collection.weapons?notes.L14+' Всего покупок — '+number(data.trading.buy.total)+', из них оружия — '+number(data.collection.weapons)+'.':
      id==='L10'&&scenario.expired?'Срок активации закончился. Активированный подарок сохраняется до подходящего пополнения баланса Y.CS.':
      id==='L08b'&&data.shift?shiftNote(data.shift):
      id==='L08g'&&!data.recoveries?'Считаем полные оплаченные дни UTC одного аккаунта.':
      id==='G01'&&!data.community.family?'Сравниваем количество купленных экземпляров.':
      notes[id]
    return {
      id,quiz:isQuiz,response:id==='L04'||id==='L08f'?session:id==='G01'?{value:session.vote,save:session.voteFor}:undefined,
      cues:id==='L18'?[1540]:id==='L08c'?[1300]:id==='L12'||id==='L16'?[1400,purchaseStage.reveal,purchaseStage.caption,purchaseStage.price+400,3950]:id==='L08d'?bargainTiming(data.deals!).cues:
        id==='L02'?[2320]:undefined,
      intro,settle:id==='L02'?2320:id==='L13'?1700:id==='L03'?3500:undefined,
      lights:id==='L08b'?ms=>smooth(ramp(ms,950,2150)):id==='L12'||id==='L16'?ms=>ramp(ms,0,900):undefined,
      endAt:id==='L08d'?bargainTiming(data.deals!).end:undefined,
      manual:(isQuiz&&!(id==='G01'?session.vote:session.value))||['L08d','L01','L09','L10'].includes(id),
      timed:!!intro||['L08c','L18','L17','L14','L12','L16','L08b','L02','L03','L08','L13','G04','L08d','L07','L08g'].includes(id),
      replayAfter:id==='L08d'?bargainTiming(data.deals!).end:undefined,
      replay:id==='L08d'||!!intro||['L08c','L18','L17','L14','L12','L16','G04','L03','L08','L13','L07','L08b'].includes(id),
      detail:id==='L09'?{title:'Поделиться',body:<>
        <p>{scenario.profile==='service'?'Мой год в Y.CS 🎄':'Мой торговый год в Y.CS 🎄'}</p>
        <p>Посмотри, каким получился год у всех нас.</p>
        <p>Ссылка откроет общую ленту без личных итогов</p>
        <PublicAddress/>
      </>}:note?{title:id==='L10'?'Как это работает?':'Как считали',body:<p>{note}</p>}:undefined,
      render:state=>render(id,scenario,data,actions,sharedPoster,state,session),
    }
  })
}

function shiftNote(s:NonNullable<Edition['shift']>){
  return (s.complete?'Всего покупок — '+s.all+', автоматических — '+s.auto+'. ':'')+
    'Покупок с полуночи — '+s.night+'. Считаем только автопокупки с 00:00 до 06:00 UTC, без шести утра.'+
    (s.complete?' Долю считаем от всех автопокупок.':'')
}

function render(id:Exclude<Scene,'G14'|'G06'|'G19'|'G05'|'G08a'|'G09'|'G12'|'G13'|'G07'|'L08e'|'L05'|'L06'|'L07'>,scenario:Scenario,data:Edition,actions:Actions,sharedPoster:boolean,time:Playback,session:Session){
  const {profile,variant,gift}=scenario
  const {ms,answer,choice,show}=time

  switch(id){
    case 'L01':return <Opening data={data} scenario={scenario} time={time}/>
    case 'L02':return <TradeCalendar automatic={scenario.automatic} data={data} ms={time.reduced?15000:ms}/>
    case 'L13':return <Months data={data} initial={scenario.initialSide} time={time}/>
    case 'L08f':{
      const {top,winners,range}=data.sales
      const first=data.trading.first?.fromStart?data.sales.first:undefined
      const known=session.seenSale?data.sale?.render:undefined
      const double=!!known&&winners.length===1&&winners[0].key===known
      const familiar=known&&session.order.includes(known)
      const options=session.order.map(key=>({
        skin:skins[key],count:top.find(f=>f.key===key)!.count,
        note:double?undefined:familiar?key===known?'А этого мы уже видели!':undefined:key===first?'А с него всё начиналось!':undefined,
      }))
      return <Quiz personal sales double={double} range={range} options={options} choice={choice} answer={answer} reduced={time.reduced}/>
    }
    case 'L04':{
      const options=session.order.map(key=>{
        const entry=data.collection.top!.find(f=>f.key===key)!
        const skin=skins[key]
        return {skin:scenario.long&&key==='asi'?{...skin,name:skin.name+' (После полевых испытаний)'}:skin,count:entry.count,
          note:key==='kill'&&data.calendar&&data.trading.first?.fromStart?'А с него всё начиналось!':undefined}
      })
      return <Quiz personal options={options} choice={choice} answer={answer} reduced={time.reduced}/>
    }
    case 'G01':{
      const {buyers,candidates,winner,phrase}=data.community
      const item=(id:string)=>({id,name:skins[id].name.replace('∣','|')})
      const rows=session.publicOrder.map(id=>({...item(id),count:candidates.find(o=>o.id===id)!.count,leader:id===winner?.id}))
      return <PublicQuiz candidates={rows} reach={buyers.map(item)} phrase={phrase}
        reduced={time.reduced} choice={choice} answer={answer}/>
    }
    case 'L12':case 'L16':{
      const buying=id==='L12'
      const award=(buying?data.award:data.sale)!
      return <Award award={award} long={scenario.long} time={time} recognition={!buying&&session.seenBuy&&data.sameInstance}
        seen={()=>session.seen(buying?'seenBuy':'seenSale')}
        intro={session.seenBuy?'У этого года есть ещё один победитель':data.buy?'А теперь — ваша самая крупная продажа':'Начнём с вашей самой крупной продажи'}
        preview={()=>show({title:'Ваша открытка',period:award.range,body:<PurchasePreview award={award} long={scenario.long} permitted={actions.canExport}/>})}/>
    }
    case 'L08d':return <Bargain time={time} data={data.deals!} memory={session.memory}/>
    case 'L10':return <Gift mode={gift} {...actions}/>
    case 'L03':return <Totals data={data}/>
    case 'G04':return <Volume data={data} previous={time.previous} reduced={time.reduced}/>
    case 'L08':return <Peak data={data} time={time} initial={scenario.initialSide}/>
    case 'L14':return <Favourites data={data} answered={data.quiz.playable&&session.order.some(key=>key===session.value)}/>
    case 'L08b':return <Shift data={data.shift!} time={time}/>
    case 'L08c':case 'L18':return <Speed pace={data.pace!} time={time} usual={id==='L18'} long={scenario.long}/>
    case 'L17':return <InventoryTime data={variant==='cycle'||variant==='similar'?{...data.holding!,start:Date.parse(fullPath.from),end:Date.parse(fullPath.until),days:fullPath.days,
      render:fullPath.key,name:fullPath.name,matchesBuy:false,matchesSale:false,title:'Несколько недель вместе'}:data.holding!} seenBuy={session.seenBuy} seenSale={session.seenSale}/>
    case 'L08g':return <Service service={{...data.service!,recoveries:data.recoveries?126:undefined}} short={profile==='service'} portraits={scenario.steam!=='private'}/>
    case 'L09':return <Poster long={!sharedPoster&&scenario.long} data={data} shared={sharedPoster} withFive={data.pairs} variant={variant} canExport={actions.canExport}/>
  }
}
