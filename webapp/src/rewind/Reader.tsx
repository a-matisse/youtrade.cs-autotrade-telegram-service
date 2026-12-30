import {useCallback,useEffect,useRef,useState} from 'react'
import {ApiError} from '../api/client'
import {Button} from './Parts'
import {answerCounts,revealOutcomes} from './projection'
import {readPictures} from './catalog'
import {Story} from './Story'
import type {Slide} from './Player'
import {CommonStory} from './CommonStory'
import {readCommon,readStory,type Stories} from './bridge'

export function Reader({api,close,login,guest=false,gift,community,alternate}:{
  gift?:Slide;community?:()=>void;alternate?:React.ReactNode;guest?:boolean;api:Stories;close:()=>void;login:()=>void}){
  const [current,set]=useState<Awaited<ReturnType<typeof readStory|typeof readCommon>>>()
  const [status,fail]=useState(0)
  const version=useRef(0)
  const retried=useRef(false)
  const open=useCallback(async function load(){
    const request=++version.current
    set(undefined)
    fail(0)
    try{
      const result=await (guest?readCommon:readStory)(api)
      if(request===version.current)set(result)
    }catch(e){
      if(request!==version.current)return
      const code=e instanceof ApiError?e.status:503
      if(code===409&&!retried.current){retried.current=true;return load()}
      fail(code)
    }
  },[api,guest])
  useEffect(()=>{
    void open()
    const reset=()=>{version.current++;set(undefined);fail(401)}
    window.addEventListener('youtrade:session-change',reset)
    window.addEventListener('pagehide',reset)
    window.addEventListener('youtrade:logout',reset)
    const cancel=()=>{version.current++}
    return ()=>{
      cancel()
      window.removeEventListener('youtrade:session-change',reset)
      window.removeEventListener('pagehide',reset)
      window.removeEventListener('youtrade:logout',reset)
    }
  },[open])
  async function action(kind:string,choice:number|null){
    const request=version.current
    try{
      const body=await api.action(current!.view,kind,choice)
      if(request!==version.current)throw new Error()
      if(!current||'community' in current)return body
      const s=current.data.scenes.find(x=>x.id===kind)
      if(s?.id==='L04'||s?.id==='L08f'){
        const counts=answerCounts(body,kind,choice,s.slots)
        if(!counts||!s.quiz&&choice!==null||s.slots.length>3&&new Set(counts).size!==1)throw new Error()
        const detail=body as {outcomes?:unknown;model?:unknown;sameAsL04?:unknown;firstIndex?:number;accent?:{kind?:string}}
        return {counts,scenes:revealOutcomes(current!.data.scenes,detail.outcomes,await readPictures(body,current.pictures,kind)),linked:kind==='L04'&&Array.isArray(detail.sameAsL04)?detail.sameAsL04:[],model:detail.model,first:detail.firstIndex,double:detail.accent?.kind==='DOUBLE'}
      }
      return body
    }catch(e){
      if(request===version.current){
        const code=e instanceof ApiError?e.status:503
        set(undefined)
        if(code===409&&!retried.current){retried.current=true;void open()}
        else fail(code)
      }
      throw e
    }
  }
  if(current&&'community' in current)return <CommonStory alternate={alternate} data={current.community} action={action} close={close}/>
  return current?<Story pictures={current.pictures} gift={gift} community={community} data={current.data} action={action} close={close}/>:<main className="rw-guest" role="status">
    <p>{!status?'Открываем итоги…':status===401?'Войдите, чтобы посмотреть итоги':status===409?'Просмотр устарел':'История пока недоступна'}</p>
    {status===401?<Button onClick={login}>Войти</Button>:status>=500||status===408?<Button onClick={open}>Повторить</Button>:null}
    <Button onClick={close}>Закрыть</Button>
  </main>
}
