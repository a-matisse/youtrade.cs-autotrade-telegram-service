import {apiRequest,ApiError} from '../api/client'
import {commonProjection,privateMatches} from './common.ts'
import {readPictures} from './catalog.ts'
import {project} from './projection'

export type Stories={
  edition:string
  ready:()=>Promise<unknown>
  open:()=>Promise<{body:unknown;view:string}>
  action:(view:string,kind:string,choice:number|null)=>Promise<unknown>
}

export function httpStories(edition:string,send=apiRequest):Stories{
  if(!/^[a-zA-Z0-9_-]{1,64}$/.test(edition))throw new Error('Выпуск недоступен')
  const base='/api/web/v1/user/stories/'+edition
  const options={cache:'no-store',redirect:'error'} as const
  return {edition,
    ready:()=>send(base+'/ready',options),
    async open(){
      let view=''
      const body=await send(base+'/open',{...options,method:'POST',body:'{}',
        onResponseHeaders:h=>{view=h.get('X-Story-View')??''}})
      if(!view||view.length>1024)throw new ApiError(503,'Просмотр недоступен')
      return {view,body}
    },
    action:(view,kind,choice)=>send(base+'/action',{...options,method:'POST',
      headers:{'X-Story-View':view},body:JSON.stringify(kind==='L04'||kind==='L08f'||kind==='G01'?{kind,choice}:{kind})}),
  }
}

export async function storyReady(api:Stories,guest:boolean){
  const ready=await api.ready() as {state?:unknown;scope?:unknown;private?:unknown}
  return ready?.state==='READY'&&(guest?ready.scope==='guest':ready.private===true)
}

function generation(body:unknown){
  const n=(body as {generation?:unknown})?.generation
  return typeof n==='number'&&Number.isSafeInteger(n)&&n>0?n:undefined
}

export async function readCommon(api:Stories){
  if(!await storyReady(api,true))throw new ApiError(404,'Нет выпуска')
  const {body,view}=await api.open()
  const community=commonProjection(body,await readPictures(body))
  if(!community||(body as {edition?:string}).edition!==api.edition)throw new ApiError(404,'Нет сцен')
  return {community,view,generation:generation(body)}
}

export type Owner=Awaited<ReturnType<typeof readStory>>['owner']
export async function readStory(api:Stories){
  if(!await storyReady(api,false))throw new ApiError(404,'Нет выпуска')
  const {body,view}=await api.open()
  const pictures=await readPictures(body)
  const data=project(body,api.edition,true,pictures)
  if(!data)throw new ApiError(404,'Нет сцен')
  // The guest Reader opens a separate view. Keep the private annotation on its own response.
  const owner=(body as {kind?:unknown}).kind==='private'?{
    edition:api.edition,generation:generation(body),start:data.start,end:data.end,
    rows:data.scenes.find(s=>s.id==='L03')?.rows,matchedCategories:privateMatches(body,api.edition),
  }:undefined
  return {data,view,pictures,owner}
}
