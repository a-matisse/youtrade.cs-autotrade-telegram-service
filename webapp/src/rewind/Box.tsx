import {useEffect,useRef,useState} from 'react'
import {ApiError} from '../api/client'
import {useNotifications} from '../components/ui/notifications'
import {ActiveBonus,GiftScene,Issued} from './Moments'
import {Button} from './Parts'
import type {campaignApi,Snapshot} from './promo'

const decisions:Record<string,string>={
  ALREADY_ACTIVE:'Бонус уже активен',TOTAL_LIMIT:'Лимит кода исчерпан',OWNER_LIMIT:'Личный лимит исчерпан',
  CLOSED:'Получение завершено',INELIGIBLE:'Подарок недоступен',DISABLED:'Активация недоступна',EXPIRED:'Срок активации истёк',
}

export function Box({api,now,onGrant}:{api:ReturnType<typeof campaignApi>;now:()=>number;onGrant?:(grant:Snapshot['grant'])=>void}){
  const [data,set]=useState<Snapshot>()
  const [waiting,wait]=useState(true)
  const [status,fail]=useState(0)
  const generation=useRef(0)
  const {error}=useNotifications()
  const [celebrate,show]=useState(false)
  function load(call:Promise<Snapshot>,claim=false){
    const id=++generation.current
    wait(true)
    fail(0)
    call.then(result=>{if(id===generation.current){show(claim&&result.firstIssue===true&&result.grant.state==='ISSUED');set(result)}},e=>{
      if(id!==generation.current)return
      set(undefined)
      const code=e instanceof ApiError?e.status:503
      fail(code)
      error(code===409?'Обновите состояние подарка.':code>=500||code===408?'Повторите запрос.':'Проверьте доступ к кабинету.','Подарок пока не открыт')
    }).finally(()=>{if(id===generation.current)wait(false)})
  }
  useEffect(()=>{
    load(api.refresh())
    const requests=generation
    return ()=>{requests.current++}
  // Only a new session should re-read a campaign automatically.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[api])
  const grant=data?.grant
  useEffect(()=>{if(grant)onGrant?.(grant)},[grant,onGrant])
  const [quote,setQuote]=useState<Awaited<ReturnType<typeof api.estimate>>>()
  useEffect(()=>{
    let current=true
    if(grant?.state==='ACTIVE')void api.estimate(grant).then(value=>{if(current)setQuote(value)})
    return ()=>{current=false}
  },[api,grant])
  const state=grant?.state
  const open=state==='ACTIVE'||state==='REDEEMED'||state==='ISSUED'
  const valid=grant&&now()<Date.parse(grant.deadline)
  const submit=()=>{if(grant&&now()<Date.parse(grant.deadline)&&!waiting)load(api.submit(grant,now()),state==='AVAILABLE')}
  const denied=decisions[data?.decision??'']??decisions[state??'']
  // Until refresh resolves, neither a closed box nor the previous claim is authoritative.
  if(!grant&&waiting)return <section className="rw-gift"><p role="status">Проверяем подарок…</p></section>
  return <GiftScene open={open} waiting={waiting} animated={celebrate&&state==='ISSUED'} percent={grant?.pct}
    request={valid&&state==='AVAILABLE'&&!denied?submit:undefined}>
        {status!==0?<><p>{status===401?'Войдите в кабинет':status===409?'Запрос не совпадает с предыдущим':'Не удалось открыть подарок'}</p>
          {(status===408||status>=500||status===409)&&<Button onClick={()=>load(api.refresh())}>{status===409?'Обновить':'Повторить'}</Button>}</>:
          !grant?<p>Проверяем подарок…</p>:<>
            {denied&&<p>{denied}</p>}
            {state==='ACTIVE'?<ActiveBonus estimate={quote}/>:
              state==='REDEEMED'?<p>Бонус использован{grant.operation?' · Операция '+grant.operation:''}</p>:
              !valid?<p>Активация завершена</p>:state==='ISSUED'?<Issued waiting={waiting} activate={submit} value={grant.code}/>:null}
          </>}
  </GiftScene>
}
