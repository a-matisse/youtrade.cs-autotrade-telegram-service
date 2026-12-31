import {useLayoutEffect,useRef,useState,type PointerEvent} from 'react'
import {useMotion} from './motion'
import {smooth,ramp} from './sequence'
import type {Category} from './common'
import {sequence,type Pattern} from './silhouette'
import {accept, fits, nearest, arrange, size, turn, type Place} from './packing'
import {Button,Render} from './Parts'
import type {Skin} from './model'

const rect=(p:Place)=>({left:p.x/size*100+'%',top:p.y/size*100+'%',width:p.w/size*100+'%',height:p.h/size*100+'%'})
type Gesture={pointer:number;startX:number;startY:number;dx:number;dy:number;original:Place;dragging:boolean}
function sprite(p:Place){
  const swapped=p.angle%180!==0
  return {width:(swapped?p.h/p.w:1)*100+'%',height:(swapped?p.w/p.h:1)*100+'%',transform:'rotate('+p.angle+'deg)'}
}
const directions:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
const symbols:Record<string,string>={
  PISTOL:'M2 7h20v4H11l-2 8H5l2-8H2Z',GLOVES:'M7 20 2 12q-1-3 2-2l3 3V5q1-3 3 0v5-7q1-2 3 0v7-6q1-2 3 0v7-4q2-2 3 0v8l-2 5Z',
  SNIPER:'M1 11h22M3 10v5l5-4m2-4h6m-3 0v4m-2 0 2 6',
  RIFLE:'M1 8h15v2h7M2 8v6l6-4v6m3-6q0 5 4 7',
  KNIFE:'M2 16q13 1 20-12L8 11l-3-2 4 8-4-2-3 3Z',
}

// The 6×6 patterns use two long pieces, two medium pieces and optionally a square.
// Catalog crops can change independently of a category's place on the board.
function layout(items:(Skin&{kind:Category})[]){
  if(items.length<4)return arrange(items)
  const priority:Record<Category,number>={SNIPER:0,RIFLE:1,KNIFE:2,PISTOL:3,GLOVES:4}
  const order=items.map(s=>s.kind).sort((a,b)=>priority[a]-priority[b])
  return arrange(items.map(({id,kind})=>{
    const rank=order.indexOf(kind)
    const box:[number,number]=rank<2?[3,1]:rank<4?[3,2]:[2,2]
    return {id,box}
  }))
}

function matchLine(count:number,total:number){
  if(!count)return 'У вас получился свой набор'
  if(count===1)return 'А один из них вы тоже покупали'
  if(count===total)return (['','','','Три из трёх','Четыре из четырёх','Пять из пяти'][total])+'. Вот это совпадение!'
  return 'Похоже, ваши вкусы совпали с другими трейдерами. На '+count+' из '+total
}

export function Backpack({items,matches,detail,hold,pricedOnly,classifiedOnly,delay}:{classifiedOnly?:boolean;pricedOnly:boolean;delay:number;items:(Skin&{kind:Category})[];matches?:string[];detail:(s:Skin)=>void;hold:(v:boolean)=>void}){
  const [list,setList]=useState(()=>layout(items))
  const [marks,mark]=useState<Pattern>({})
  const [burst,flash]=useState(0)
  const hint=useRef<HTMLDivElement>(null)
  useMotion(delay+960,ms=>{
    const last=board.current!.querySelector<HTMLElement>('.rw-slot:last-of-type')!
    const progress=smooth(ramp(ms,delay,570))
    last.style.rotate=(progress-1)*90+'deg'
    last.style.scale=String(.65+.35*progress)
    last.style.opacity=String(Math.min(1,progress*3))
    last.style.pointerEvents=progress<1?'none':''
    hint.current!.style.opacity=String(smooth(ramp(ms,delay+580,360)))
  })
  function place(p:Place){
    if(!fits(list,p))return
    const next=accept(list,p)
    setList(next)
    if(list.some((v,i)=>v.x!==next[i].x||v.y!==next[i].y||v.w!==next[i].w)){
      const state=sequence(marks,next)
      if(state!==marks&&state.effect)flash(v=>v+1)
      mark(state===marks&&marks.effect?{...marks,effect:undefined}:state)
    }
  }
  const [selected,select]=useState(list[0].id)
  const [preview,setPreview]=useState<Place>()
  const [hover,setHover]=useState<string>()
  const [message,say]=useState('')
  const gesture=useRef<Gesture>()
  const tap=useRef<string>()
  const board=useRef<HTMLDivElement>(null)
  // A synthesized click can be suppressed after a touch drag or land on the
  // new dialog backdrop. Consume the tap once, while its slot still owns it.
  useLayoutEffect(()=>{
    const grid=board.current!
    const open=(event:TouchEvent)=>{
      if(!tap.current||event.touches.length||!(event.target instanceof HTMLButtonElement))return
      event.preventDefault()
      event.target.click()
    }
    grid.addEventListener('touchend',open,{passive:false})
    return ()=>grid.removeEventListener('touchend',open)
  },[])
  const active=list.find(p=>p.id===selected)!
  const item=items.find(s=>s.id===selected)!
  const visible=items.find(s=>s.id===hover)??item
  function cancel(){
    gesture.current=undefined
    setPreview(undefined)
    hold(false)
  }
  function finish(p:Place){
    place(p)
    say(fits(list,p)?'Предмет перемещён':'Место недоступно. Предмет остался на месте')
    cancel()
  }
  function rotate(dir:number){
    const target=turn(preview??active,dir)
    if(preview){setPreview(target);return}
    const free=nearest(list,target)
    if(free)place(free)
    say(!free?'Нет места для поворота':fits(list,target)?'Предмет повёрнут':'Поворот на ближайшем свободном месте')
  }
  function coords(e:PointerEvent){
    const r=board.current!.getBoundingClientRect()
    return [(e.clientX-r.left)/r.width*size,(e.clientY-r.top)/r.height*size]
  }
  function destination(e:PointerEvent,g:Gesture){
    const [x,y]=coords(e)
    const p=preview??g.original
    if(x<0||x>=size||y<0||y>=size)return {...p,x:-1,y:-1}
    return {...p,x:Math.round(x-g.dx*p.w),y:Math.round(y-g.dy*p.h)}
  }
  return <section className="rw-bag" onTouchStart={e=>e.stopPropagation()} onKeyDown={e=>{
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(e.code==='KeyQ'||e.code==='KeyE')rotate(e.code==='KeyQ'?-1:1)
    else if(preview&&e.key==='Escape'){cancel();say('Перенос отменён')}
    else if(preview&&directions[e.key]){
      const [dx,dy]=directions[e.key]
      setPreview({...preview,x:Math.min(size-1,Math.max(0,preview.x+dx)),y:Math.min(size-1,Math.max(0,preview.y+dy))})
    }else if(preview&&e.key==='Enter')finish(preview)
    else return
    e.preventDefault()
    e.stopPropagation()
  }}>
    <div className="rw-pack">
    <div ref={board} className="rw-grid" role="group" aria-label="Инвентарь 6 на 6"
      onPointerDown={e=>{
        if(!e.isPrimary||e.button!==0||gesture.current)return
        tap.current=undefined
        const [x,y]=coords(e)
        if(preview){
          finish({...preview,x:Math.floor(x),y:Math.floor(y)})
          e.preventDefault()
          return
        }
        const p=list.find(t=>t.x<=x&&t.x+t.w>x&&t.y<=y&&t.y+t.h>y)
        if(!p||board.current!.querySelectorAll<HTMLElement>('.rw-slot')[list.indexOf(p)].style.pointerEvents==='none')return
        select(p.id);setHover(undefined);say('')
        const origin=e.target as HTMLElement
        origin.focus({preventScroll:true})
        origin.setPointerCapture(e.pointerId)
        gesture.current={original:p,pointer:e.pointerId,startX:e.clientX,startY:e.clientY,dx:(x-p.x)/p.w,dy:(y-p.y)/p.h,dragging:false}
        hold(true)
      }}
      onPointerMove={e=>{
        const g=gesture.current
        if(!g||e.pointerId!==g.pointer)return
        if(!g.dragging&&Math.hypot(g.startX-e.clientX,g.startY-e.clientY)<7)return
        g.dragging=true
        setPreview(destination(e,g))
      }}
      onPointerUp={e=>{
        const g=gesture.current
        if(!g||e.pointerId!==g.pointer)return
        if(g.dragging)finish(destination(e,g))
        else {tap.current=g.original.id;cancel()}
      }}
      onPointerCancel={()=>{cancel();say('Перенос отменён')}} onLostPointerCapture={()=>{if(gesture.current)cancel()}}>
      {list.map((p,i)=>{
        const s=items[i]
        return <button key={p.id} aria-label={s.category+' · '+s.name} aria-pressed={p.id===selected}
          className="rw-slot" data-moving={preview?.id===p.id} style={rect(p)} data-angle={p.angle}
          onMouseEnter={()=>{if(!gesture.current&&!preview)setHover(p.id)}} onMouseLeave={()=>setHover(undefined)}
          onFocus={()=>{if(!preview){select(p.id);setHover(undefined)}}}
          onClick={e=>{if((e.detail===0||tap.current===s.id)&&!preview){tap.current=undefined;select(p.id);detail(s)}}}>
          <span style={sprite(p)}><Render skin={s}/></span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={symbols[s.kind]}/></svg>
          {matches?.includes(p.id)&&<small>Покупали</small>}
        </button>
      })}
      {preview&&<span className="rw-target" aria-hidden="true" style={rect(preview)} data-valid={fits(list,preview)}><span style={sprite(preview)}><Render skin={item}/></span></span>}
      {marks.effect&&<b key={burst} role="status" className="rw-shape" onAnimationEnd={()=>mark(current=>({...current,effect:undefined}))}>{marks.effect==='bell'?'Динь!':marks.effect}</b>}
    </div>
    <div className="rw-bag-caption">
    <div ref={hint} className="rw-bag-hint" hidden={!!preview||!!message}>
      <span>Перетаскивайте предметы · Q / E — повернуть · Нажмите, чтобы рассмотреть</span>
      <span>Перетащите предмет или коснитесь его, чтобы рассмотреть</span>
    </div>
    <div role="status">{preview?'Выберите верхнюю левую клетку · Стрелки и Enter':message}</div>
    </div>
    </div>
    <div className="rw-copy">
      <h2>Вот что вы собрали <em>за этот год</em></h2>
      <p>Самые дорогие покупки трейдеров Y.CS {pricedOnly?'с известной ценой ':''}{classifiedOnly?'среди предметов с известной категорией':'в каждой категории'}</p>
      {matches&&<p className="rw-taste">{matchLine(matches.length,items.length)}</p>}
      <div className="rw-selected" aria-live="polite"><small>{visible.category}</small><strong>{visible.name}</strong></div>
      <div className="rw-tools">
        <Button kind="solid" disabled={!!preview} onClick={()=>detail(item)}>Подробнее</Button>
        <Button onClick={()=>{if(preview)cancel();else{hold(true);setPreview(active)}}}>{preview?'Отменить':'Переместить'}</Button>
        <Button onClick={()=>rotate(-1)}>Поворот влево<span> · Q</span></Button>
        <Button onClick={()=>rotate(1)}>Поворот вправо<span> · E</span></Button>
        <Button onClick={()=>{cancel();mark({});select(items[0].id);setHover(undefined);setList(layout(items));say('Исходная раскладка')}}>Разложить заново</Button>
      </div>
    </div>
  </section>
}
