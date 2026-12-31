import {winterArt} from './winterArt'
import {localPortrait} from './fixtures'
import {useLayoutEffect, useState, useRef, type ReactNode} from 'react'
import {useMotion} from './motion'
import icons from '../../../shared/site/icons.svg?no-inline'
import {OperationImage} from '../components/auth/AuthOperationCard'
import '../components/auth/AuthOperationPreview.css'
import {money, number, type Side, type Skin} from './model'

export function Button({slot,children,onClick,kind='quiet',disabled,icon,label,pressed}:{
  slot?:string; children?: ReactNode; onClick:()=>void; kind?:string; disabled?:boolean; icon?:string; label?:string; pressed?:boolean
}) {
  return <button type="button" data-control={slot} className={'site-control site-control--large site-control--'+kind+(icon?' site-control--icon':'')}
    aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
    {icon && <svg aria-hidden="true"><use href={icons+'#'+icon}/></svg>}{children}
  </button>
}

export function Switch<T extends string>({label,options,value,choose,live,hidden}:{
  live?:boolean;hidden?:boolean;
  label:string;options:[T,string,string?][];value:T;choose:(v:T)=>void
}){
  return <div className="rw-switch" hidden={hidden} data-direction={live?value:undefined} data-interactive={live?undefined:true} role="group" aria-label={label}>{options.map(([id,title,short])=>
    <Button key={id} kind={value===id?'solid':'quiet'} pressed={value===id} onClick={()=>choose(id)} label={short?title:undefined}>{short?<><span>{title}</span><span>{short}</span></>:title}</Button>)}</div>
}

export function SideSwitch({sides,value,choose}:{sides:Side[];value:Side;choose:(s:Side)=>void}){
  if(sides.length<2)return null
  return <Switch<Side> live label="Сторона сделки" value={value} choose={choose}
    options={sides.map(s=>[s,s==='buy'?'Покупки':'Продажи'])}/>
}

export function Render({skin:original}:{skin:Skin}){
  const [failed,setFailed]=useState<{url:string;again:boolean}>()
  const skin=failed?.url!==original.url?original:failed.again?winterArt(original.name,original.id):localPortrait(original)
  const [bw,bh]=skin.box??[1,1]
  const [w,h,x,y]=skin.image??[bw,bh,0,0]
  const size=(n:number)=>'min('+92*n/bw+'cqw,'+92*n/bh+'cqh)'
  const style={
    '--bitmap-width':size(w),'--bitmap-height':size(h),
    '--bitmap-centre':50*(w-bw-2*x)/w+'% '+50*(h-bh-2*y)/h+'%',
  } as React.CSSProperties
  return <span className="rw-render" onErrorCapture={()=>{if(!skin.illustration)setFailed({url:original.url,again:skin!==original})}} style={style} data-item={skin.id} role="img" aria-label={skin.name}>
    <OperationImage key={skin.url} url={skin.url}/>
    <span className="rw-missing">Изображение недоступно</span>
  </span>
}

export function ItemDetail({skin,value,children}:{skin:Skin;value:string;children:ReactNode}){
  return <section className="rw-item-detail">
    <Render skin={skin}/><h3>{skin.name}</h3><strong>{value}</strong>{children}
  </section>
}

export function Portrait({skin,mark,caption,overlay}:{skin:Skin;mark:string;caption?:ReactNode;overlay?:ReactNode}){
  return <figure className="rw-portrait">
    <div className="rw-art"><div className="rw-orbit" aria-hidden="true"><b>{mark}</b><i/><i/></div>
    <Render skin={skin}/>{overlay}</div>
    <figcaption><strong>{skin.name}</strong>{caption}</figcaption>
  </figure>
}

export function Modal({children,close,label,detail=false}:{children:ReactNode;close:()=>void;label:string;detail?:boolean}){
  const ref=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const node=ref.current!
    const previous=document.activeElement instanceof HTMLElement?document.activeElement:null
    const origin={left:window.scrollX,top:window.scrollY,behavior:'instant' as const}
    node.showModal()
    window.scrollTo(origin)
    node.querySelector<HTMLElement>('.rw-scene')?.focus({preventScroll:true})
    return ()=>{
      node.close()
      previous?.focus({preventScroll:true})
      window.scrollTo(origin)
    }
  },[])
  return <dialog ref={ref} className={'rw site-control-surface--dark '+(detail?'rw-detail':'rw-modal')}
    aria-label={label} onCancel={e=>{e.preventDefault();e.stopPropagation();close()}} onClick={e=>{
      if(e.target===ref.current && detail)close()
    }}>{children}</dialog>
}

type CountProps={value:number;from?:number;start:number;duration:number;items?:boolean;fixed?:boolean}
export function Counter({value,start,duration,items=false,from=0,fixed=false}:CountProps){
  const ref=useRef<HTMLSpanElement>(null)
  const format=(n:number)=>items?number(n):(n<0?'−':'')+money(Math.abs(n),fixed)
  useMotion(start+duration,ms=>{
    const progress=Math.max(0,Math.min(1,(ms-start)/duration))
    const amount=items?Math.floor(value*progress**1.7):
      Math.round(from*100+(value-from)*100*(1-(1-progress)**3))/100
    const label=format(progress===1?value:amount)
    if(ref.current&&ref.current.textContent!==label)ref.current.textContent=label
  })
  const content=<span ref={ref}>{format(value)}</span>
  return items?content:<strong className="rw-amount">{content}</strong>
}

export function Success(){
  return <div aria-hidden="true" className="rw-burst">
    {Array.from({length:32},(_,i)=><i key={i} style={{rotate:i*137.5+'deg',height:(24+i%5*6)+'%'}}/>)}
  </div>
}
