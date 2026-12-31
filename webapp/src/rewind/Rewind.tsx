import {useEffect,useLayoutEffect,useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {ApiError,apiRequest} from '../api/client'
import {useAuth} from '../auth/authState'
import {SessionLoading} from '../components/ui/States'
import type {HeaderExtras} from '../components/layout/SiteHeader'
import {DashboardPage} from '../pages/DashboardPage'
import {useBefore,type useWinter} from './useWinter'
import {SiteLink} from '../components/layout/SiteLink'
import {usePortfolioPrivacy} from '../components/portfolio/portfolioPrivacy'
import {httpStories,storyReady,temporary,type Stories} from './bridge'
import {campaignApi,type Snapshot} from './promo'
import {Box} from './Box'
import {Reader} from './Reader'
import {Button,Modal} from './Parts'
import {Player,type Slide} from './Player'
import {giftTerms} from './fixtures'
import {Lights,Stripe} from './Winter'
import './rewind.css'
import './scenes.css'
import './opening.css'
import './highlights.css'
import './purchases.css'

// Release identifiers are deployment settings. Neither identity nor entitlement comes from a link.
const anonymous:typeof apiRequest=(path,options)=>apiRequest(path,{...options,auth:false})

type SetHeaderExtras=(extras:HeaderExtras|undefined)=>void

export default function Rewind({edition,setHeaderExtras,winter}:{edition:string;setHeaderExtras?:SetHeaderExtras;winter?:ReturnType<typeof useWinter>}){
  const {user,token,loading,refresh}=useAuth()
  const [visit,renew]=useState(0)
  useEffect(()=>{
    let active=true
    const restore=(event:PageTransitionEvent)=>{
      if(!event.persisted)return
      void refresh().then(()=>{if(active)renew(n=>n+1)})
    }
    window.addEventListener('pageshow',restore)
    return ()=>{active=false;window.removeEventListener('pageshow',restore)}
  },[refresh])
  const navigate=useNavigate()
  const [guest]=useState(()=>httpStories(edition,anonymous))
  if(loading)return null
  if(setHeaderExtras&&winter)return user&&token?<Cabinet key={user.id+'-'+visit} guest={guest} winter={winter} setHeaderExtras={setHeaderExtras}/>:null
  const destination=user&&token?'/dashboard':'/auth'
  return <Reader key={visit} api={guest} guest login={()=>navigate('/auth')} close={()=>navigate(user?'/dashboard':'/')}
    alternate={<SiteLink className="site-control site-control--quiet" href={destination}>{user?'Кабинет':'Войти'}</SiteLink>}/>
}

function Cabinet({guest,winter,setHeaderExtras}:{guest:Stories;winter:ReturnType<typeof useWinter>;setHeaderExtras:SetHeaderExtras}){
  const [personal]=useState(()=>httpStories(guest.edition))
  const key=import.meta.env.VITE_REWIND_CAMPAIGN??(guest.edition==='rewind-2026'?guest.edition:undefined)
  const [campaign]=useState(()=>key&&/^[\w-]{1,64}$/.test(key)?campaignApi(key):undefined)
  const [grant,setGrant]=useState<Snapshot['grant']>()
  const [common,allowCommon]=useState(false)
  const [mine,allowMine]=useState<boolean>()
  const [starting,start]=useState(true)
  const [retry,setRetry]=useState<()=>void>()
  useEffect(()=>{
    let active=true
    const reset=()=>{
      active=false
      campaign?.clear()
      setRetry(undefined)
      setGrant(undefined)
      allowMine(false)
      allowCommon(false)
    }
    // Compose the first frame together, but never hold up the cabinet on a slow campaign.
    const finish=()=>{if(active)start(false)}
    const timer=window.setTimeout(finish,500)
    const pending=new Set<Stories>()
    const retryFailed=()=>{
      if(!active)return
      setRetry(undefined)
      const failed=[...pending]
      pending.clear()
      for(const api of failed)void probe(api)
    }
    async function probe(api:Stories){
      try{
        const ok=await storyReady(api,api===guest,()=>active)
        if(active)(api===guest?allowCommon:allowMine)(ok)
      }catch(error){
        if(!active||error instanceof ApiError&&!temporary(error.status))return
        pending.add(api)
        setRetry(()=>retryFailed)
      }
    }
    void Promise.allSettled([
      probe(guest),probe(personal),
      campaign?.refresh().then(({grant})=>{if(active)setGrant(grant)}),
    ]).then(finish)
    window.addEventListener('youtrade:owner-change',reset)
    window.addEventListener('pagehide',reset)
    window.addEventListener('youtrade:logout',reset)
    return ()=>{
      clearTimeout(timer)
      active=false
      campaign?.clear()
      window.removeEventListener('youtrade:owner-change',reset)
      window.removeEventListener('pagehide',reset)
      window.removeEventListener('youtrade:logout',reset)
    }
  },[campaign,guest,personal])

  const inSeason=winter.enabled
  const receiving=useBefore(grant?Date.parse(grant.deadline):0)
  const retained=grant?.state==='ACTIVE'||grant?.state==='REDEEMED'
  const eligible=grant&&(retained||receiving&&['AVAILABLE','ISSUED'].includes(grant.state))
  const gift:Slide|undefined=campaign&&eligible?{
    id:'L10',manual:true,detail:{title:'Как это работает?',body:<p>{giftTerms}</p>},
    render:()=><Box api={campaign} now={Date.now} onGrant={setGrant}/>,
  }:undefined
  const showYear=inSeason&&common&&mine
  useLayoutEffect(()=>{
    if(starting||!showYear)return
    setHeaderExtras({menu:<YearLink/>})
    return ()=>setHeaderExtras(undefined)
  },[starting,showYear,setHeaderExtras])
  if(starting)return <SessionLoading/>
  return <Entries {...{guest,personal,common,winter,inSeason,gift,retry}} mine={mine===true} statusOnly={!receiving}/>
}

function YearLink(){
  const {hidden}=usePortfolioPrivacy()
  return hidden?null:<SiteLink className="site-control site-control--quiet" href="/rewind">Год в Y.CS</SiteLink>
}

function Entries({guest,personal,mine,common,winter,inSeason,gift,retry,statusOnly}:{
  guest:Stories;retry?:()=>void;
  personal:Stories;mine:boolean;common:boolean;winter:ReturnType<typeof useWinter>
  inSeason:boolean;gift?:Slide;statusOnly:boolean
}){
  const navigate=useNavigate()
  const {hidden}=usePortfolioPrivacy()
  const [screen,show]=useState<'story'|'gift'|'archive'>()
  const close=()=>show(undefined)
  const own=mine&&!hidden
  const ready=own||common
  const community=common?()=>navigate('/rewind'):undefined
  const open=()=>own?show('story'):community?.()
  useEffect(()=>{if(hidden&&screen==='story')show(undefined)},[hidden,screen])
  return <>
    {inSeason&&ready&&<Stripe personal={own} berry winter={winter} open={open}/>}
    <DashboardPage>
      {retry&&<Button onClick={retry}>Повторить проверку итогов</Button>}
      {!inSeason&&ready&&<Button onClick={()=>show('archive')}>Мои истории</Button>}
      {gift&&<Button onClick={()=>show('gift')}>{statusOnly?'Статус бонуса':'Подарок'}</Button>}
    </DashboardPage>
    {screen==='archive'&&ready&&<Modal label="Мои истории" detail close={close}><article className="rw-cover">
      <header><h2>Мои истории</h2><Button icon="close" label="Закрыть архив" onClick={close}/></header>
      <strong>Rewind 2026</strong>
      {own&&<Button kind="solid" onClick={open}>Мой год</Button>}
      {community&&<Button onClick={community}>Год в Y.CS</Button>}
    </article></Modal>}
    {screen==='story'&&own&&<Reader api={personal} commonApi={guest} login={()=>navigate('/auth')} {...{close,gift,community}}/>}
    {screen==='gift'&&gift&&<Player title="Rewind 2026" label="Подарок" period="Y.CS" index={0}
      decoration={<Lights/>} slides={[gift]} go={close} {...{close,community}}/>}
  </>
}
