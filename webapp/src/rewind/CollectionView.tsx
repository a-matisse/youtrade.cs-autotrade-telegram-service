import {useEffect,useState} from 'react'
import {SiteNotifications} from '../components/ui/SiteNotifications'
import {Button,Modal} from './Parts'
import {collectionFor} from './achievements'
import {Badge,Shelf} from './TrophyShelf'
import './achievements.css'

export function useCollection(owner:string,mode:string,start:boolean){
  const [source]=useState(()=>collectionFor(owner,mode))
  const [selected,pin]=useState(source.selected)
  const [opened,open]=useState(start)
  const [failed,retry]=useState(source.failed)
  const [loading,wait]=useState(mode==='slow')
  useEffect(()=>{
    if(!loading)return
    const timer=setTimeout(()=>wait(false),850)
    return ()=>clearTimeout(timer)
  },[loading])
  const chosen=!failed&&!loading&&source.catalog.find(c=>c.id===selected&&source.receipts.has(c.id))
  const count=source.receipts.size,total=source.catalog.length
  const progress='Получено '+count+' из '+total+' достижений'
  const counter=<span className="rw-tally" aria-label={progress} role="img">{count}/{total}</span>
  const badge=chosen&&<span aria-hidden="true" className="rw-pinned"><Badge id={chosen.id}/></span>
  const summary=<button className="site-control site-control--quiet rw-trophies" onClick={()=>open(true)}>
    Достижения {!failed&&!loading&&counter}
  </button>
  const close=()=>{
    open(false)
    requestAnimationFrame(()=>document.querySelector<HTMLElement>('.site-profile-trigger')?.focus({preventScroll:true}))
  }
  const dialog=opened&&<Modal detail label="Достижения" close={close}>
    <article className="rw-collection">
      <header><h2>Достижения</h2>{!failed&&!loading&&counter}<Button icon="close" label="Закрыть достижения" onClick={close}/></header>
      <div className="rw-earned" aria-hidden="true"><i style={{width:(!failed&&!loading&&total?count/total*100:0)+'%'}}/></div>
      <SiteNotifications><Shelf {...{source,selected,pin,loading,failed}} retry={()=>retry(false)}/></SiteNotifications>
    </article>
  </Modal>
  return {summary,dialog,badge}
}
