import {publicLink} from './publicLink'
import {bestExample} from './LossExamples'
import {ExportContext,useReduced,type Transfer} from './motion'
import {useContext,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {useNotifications} from '../components/ui/notifications'
import {Button,Switch} from './Parts'
import {year} from './fixtures'
import type {Edition} from './access'
import {paint,records,titles,type Artwork,type RecordKey,type Style} from './artwork'

type DeckProps={next:(direction:number)=>Artwork;cycle:(direction:number)=>void;permitted:()=>boolean}
type Drag={id:number;x:number;y:number;width:number;direction:number;preview?:Promise<boolean>}

// Only the local multi-card picker has neighbours. The preview behind it is never exported.
export function Deck({next,cycle,permitted,children}:{children:ReactNode}&DeckProps){
  const drag=useRef<Drag>()
  const back=useRef<HTMLCanvasElement>(null)
  const reduced=useReduced()
  useLayoutEffect(()=>{
    const under=back.current!
    const front=under.nextElementSibling as HTMLCanvasElement
    function reset(){
      drag.current=undefined
      front.getAnimations().forEach(a=>a.cancel())
      front.style.transform=''
      under.hidden=true
      under.width=1080
    }
    window.addEventListener('youtrade:session-change',reset)
    window.addEventListener('youtrade:logout',reset)
    return ()=>{
      reset()
      window.removeEventListener('youtrade:session-change',reset)
      window.removeEventListener('youtrade:logout',reset)
    }
  },[])
  function release(){
    const under=back.current!
    const front=under.nextElementSibling as HTMLCanvasElement
    drag.current=undefined
    if(!front.style.transform)return
    const from=front.style.transform
    front.style.transform=''
    const snap=front.animate([{transform:from},{transform:'none'}],{duration:220,easing:'ease-out'})
    snap.onfinish=()=>{if(!drag.current)under.hidden=true}
  }
  return <div className="rw-deck" data-interactive
    onPointerDown={e=>{
      const front=back.current!.nextElementSibling as HTMLCanvasElement
      if(!e.isPrimary||e.button!==0||drag.current||front.ariaBusy!=='false'||!permitted())return
      front.getAnimations().forEach(a=>a.cancel())
      drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,width:front.offsetWidth,direction:0}
      e.currentTarget.setPointerCapture(e.pointerId)
    }}
    onPointerMove={e=>{
      const g=drag.current
      if(!g||g.id!==e.pointerId)return
      const dx=e.clientX-g.x,y=Math.abs(e.clientY-g.y)
      if(!g.direction&&y>9&&y>=Math.abs(dx)){release();return}
      if(!g.direction&&Math.abs(dx)<=Math.max(5,1.4*y))return
      const direction=-Math.sign(dx)
      if(!direction)return
      const under=back.current!
      if(g.direction!==direction){
        g.direction=direction
        if(reduced)return
        under.hidden=true
        const valid=()=>drag.current===g&&g.direction===direction&&permitted()
        g.preview=paint(under,next(direction),valid).then(()=>{
          if(!valid())return false
          under.hidden=false
          return true
        },()=>false)
      }
      if(reduced)return
      const tilt=Math.tanh(dx/g.width)
      const front=under.nextElementSibling as HTMLCanvasElement
      front.style.transform='translateX('+tilt*74+'%) rotate('+tilt*17+'deg)'
    }}
    onPointerCancel={release}
    onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)release()}}
    onPointerUp={async e=>{
      const g=drag.current
      if(!g||g.id!==e.pointerId)return
      const dx=g.x-e.clientX
      if(g.direction!==Math.sign(dx)||Math.abs(dx)<=45){release();return}
      g.id=-1
      const under=back.current!
      const front=under.nextElementSibling as HTMLCanvasElement
      if(!reduced&&await g.preview&&drag.current===g){
        const fly=front.animate([{transform:front.style.transform,opacity:1},
          {transform:'translateX('+(-g.direction*110)+'%) rotate('+(-g.direction*21)+'deg)',opacity:0}],
          {duration:245,easing:'cubic-bezier(.24,.62,.35,1)'})
        try{await fly.finished}catch{return}
        if(drag.current!==g||!permitted())return
        front.getContext('2d')!.drawImage(under,0,0)
      }
      if(drag.current!==g||!permitted())return
      drag.current=undefined
      under.hidden=true
      front.style.transform=''
      cycle(g.direction)
    }}>
    <canvas hidden aria-hidden="true" ref={back} width="1080" height="1920"/>
    {children}
  </div>
}

export function Preview({art,permitted,deck}:{deck?:Omit<DeckProps,'permitted'>;art:Artwork;permitted:()=>boolean}){
  const sensitive=useRef(false)
  const canvas=useRef<HTMLCanvasElement>(null)
  const register=useContext(ExportContext)
  const [transfer,setReady]=useState<Transfer>()
  const [failed,fail]=useState(false)
  const [attempt,retry]=useState(0)
  const ready=!!transfer
  const {error}=useNotifications()
  const {award,champion,wins,long,style,record,service,trading,calendar,five,prices,projection,qr}=art
  useLayoutEffect(()=>{
    const target=canvas.current!
    let cancelled=false
    fail(false)
    setReady(undefined)
    const valid=()=>!cancelled&&target.isConnected&&(style==='public'||permitted())
    let url:string|undefined
    if(sensitive.current&&!prices||!valid())target.width=1080
    sensitive.current=!!prices
    paint(target,{award,champion,wins,long,style,record,service,trading,calendar,five,prices,projection,qr},valid).then(async()=>{
      if(!valid())return
      const blob=await new Promise<Blob|null>(resolve=>target.toBlob(resolve,'image/png'))
      if(!valid())return
      if(!blob)throw Error('PNG')
      const file=new File([blob],'YCS-'+(projection?.year??year)+'-'+(record??style)+'.png',{type:blob.type})
      url=URL.createObjectURL(file)
      const payload={file,url,allowed:valid,period:projection?.period??award?.range}
      setReady(payload)
      register(payload)
    }).catch(()=>{
      if(!valid())return
      fail(true)
      error('Не удалось собрать открытку. Попробуйте ещё раз.')
    })
    const clear=()=>{cancelled=true;target.width=1080;register();setReady(undefined)}
    window.addEventListener('youtrade:session-change',clear)
    window.addEventListener('youtrade:logout',clear)
    return ()=>{
      window.removeEventListener('youtrade:session-change',clear)
      window.removeEventListener('youtrade:logout',clear)
      register()
      cancelled=true
      if(url)URL.revokeObjectURL(url)
    }
  },[award,champion,wins,long,style,record,service,trading,calendar,five,prices,projection,qr,permitted,error,attempt,register])
  function save(){
    if(!transfer?.allowed())return
    const link=document.createElement('a')
    link.download=transfer.file.name
    link.href=transfer.url
    link.click()
  }
  const card=<canvas className="rw-poster" data-stack={!!deck} ref={canvas} width="1080" height="1920"
      aria-label={award?award.title:record?records[record]:titles[style]} aria-busy={!ready}/>
  return <>
    {deck?<Deck {...deck} permitted={permitted}>{card}</Deck>:card}
    {failed?<Button onClick={()=>retry(n=>n+1)}>Повторить</Button>:<Button kind="accent" disabled={!ready} onClick={save}>Сохранить PNG</Button>}
  </>
}

function QrToggle({qr,stamp,toggle=false}:{qr:boolean;stamp:(enabled:boolean)=>void;toggle?:boolean}){
  return <Button pressed={qr} onClick={()=>stamp(!qr)}>{toggle?<><span className="rw-qr-knob" aria-hidden="true"/>QR-код</>:qr?'Без QR':'С QR'}</Button>
}

export function StoryPreview({art,permitted,community}:{art:Artwork;permitted:()=>boolean;community:boolean}){
  const [qr,stamp]=useState(false)
  return <>
    <Preview art={{...art,qr:community&&qr}} permitted={permitted}/>
    {community&&<div className="rw-postcard-actions"><PublicAddress/><QrToggle qr={qr} stamp={stamp}/></div>}
  </>
}

export function PurchasePreview({award,long,permitted}:{award:Edition['award'];long:boolean;permitted:()=>boolean}){
  return <Preview art={{award,long,style:'skin',record:award?.side==='sell'?'talon':'lore',calendar:false}} permitted={permitted}/>
}

export function Poster({long,data,shared,variant,canExport,withFive}:{withFive:boolean;long:boolean;data:Edition;shared:boolean;variant:string;canExport:()=>boolean}){
  const service=!shared&&data.serviced?data.service:undefined
  const trading=!shared&&data.sides.length?data.trading:undefined
  const available:Style[]=shared?['public']:!trading?['days']:['year']
  if(trading){
    if(data.records.length)available.push('skin')
    if(data.calendar||service)available.push('days')
  }
  const [qr,stamp]=useState(variant==='qr')
  const [showPrices,disclose]=useState(false)
  const [ranking]=useState(()=>withFive&&!shared?bestExample(variant):undefined)
  if(trading&&ranking?.rows.length===5)available.push('five')
  const preferred=variant==='buy'?'lore':variant==='sell'?'talon':undefined
  const [mode,pick]=useState(preferred?'skin':variant)
  const [choice,select]=useState<RecordKey|undefined>(preferred)
  const style=available.find(key=>key===mode)??available[0]
  const compact={year:'Мой год',skin:'Скин',days:'Дни',public:'Y.CS',five:'Пятёрка'}
  function artwork(style:Style,prices=false):Artwork{
    const record=style==='skin'?data.records.find(key=>key===choice)??data.records[0]:undefined
    return {qr,five:style==='five'?ranking:undefined,prices:style==='five'&&prices,award:record==='lore'?data.award:record==='talon'?data.sale:undefined,champion:shared?undefined:data.champion,wins:shared?undefined:data.quiz.max,long,style,record,service,trading:style==='days'&&!data.calendar?undefined:trading,calendar:shared?data.community.calendar:data.calendar}
  }
  const art=artwork(style,showPrices)
  const record=art.record
  const adjacent=(direction:number)=>available[(available.indexOf(style)+direction+available.length)%available.length]
  return <>
    <div className="rw-copy" data-interactive>
      <small>{shared?'Y.CS':'Ваша открытка'}</small><h2>{shared?'Год в Y.CS':'Ваш '+year+'‑й на память'}</h2>
      {available.length>1&&<Switch<Style> label="Оформление" options={available.map(k=>[k,k==='skin'&&!data.champion?'Рекорды года':titles[k],compact[k]])} value={style} choose={k=>{disclose(false);pick(k)}}/>}
      {data.records.length>1&&!shared&&<Switch<RecordKey> hidden={!record} label="Рекорд" value={record??data.records[0]} choose={select}
        options={data.records.map(k=>[k,k==='lore'?data.award!.title:k==='talon'?data.sale!.title:records[k],records[k].replace(' года','')])}/>}
      <div className="rw-print-options">
        {style==='five'&&<Button kind="quiet" pressed={showPrices} onClick={()=>disclose(v=>!v)}>{showPrices?'Скрыть прибыль':'Показать прибыль'}</Button>}
        <QrToggle qr={qr} stamp={stamp} toggle/>
      </div>
      {shared&&<p>Откройте Y.CS и подберите скин по своим условиям</p>}
    </div>
    <Preview art={art} permitted={canExport} deck={available.length>1?{
      next:direction=>artwork(adjacent(direction)),cycle:direction=>{disclose(false);pick(adjacent(direction))},
    }:undefined}/>
  </>
}

export function PublicAddress(){
  const [copied,set]=useState(false)
  const {error}=useNotifications()
  async function copy(){
    try{await navigator.clipboard.writeText(publicLink);set(true)}
    catch{error('Разрешите копирование в браузере и попробуйте ещё раз.')}
  }
  return <Button onClick={copy}>{copied?'Ссылка скопирована':'Скопировать ссылку'}</Button>
}
