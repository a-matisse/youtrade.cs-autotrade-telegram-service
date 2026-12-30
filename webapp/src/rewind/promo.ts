import {apiRequest,ApiError} from '../api/client'

type Grant={state:string;campaign:string;code?:string;deadline:string;operation?:string;requestId?:string;pct:string}
type Estimate={credit:string;totalPct:string}
type Intent={action:'claim'|'activate';requestId:string;code?:string}
export type Snapshot={grant:Grant;firstIssue?:boolean;decision?:string}
export function campaignApi(key:string,send=apiRequest){
  if(!/^[\w-]{1,64}$/.test(key))throw new Error('Кампания недоступна')
  const base='/api/web/v1/user/top-ups'
  const path=base+'/campaigns/'+key
  const options={cache:'no-store',redirect:'error'} as const
  let pending:Intent|undefined
  let receipt:Grant|undefined
  let running:Promise<Snapshot>|undefined
  let revision=0
  const grant=(v:Grant)=>{
    if(v?.campaign!==key||!Number.isFinite(Date.parse(v.deadline))||typeof v.state!=='string'||
      (v.state==='ISSUED'&&(!v.code||typeof v.code!=='string'||!v.code.trim())))throw new ApiError(503,'Ответ недоступен')
    return v
  }
  // One in-memory instance per signed-in session and campaign. Reopening a dialog
  // must not discard an unresolved request or manufacture a fresh intention.
  async function sync(submitted:boolean){
    const version=revision
    const intent=pending
    // Reopening a story or a dialog is read-only, even after a lost response.
    if(intent&&submitted){
      const {action,...body}=intent
      try{
        let firstIssue=false
        const result=grant(await send<Grant>(path+'/'+action,{...options,method:'POST',body:JSON.stringify(body),
          onResponseHeaders:headers=>{firstIssue=action==='claim'&&headers.get('X-YCS-First-Issue')==='1'},
        }))
        if(action==='activate'&&result.state==='ACTIVE'&&result.requestId!==intent.requestId)throw new ApiError(503,'Не удалось подтвердить запрос')
        if(version!==revision)throw new ApiError(401,'Сеанс завершён')
        receipt=result
        pending=undefined
        if(submitted&&(result.state==='ACTIVE'||(result.state==='ISSUED'&&firstIssue)))return {grant:result,firstIssue}
      }catch(e){
        if(e instanceof ApiError&&[400,401,403,404,409].includes(e.status)&&version===revision)pending=undefined
        throw e
      }
    }
    const current=grant(await send<Grant>(path,options))
    if(version!==revision)throw new ApiError(401,'Сеанс завершён')
    if(pending&&current.state!==(pending.action==='claim'?'AVAILABLE':'ISSUED'))pending=undefined
    return {grant:current,decision:receipt?.state}
  }
  async function estimate(current:Grant){
    if(current.state!=='ACTIVE'||current.campaign!==key)return
    const version=revision
    const value=await send<Estimate>(base+'/estimate?base=100.00',options).catch(()=>undefined)
    if(version!==revision||!value||!/^\d{1,8}(\.\d{1,2})?$/.test(value.credit)||
      !/^\d{1,6}(\.\d{1,12})?$/.test(value.totalPct)||!(Number(value.totalPct)>=Number(current.pct)))return
    // Only the example credit rounds to cents. Keep the quoted percentage unchanged.
    const [whole,fraction='']=value.totalPct.split('.')
    const cents=(100+Number(whole))*100+Math.round(Number(fraction.padEnd(3,'0').slice(0,3))/10)
    if(Math.round(Number(value.credit)*100)===cents)return value
  }
  function run(submitted=false){
    if(!running){
      const version=revision
      running=sync(submitted).finally(()=>{if(version===revision)running=undefined})
    }
    return running
  }
  return {refresh:()=>run(),estimate,
    submit(g:Grant,now:number){
      if(running)return running
      if(g.campaign!==key||now>=Date.parse(g.deadline)||!['AVAILABLE','ISSUED'].includes(g.state))return run()
      if(pending)return run(true)
      const requestId=crypto.randomUUID()
      pending=g.state==='AVAILABLE'?{action:'claim',requestId}:{action:'activate',requestId,code:g.code}
      receipt=undefined
      return run(true)
    },
    clear(){revision++;pending=undefined;receipt=undefined;running=undefined},
  }
}
