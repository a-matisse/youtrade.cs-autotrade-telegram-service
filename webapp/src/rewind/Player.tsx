import {arrive,depart,type Departure} from './handoff'
import icons from '../../../shared/site/icons.svg?no-inline'
import {logo} from './Brand'
import {useNotifications} from '../components/ui/notifications'
import {Component,useCallback,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {SiteNotifications} from '../components/ui/SiteNotifications'
import {Button,Modal} from './Parts'
import {ExportContext,SceneTime,Timeline,useReduced,type Transfer} from './motion'
import './player.css'

type Detail={period?:string;title:string;body:ReactNode}
export type Playback={
  paused:boolean; ms:number; reduced:boolean; repeat:()=>void; next:()=>void
  show:(detail:Detail)=>void; hold:(v:boolean)=>void
  previous?:string
  extend:(ms:number)=>void
  choice?:string; answer:(value:string)=>void
}
export type Slide={
  id:string; invitation?:boolean; cues?:number[]; lights?:(ms:number)=>number; endAt?:number; intro?:number; settle?:number; detail?:Detail; manual?:boolean; timed?:boolean; quiz?:boolean; pendingRoute?:boolean
  response?:{value?:string;save:(v:string)=>void}; replay?:boolean; replayAfter?:number; render:(state:Playback)=>ReactNode
}
type Props={
  slides:Slide[]; index:number; go:(index:number)=>void; close:()=>void
  community?:()=>void; title:string; label:string; period:string; example?:boolean; decoration?:ReactNode; alternate?:ReactNode; still?:boolean; postcards?:Detail
}
const duration=14500

export function SceneRetry({retry,next}:{retry:()=>void;next:()=>void}){
  const {error}=useNotifications()
  useEffect(()=>error('Можно попробовать ещё раз или продолжить просмотр','Не удалось загрузить экран'),[error])
  return <div className="rw-copy" data-interactive>
    <h2>Этот экран пока недоступен</h2>
    <Button kind="accent" onClick={retry}>Попробовать ещё раз</Button>
    <Button onClick={next}>Продолжить просмотр</Button>
  </div>
}

class SceneBoundary extends Component<{children:ReactNode;failed:()=>void}>{
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.failed()}
  render(){return this.state.failed?null:this.props.children}
}

function Scene({render,time}:{render:Slide['render'];time:Playback}){
  return render(time)
}

export function Player(props:Props){
  if(!props.slides.length)return null
  const index=props.slides[props.index]?props.index:0
  return <Modal label={props.title} close={props.close}>
    <SiteNotifications><Reader {...props} index={index}/></SiteNotifications>
  </Modal>
}

function Reader({community,slides,index,go,close,title,label,period,example,decoration,alternate,still,postcards}:Props){
  const {id}=slides[index]
  const [broken,fail]=useState(false)
  const slide:Slide=broken?{id,manual:true,render:t=><SceneRetry retry={()=>{fail(false);t.repeat()}} next={t.next}/>}
    :slides[index]
  const previous=useRef<string>()
  const departure=useRef<Departure>()
  const [paused,pause]=useState(false)
  const [inspectStill,freeze]=useState(false)
  const [held,hold]=useState(false)
  const [touching,touch]=useState(false)
  const [hovered,hover]=useState(false)
  const [focused,focusWithin]=useState(false)
  // Reading can wait. An entrance, including a Reader projection, keeps its full clock.
  const settle=slide.settle??({L13:1700,L03:3500,L02:2320,G13:2301,L07:3100,L08g:0} as Record<string,number>)[id]??(slide.timed?9000:0)
  const [detail,show]=useState<Detail>()
  const [transfer,register]=useState<Transfer>()
  const [play,setPlay]=useState(0)
  const [elapsed,setElapsed]=useState(0)
  const [hidden,hide]=useState(document.hidden)
  const [answers,answer]=useState<Record<string,string|undefined>>({})
  const reduced=useReduced()||!!still
  const stopped=paused||held||touching||(id!=='L10'&&(hovered||focused)&&elapsed>=settle&&!slide.endAt&&!slide.intro)||!!detail||hidden
  const last=index===slides.length-1
  const choice=slide.response?.value??answers[id]
  const start=useRef<{x:number;y:number}>()
  const frame=useRef<HTMLDivElement>(null)
  const focus=useRef<HTMLDivElement>(null)
  const progress=useRef<HTMLElement>(null)
  const clock=useRef(0)
  const stage=useRef<HTMLDivElement>(null)
  const [timeline]=useState(()=>new Timeline(()=>fail(true)))
  const auto=!last&&!slide.manual&&!reduced
  const finish=last&&!!community
  const canPause=id==='L10'||id==='G06'||!!slide.endAt||!slide.manual||!!slide.intro
  const finished=!!(slide.intro||slide.endAt)&&(elapsed>=(slide.endAt??slide.intro!)||inspectStill)
  const resume=()=>{if(paused&&inspectStill){freeze(false);clock.current=Math.min(limit-1,5000)}pause(v=>!v)}
  const [extra,extendTo]=useState(0)
  const limit=slide.endAt??slide.intro??Math.max(duration,extra)
  const anchor=useRef({at:0,ratio:0})
  const fraction=useCallback((ms:number)=>{
    const {at,ratio}=anchor.current
    return Math.min(1,ratio+(1-ratio)*(ms-at)/Math.max(1,limit-at))
  },[limit])
  function addTime(ms:number){
    if(clock.current+ms<=limit)return
    anchor.current={at:clock.current,ratio:fraction(clock.current)}
    extendTo(clock.current+ms)
  }
  const canReplay=(slide.replay&&(!slide.replayAfter||elapsed>=slide.replayAfter||inspectStill)||inspectStill&&slide.endAt!==undefined)&&!reduced
  const running=!inspectStill&&!stopped&&!reduced&&(auto||slide.timed)&&(!slide.intro||elapsed<limit)
  const lastIntroAction=useRef(-Infinity)
  const advance=useRef<()=>void>(()=>{})
  function reset(){
    clock.current=timeline.ms=0
    anchor.current={at:0,ratio:0}
    extendTo(0)
    setElapsed(0)
    hover(false)
    focusWithin(false)
    hold(false)
    touch(false)
    start.current=undefined
  }
  function repeat(){departure.current=undefined;previous.current=undefined;lastIntroAction.current=-Infinity;freeze(false);reset();setPlay(p=>p+1);pause(false)}
  function respond(value:string){
    if(choice)return
    freeze(false)
    if(slide.quiz)focus.current?.focus({preventScroll:true})
    if(slide.response)slide.response.save(value)
    else answer(prev=>({...prev,[id]:value}))
    reset()
  }
  function step(delta:number){
    if(delta>0&&performance.now()-lastIntroAction.current<300)return
    if(delta>0&&slide.invitation)lastIntroAction.current=performance.now()
    if(delta>0&&slide.intro){
      lastIntroAction.current=performance.now()
      if(!reduced&&!inspectStill&&clock.current<limit){
        clock.current=limit
        timeline.render(limit)
        setElapsed(limit)
        return
      }
    }
    if(delta<0)lastIntroAction.current=-Infinity
    if(delta>0&&slide.quiz&&!choice){respond('skip');return}
    if(delta>0&&last){
      if(id!=='L10')close()
      return
    }
    if(index+delta<0)return
    departure.current=!reduced&&stage.current?depart(stage.current,id,delta<0):undefined
    previous.current=id
    fail(false)
    reset()
    const target=slides[index+delta]
    // The account rail is interactive throughout the scene, including a return from postcards.
    const settled=target.id!=='L08g'&&target.id!=='L10'&&(delta<0||paused&&!target.endAt)
    if(settled)timeline.ms=duration
    freeze(settled)
    go(index+delta)
  }
  useLayoutEffect(()=>{advance.current=()=>step(1)})
  useEffect(()=>{
    const update=()=>{hide(document.hidden);touch(false);start.current=undefined}
    const release=()=>touch(false)
    document.addEventListener('visibilitychange',update)
    window.addEventListener('pointerup',release)
    window.addEventListener('pointercancel',release)
    window.addEventListener('blur',release)
    return ()=>{
      document.removeEventListener('visibilitychange',update)
      window.removeEventListener('pointerup',release)
      window.removeEventListener('pointercancel',release)
      window.removeEventListener('blur',release)
    }
  },[])
  useLayoutEffect(()=>{
    focus.current?.focus({preventScroll:true})
    if(frame.current)frame.current.scrollTop=0
  },[id,play])
  useLayoutEffect(()=>{
    const from=departure.current
    departure.current=undefined
    if(!reduced&&stage.current&&from&&!inspectStill)return arrive(stage.current,id,from,timeline)
  },[id,play,reduced,timeline,inspectStill])
  const stillFrame=reduced||inspectStill
  const state=useRef(slide)
  useLayoutEffect(()=>{
    state.current=slide
    if(stage.current){
      if(slide.timed)stage.current.dataset.clock=String(Math.floor(stillFrame?duration:clock.current))
      else delete stage.current.dataset.clock
    }
    timeline.render(stillFrame?duration:clock.current)
    const lights=stage.current?.querySelector<HTMLElement>('.rw-lights')
    if(lights)lights.style.opacity=slide.lights?String(slide.lights(timeline.ms)):''
  })
  useLayoutEffect(()=>{
    if(!running||clock.current>=limit)return
    const node=stage.current!
    const lights=node.querySelector<HTMLElement>('.rw-lights')
    const cues=[...(state.current.cues??[]),settle,limit].sort((a,b)=>a-b)
    let previous=performance.now()
    let request:number
    function tick(now:number){
      if(document.hidden){previous=now;request=requestAnimationFrame(tick);return}
      const before=clock.current
      const ms=clock.current=Math.min(limit,before+Math.max(0,now-previous))
      previous=Math.max(previous,now)
      if(auto&&progress.current)progress.current.style.transform='scaleX('+fraction(ms)+')'
      const scene=state.current
      timeline.render(ms)
      if(scene.timed)node.dataset.clock=String(Math.floor(ms))
      if(lights&&scene.lights)lights.style.opacity=String(scene.lights(ms))
      if(cues.some(c=>before<c&&ms>=c))setElapsed(ms)
      if(ms<limit)request=requestAnimationFrame(tick)
      else if(auto)advance.current()
    }
    request=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(request)
  },[running,id,play,choice,auto,limit,timeline,fraction,settle])

  return <div className="rw-stage" data-previous={previous.current} ref={stage} data-scene={id} data-paused={stopped} data-still={reduced||inspectStill}
    onKeyDown={e=>{
      if(detail||slide.invitation||e.defaultPrevented)return
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();if(e.repeat)return;step(e.key==='ArrowRight'?1:-1)}
      if(!reduced&&canPause&&!finished&&e.code==='Space'&&e.target===focus.current){e.preventDefault();resume()}
    }}>
    {decoration}
    <header className="rw-head">
      <b className="rw-brand"><img src={logo} alt="Y.CS" width="52" height="28"/></b><small>{title}</small><span aria-hidden="true"/>{alternate}{postcards&&<Button onClick={()=>show(postcards)}>Открытки</Button>}
      <Button label="Закрыть" icon="close" onClick={close}/>
    </header>
    <div className="rw-progress" aria-hidden="true">{!slide.pendingRoute&&slides.map((s,i)=>
      <i key={s.id} data-current={i===index} data-complete={i<index}>
        {i===index&&auto&&<b ref={progress} style={{transform:'scaleX('+fraction(clock.current)+')'}}/>}
      </i>)}</div>
    <div ref={frame} className="rw-frame" onPointerDown={()=>{
        // A gesture in the new scene is a deliberate action, not a double tap on Next.
        if(!slide.intro)lastIntroAction.current=-Infinity
        touch(true)
      }}
      onFocus={e=>focusWithin(!!e.target.closest('[data-interactive]')&&(id!=='L08g'||e.target.matches(':focus-visible')))}
      onBlur={()=>focusWithin(false)}
      onPointerOver={e=>{if(e.pointerType==='mouse')hover(!!(e.target as Element).closest('[data-interactive]'))}}
      onPointerLeave={()=>hover(false)}
      onTouchCancel={()=>{start.current=undefined}}
      onTouchStart={e=>{
        start.current=!slide.invitation&&e.touches.length===1&&!(e.target as Element).closest('button,[data-interactive]')?{x:e.touches[0].clientX,y:e.touches[0].clientY}:undefined
      }} onTouchEnd={e=>{
        if(!start.current)return
        const dx=e.changedTouches[0].clientX-start.current.x
        const dy=e.changedTouches[0].clientY-start.current.y
        if(Math.abs(dx)>Math.max(75,Math.abs(dy)*1.4)&&!held)step(dx<0?1:-1)
        start.current=undefined
      }}>
      <div ref={focus} key={play} className="rw-scene" tabIndex={-1} aria-label={label}>
        <ExportContext.Provider value={register}><SceneTime.Provider key={['L08c','L18'].includes(id)?'speed':id} value={timeline}>
          <SceneBoundary key={broken?1:0} failed={()=>fail(true)}><Scene render={slide.render} time={{previous:previous.current,extend:addTime,paused:paused||hidden||held,ms:reduced||inspectStill?duration:elapsed,repeat,reduced:reduced||inspectStill,show,hold,next:()=>step(1),choice,answer:respond}}/></SceneBoundary>
        </SceneTime.Provider></ExportContext.Provider>
      </div>
    </div>
    <footer className="rw-footer" data-finish={finish}>
      <strong>{index+1}{!slide.pendingRoute&&' / '+slides.length}</strong>
      <Button slot="details" label={slide.detail?.title} disabled={!slide.detail||id==='L09'&&!transfer} onClick={()=>{if(id!=='L09'||transfer?.allowed())show(slide.detail)}}><svg aria-hidden="true"><use href={icons+'#info'}/></svg><span>{slide.detail?.title}</span></Button>
      <Button slot="replay" disabled={!canReplay} label="Повторить" onClick={repeat}><svg aria-hidden="true"><use href={icons+'#replay'}/></svg><span>Повторить</span></Button>
      <small>{id==='L09'?transfer?.period??period:period}</small>
      {!slide.invitation&&<div className="rw-nav">
        <Button slot="back" icon="chevron-down" label="Назад" disabled={!index} onClick={()=>step(-1)}/>
        <Button slot="pause" disabled={reduced||!canPause||finished} icon={paused?'play':'pause'} label={paused?'Продолжить':'Пауза'} onClick={resume}/>
        {last&&(!slide.quiz||choice)?<><Button slot="close" onClick={close}>Завершить</Button>{community&&<Button kind="solid" onClick={community}>Год в Y.CS</Button>}</>:<Button slot="next" icon="chevron-down" label="Далее" onClick={()=>step(1)}/>}
      </div>}
    </footer>
    {detail&&<Modal label={detail.title} detail close={()=>show(undefined)}>
      <article><header><h2>{detail.title}</h2><Button icon="close" label="Закрыть детали" onClick={()=>show(undefined)}/></header>
        {id==='L09'&&!postcards&&detail.title!=='Ваша открытка'&&transfer?.allowed()&&<img className="rw-poster" src={transfer.url} alt="Файл отправки"/>}
        {detail.body}<small>{example&&'Демонстрационные данные · '}{detail.period??transfer?.period??period}</small>
      </article>
    </Modal>}
  </div>
}
