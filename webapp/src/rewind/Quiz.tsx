import {useState} from 'react'
import {number,type Skin} from './model'
import {candidateSkin,quiz} from './fixtures'
import type {Candidate} from './common'
import {unit} from './daily'
import {Button,Counter,Render,Success} from './Parts'

type Option={skin:Skin;count?:number;label?:string;note?:string;explanation?:string}
type Props={
  busy?:boolean;outside?:Skin;sales?:boolean;double?:boolean;range?:string;title?:string;subtitle?:string;personal?:boolean;reduced?:boolean
  options:Option[];choice?:string;answer:(s:string)=>void
}

export function Quiz({busy,outside,sales,double,range,title,subtitle,personal,reduced,options,choice,answer}:Props){
  const [pickedHere,pick]=useState(false)
  const sealed=options.some(o=>o.count===undefined)
  const max=sealed?0:Math.max(...options.map(o=>o.count!))
  const leaders=options.filter(o=>o.count===max)
  const tied=leaders.length>1
  if(tied||options.length<3)choice='skip'
  const leader=leaders[0]??options[0]
  const correct=choice===leader.skin.id
  const love=!!choice&&personal&&!sales&&leader.note&&!tied&&options.length>1
  const label=sales?unit(max,'продажа','продажи','продаж'):unit(max,'покупка','покупки','покупок')
  let heading=title
  let description=choice?<>{correct?'Угадали! Это ':'Первое место у '}<b>{leader.skin.name}</b></>:<>Три претендента. Выберите один скин</>
  const solo=sales&&options.length===1
  if(sales){
    heading=solo?'Кажется, вы нашли свою специализацию':
      tied?leaders.length===2?'Сразу два бестселлера!':'Сразу несколько бестселлеров!':
      !choice?'Угадаете свой бестселлер?':double?'Дважды победитель!':
      choice==='skip'?options.length===2?'Ваш бестселлер':range?'Знакомьтесь, ваш бестселлер!':'Знакомьтесь, ваш бестселлер года!':
      correct?'Своих бестселлеров вы знаете!':'А вот и нет!'
    description=solo?<><b>{leader.skin.name}</b><br/>{number(max)} {label}</>:
      tied?<>По <b>{number(max)}</b> {unit(max,'продаже','продажи','продаж')} у каждого лидера</>:
      !choice?<>Какой из этих скинов вы продали чаще всего?</>:
      double?<>Самая крупная продажа и ваш бестселлер {range?'за этот период':'года'}</>:
      <>{!correct&&choice!=='skip'&&'Вашим бестселлером оказался '}<b>{leader.skin.name}</b><br/>{number(max)} {label}</>
  }else if(personal){
    heading=options.length===1?'Кажется, у вас очень конкретные предпочтения':
      tied?leaders.length===2?'Сразу два любимчика!':'Сразу несколько любимчиков!':
      !choice?'У вас явно был любимчик':love?'Любовь с первой покупки':
      choice==='skip'?'Знакомьтесь, ваш фаворит года!':correct?'А вы хорошо друг друга знаете!':'А вот и нет!'
    description=!choice?<>Какой из этих скинов вы покупали чаще всего?</>:
      tied?<>По <b>{number(max)}</b> {unit(max,'покупке','покупки','покупок')} у каждого лидера</>:
      <>{!love&&!correct&&choice!=='skip'&&'Вашим фаворитом оказался '}<b>{leader.skin.name}</b><br/><Counter items value={max} start={0} duration={1150}/> {label} за год</>
  }else if(tied){
    heading=leaders.length===2?'Два лидера года':'Сразу несколько лидеров'
    description=<>Первое место разделили {leaders.length} {unit(leaders.length,'скин','скина','скинов')}</>
  }else if(choice){
    heading=correct?'Угадали!':'Главный скин года'
    description=<>Первое место у <b>{leader.skin.name}</b></>
  }
  return <>
    <div className="rw-copy">
      <small>{range??subtitle??(sales?'Ваши продажи':'Ваши покупки')}</small><h2>{heading}</h2>
      <p aria-live="polite">{description}</p>
      {choice&&outside&&<div className="rw-outsider" data-animate={pickedHere&&!reduced}><Render skin={outside}/><span><strong>{outside.name.replace('∣','|')}</strong>
        <small>Один из лидеров по числу покупателей</small></span></div>}
      {!choice&&<Button disabled={busy} onClick={()=>{pick(true);answer('skip')}}>Показать ответ</Button>}
    </div>
    {solo?<div className="rw-stack">
      {[0,1,2].map(i=><div key={i} aria-hidden={i!==2}><Render skin={leader.skin}/></div>)}
    </div>:<div className="rw-quiz" data-size={options.length} data-personal={personal} data-animate={(pickedHere||!!choice&&options.length<3)&&!reduced} data-interactive={!choice||undefined}>{options.map(({skin:s,count,label,note,explanation})=>{
      const key=s.id
      const arrow=explanation??(!love&&options.length>1?note:undefined)
      return <div key={key} className="rw-option" data-glint={!personal&&double&&choice&&count===max} data-picked={key===choice} data-win={choice?count===max:undefined}>
        <button type="button" style={choice?{cursor:'default'}:undefined} tabIndex={choice?-1:undefined} aria-disabled={!!choice||busy} className={choice?'rw-answer':'site-control site-control--quiet site-control--large'}
          onClick={()=>{if(!choice&&!busy){pick(true);answer(key)}}} aria-pressed={choice?undefined:false}>
          <Render skin={s}/>
          <span><strong>{s.name}</strong>
            {choice&&count!==undefined&&<small>{count===max?'Лидер · ':''}{choice===key?'Ваш выбор · ':''}{number(count)} {label??(sales?unit(count,'продажа','продажи','продаж'):unit(count,'покупка','покупки','покупок'))}</small>}
            {personal&&choice&&arrow&&<span className="rw-hand">
              <svg viewBox="0 0 48 22" aria-hidden="true"><path pathLength="1" d="M46 6 Q16 28 4 3 M3 14 L4 3 16 5"/></svg>
              <em>{arrow}</em></span>}
          </span>
        </button>
        {choice&&count!==undefined&&<i style={{width:`calc((100% - 2 * var(--site-space-12)) * ${count/max})`}}/>}
        {personal&&pickedHere&&correct&&key===choice&&!reduced&&<Success/>}
        {!personal&&choice&&arrow&&<div className="rw-note">
          <svg viewBox="0 0 45 24" aria-hidden="true"><path pathLength="1" d="M43 20 Q8 25 6 3 M1 13 L6 3 16 10"/></svg>
          <em>{arrow}</em></div>}
      </div>
    })}
    </div>}
  </>
}

export function PublicQuiz({busy,candidates,reach,choice,answer,reduced,phrase}:{
  busy?:boolean;candidates:Candidate[];reach:Candidate[];choice?:string;answer:(id:string)=>void;reduced:boolean;phrase?:string
}){
  const leaders=candidates.filter(o=>o.leader)
  const winner=leaders.length===1?leaders[0]:undefined
  const double=reach.length===1&&reach[0].id===winner?.id
  const outside=reach.find(o=>!candidates.some(c=>c.id===o.id))
  const options=candidates.map(item=>{
    const {id,count}=item
    const reaction=reach.length>1?'Лидер по числу покупателей':
      double?'Дважды первый. И по покупкам, и по числу покупателей':
      choice===id&&winner?'А вот по числу покупателей вы угадали!':
      phrase??'А у этого больше всего покупателей'
    return {skin:candidateSkin(item),count,explanation:reach.some(o=>o.id===id)?reaction:undefined}
  })
  return <Quiz busy={busy} personal={false} double={double} outside={outside?candidateSkin(outside):undefined}
    reduced={reduced} title={quiz.G01.title} subtitle="Год в Y.CS · 2026" options={options} choice={choice} answer={answer}/>
}
