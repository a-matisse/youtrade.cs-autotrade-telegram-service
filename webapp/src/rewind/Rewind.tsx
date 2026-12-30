import {useEffect,useLayoutEffect,useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {apiRequest} from '../api/client'
import {useAuth} from '../auth/authState'
import {SessionLoading} from '../components/ui/States'
import type {HeaderExtras} from '../components/layout/SiteHeader'
import {DashboardPage} from '../pages/DashboardPage'
import {useWinter} from './useWinter'
import {SiteLink} from '../components/layout/SiteLink'
import {usePortfolioPrivacy} from '../components/portfolio/portfolioPrivacy'
import {httpStories,storyReady,type Stories} from './bridge'
import {campaignApi,type Snapshot} from './promo'
import {Box} from './Box'
import {Reader} from './Reader'
import {Button,Modal} from './Parts'
import {Player,type Slide} from './Player'
import {giftTerms} from './fixtures'
import {Lights,Snow,Stripe} from './Winter'
import './rewind.css'
import './scenes.css'
import './opening.css'
import './highlights.css'
import './purchases.css'

// Release identifiers are deployment settings. Neither identity nor entitlement comes from a link.
const key=import.meta.env.VITE_REWIND_CAMPAIGN
const anonymous:typeof apiRequest=(path,options)=>apiRequest(path,{...options,auth:false})

type SetHeaderExtras=(extras:HeaderExtras|undefined)=>void

export default function Rewind({edition,setHeaderExtras}:{edition:string;setHeaderExtras?:SetHeaderExtras}){
  const {user,token,loading}=useAuth()
  const navigate=useNavigate()
  const [guest]=useState(()=>httpStories(edition,anonymous))
  if(loading)return null
  if(setHeaderExtras)return user&&token?<Cabinet key={user.id} guest={guest} setHeaderExtras={setHeaderExtras}/>:null
  const destination=user&&token?'/dashboard':'/auth'
  return <Reader api={guest} guest login={()=>navigate('/auth')} close={()=>navigate(user?'/dashboard':'/')}
    alternate={<SiteLink className="site-control site-control--quiet" href={destination}>{user?'Кабинет':'Войти'}</SiteLink>}/>
}

function Cabinet({guest,setHeaderExtras}:{guest:Stories;setHeaderExtras:SetHeaderExtras}){
  const [personal]=useState(()=>httpStories(guest.edition))
  const [campaign]=useState(()=>key&&/^[\w-]{1,64}$/.test(key)?campaignApi(key):undefined)
  const [grant,setGrant]=useState<Snapshot['grant']>()
  const [common,allowCommon]=useState(false)
  const [mine,allowMine]=useState<boolean>()
  const [starting,start]=useState(true)
  useEffect(()=>{
    let active=true
    const reset=()=>{
      active=false
      campaign?.clear()
      setGrant(undefined)
      allowMine(false)
      allowCommon(false)
    }
    // Compose the first frame together, but never hold up the cabinet on a slow campaign.
    const finish=()=>{if(active)start(false)}
    const timer=window.setTimeout(finish,500)
    void Promise.allSettled([
      storyReady(guest,true).then(ok=>{if(active)allowCommon(ok)}),
      storyReady(personal,false).catch(()=>false).then(ok=>{if(active)allowMine(ok)}),
      campaign?.refresh().then(({grant})=>{if(active)setGrant(grant)}),
    ]).then(finish)
    window.addEventListener('pagehide',reset)
    window.addEventListener('youtrade:logout',reset)
    return ()=>{
      clearTimeout(timer)
      active=false
      campaign?.clear()
      window.removeEventListener('pagehide',reset)
      window.removeEventListener('youtrade:logout',reset)
    }
  },[campaign,guest,personal])

  const inSeason=useBefore(Date.parse('2027-01-21T00:00:00+03:00'))
  const receiving=useBefore(grant?Date.parse(grant.deadline):0)
  const retained=grant?.state==='ACTIVE'||grant?.state==='REDEEMED'
  const eligible=grant&&(retained||receiving&&['AVAILABLE','ISSUED'].includes(grant.state))
  const gift:Slide|undefined=campaign&&eligible?{
    id:'L10',manual:true,detail:{title:'Как это работает?',body:<p>{giftTerms}</p>},
    render:()=><Box api={campaign} now={Date.now} onGrant={setGrant}/>,
  }:undefined
  const winter=useWinter(inSeason&&(common||mine||!!gift),null)
  const showYear=inSeason&&common&&mine
  useLayoutEffect(()=>{
    if(starting||!winter.brand&&!showYear)return
    setHeaderExtras({brand:winter.brand,theme:winter.theme,menu:showYear&&<YearLink/>})
    return ()=>setHeaderExtras(undefined)
  },[starting,winter,showYear,setHeaderExtras])
  if(starting)return <SessionLoading/>
  return <>
    {winter.mounted&&<Snow leaving={!winter.active}/>}
    <Entries {...{personal,common,winter,inSeason,gift}} mine={mine===true} statusOnly={!receiving}/>
  </>
}

function YearLink(){
  const {hidden}=usePortfolioPrivacy()
  return hidden?null:<SiteLink className="site-control site-control--quiet" href="/rewind">Год в Y.CS</SiteLink>
}

// Recheck after a background tab wakes, including releases that span more than one timer.
function useBefore(end:number){
  const [,update]=useState(0)
  useEffect(()=>{
    if(!end)return
    let timer:number
    const check=()=>{
      clearTimeout(timer)
      const left=end-Date.now()
      if(left<=0)update(n=>n+1)
      else timer=window.setTimeout(check,Math.min(left,2147483647))
    }
    check()
    document.addEventListener('visibilitychange',check)
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',check)}
  },[end])
  return Date.now()<end
}

function Entries({personal,mine,common,winter,inSeason,gift,statusOnly}:{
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
      {!inSeason&&ready&&<Button onClick={()=>show('archive')}>Мои истории</Button>}
      {gift&&<Button onClick={()=>show('gift')}>{statusOnly?'Статус бонуса':'Подарок'}</Button>}
    </DashboardPage>
    {screen==='archive'&&ready&&<Modal label="Мои истории" detail close={close}><article className="rw-cover">
      <header><h2>Мои истории</h2><Button icon="close" label="Закрыть архив" onClick={close}/></header>
      <strong>Rewind 2026</strong>
      {own&&<Button kind="solid" onClick={open}>Мой год</Button>}
      {community&&<Button onClick={community}>Год в Y.CS</Button>}
    </article></Modal>}
    {screen==='story'&&own&&<Reader api={personal} login={()=>navigate('/auth')} {...{close,gift,community}}/>}
    {screen==='gift'&&gift&&<Player title="Rewind 2026" label="Подарок" period="Y.CS" index={0}
      decoration={<Lights/>} slides={[gift]} go={close} {...{close,community}}/>}
  </>
}
