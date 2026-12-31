import {useCallback,useEffect,useRef,useState} from 'react'
import {ApiError} from '../api/client'
import {Lights} from './Winter'
import {Button,Modal} from './Parts'
import {answerCounts} from './projection'
import {Story} from './Story'
import type {Slide} from './Player'
import {CommonStory} from './CommonStory'
import {readCommon,readStory,temporary,type Owner,type Stories} from './bridge'

export function Reader({api,close,login,guest=false,gift,community,alternate,commonApi,owner}:{
  commonApi?:Stories;owner?:Owner
  gift?:Slide;community?:()=>void;alternate?:React.ReactNode;guest?:boolean;api:Stories;close:()=>void;login:()=>void}){
  const [current,set]=useState<Awaited<ReturnType<typeof readStory|typeof readCommon>>>()
  const [comparing,compare]=useState(false)
  const [status,fail]=useState(0)
  const version=useRef(0)
  const retried=useRef(false)
  const open=useCallback(async function load(){
    const request=++version.current
    set(undefined)
    fail(0)
    try{
      const result=await (guest?readCommon:readStory)(api,()=>request===version.current)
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
    window.addEventListener('youtrade:owner-change',reset)
    window.addEventListener('pagehide',reset)
    window.addEventListener('youtrade:logout',reset)
    const cancel=()=>{version.current++}
    return ()=>{
      cancel()
      window.removeEventListener('youtrade:session-change',reset)
      window.removeEventListener('youtrade:owner-change',reset)
      window.removeEventListener('pagehide',reset)
      window.removeEventListener('youtrade:logout',reset)
    }
  },[open])
  const request=version.current
  async function action(kind:string,choice:number|null){
    if(request!==version.current||!current)throw new Error()
    try{
      const body=await api.action(current.view,kind,choice)
      if(request!==version.current)throw new Error()
      const reply=body as {state?:unknown;edition?:unknown;generation?:unknown}
      if(reply?.state!==undefined&&reply.state!=='READY')throw new ApiError(403,'Выпуск недоступен')
      if(reply?.edition!==undefined&&reply.edition!==api.edition||
        reply?.generation!==undefined&&reply.generation!==current.generation)throw new ApiError(409,'Просмотр устарел')
      if('community' in current)return body
      const s=current.data.scenes.find(x=>x.id===kind)
      if(s?.id==='L04'||s?.id==='L08f'){
        const counts=answerCounts(body,kind,choice,s.slots)
        if(!counts||!s.quiz&&choice!==null||s.slots.length>3&&new Set(counts).size!==1)throw new Error()
        const detail=body as {outcomes?:unknown;model?:unknown;sameAsL04?:unknown;firstIndex?:number;accent?:{kind?:string}}
        return {...body as object,counts,linked:kind==='L04'&&Array.isArray(detail.sameAsL04)?detail.sameAsL04:[],model:detail.model,first:detail.firstIndex,double:detail.accent?.kind==='DOUBLE'}
      }
      return body
    }catch(e){
      if(request===version.current){
        const code=e instanceof ApiError?e.status:503
        // Transport failures belong to this action. Denials invalidate every pending action.
        if(temporary(code))throw e
        version.current++
        set(undefined)
        if(code===409&&!retried.current){retried.current=true;void open()}
        else fail(code)
      }
      throw e
    }
  }
  if(current&&'community' in current){
    const {window:period}=current.community
    const same=owner&&owner.edition===api.edition&&current.generation!==undefined&&owner.generation===current.generation&&
      owner.start===period.start&&owner.end===period.stop
    return <CommonStory alternate={alternate} owner={same?owner:undefined} data={current.community} action={action} close={close}/>
  }
  // Only this in-cabinet transition pairs the two views. The public route never receives the owner.
  const localComparison=commonApi&&community&&current?.owner
  if(comparing&&localComparison)return <Reader guest api={commonApi} owner={localComparison} login={login} close={close}/>
  const title=guest?'Итоги всех':'Мой год'
  return current?<Story pictures={current.pictures} gift={gift} community={localComparison?()=>compare(true):community} data={current.data} action={action} close={close}/>:<Modal label={title} detail close={close}>
    <article className="rw-reader-state">
      <Lights/>
      <header><h2>{title}</h2><Button icon="close" label="Закрыть" onClick={close}/></header>
      <p role="status">{!status?'Открываем итоги…':status===401?'Войдите, чтобы посмотреть итоги':
        status===409?'Просмотр устарел':status===408?'Сервер не ответил вовремя':
        temporary(status)?'Не удалось загрузить итоги':guest?'Общие итоги пока недоступны':'Личные итоги пока недоступны'}</p>
      {status===401?<Button onClick={login}>Войти</Button>:temporary(status)||status===409?
        <Button kind="solid" onClick={()=>{retried.current=false;void open()}}>Повторить</Button>:null}
      {!!status&&status!==401&&!guest&&community&&<Button onClick={community}>Год в Y.CS</Button>}
    </article>
  </Modal>
}
