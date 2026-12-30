import {createHash,createHmac,randomUUID} from 'node:crypto'
import {closeSync,constants,fstatSync,fsyncSync,lstatSync,mkdirSync,openSync,readFileSync,realpathSync,truncateSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'
import {database} from './audience.mjs'
import {sendOne,telegramApi,verifyBot} from './telegram.mjs'

const hash = data => createHash('sha256').update(data).digest('hex')
const privateId = s => typeof s === 'string' && /^[1-9]\d{0,15}$/.test(s) && Number(s) < 2**52
const root = fileURLToPath(new URL('../../',import.meta.url))
export const privateDir = resolve(root,'.tmp','publisher-private')

export function regular(path,limit) {
  const info = lstatSync(path,{bigint:true})
  if (!info.isFile() || info.nlink !== 1n || info.size > limit || realpathSync.native(path) !== resolve(path)) throw Error()
  return info
}

function exclusions(path) {
  let previous, ids
  const empty = new Set()
  return () => {
    let info
    try { info = regular(path,16_000_000) }
    catch (e) {
      if (e.code === 'ENOENT' && !previous) return empty
      throw e
    }
    const key = [info.ino,info.size,info.mtimeNs,info.ctimeNs].join('/')
    if (previous !== key) {
      const rows = readFileSync(path,'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
      if (!rows.every(privateId)) throw Error()
      ids = new Set(rows)
      previous = key
    }
    return ids
  }
}

// Single writer, owned by the process listening on the one fixed loopback port.
// An attempt is durable before network I/O. Only a definitive 429 reopens it.
class Ledger {
  constructor(path) {
    this.path = path
    this.jobs = new Map()
    this.blocked = new Set()
    this.files = new Map()
    this.requests = new Set()
    this.next = 0
    try { regular(path,Number.MAX_SAFE_INTEGER) }
    catch (e) {
      if (e.code !== 'ENOENT') throw e
      writeFileSync(path,JSON.stringify({kind:'init',salt:randomUUID()})+'\n',{flag:'wx',mode:0o600,flush:true})
    }
    const bytes = readFileSync(path)
    const complete = bytes.lastIndexOf(10) + 1
    if (!complete) throw Error()
    for (const line of bytes.subarray(0,complete-1).toString().split('\n')) this.apply(JSON.parse(line))
    if (!this.salt) throw Error()
    // A torn final write has no committed effect. A prior attempt stays unknown.
    if (complete < bytes.length) truncateSync(path,complete)
    this.identity = regular(path,Number.MAX_SAFE_INTEGER)
  }

  apply(e) {
    if (e.kind === 'init' && !this.salt) { this.salt = e.salt; return }
    if (!this.salt || !e.version) throw Error()
    const job = this.jobs.get(e.version) ?? {states:new Map()}
    this.jobs.set(e.version,job)
    if (e.kind === 'start') {
      if (job.started || !Array.isArray(e.snapshot) || !e.snapshot.length) throw Error()
      job.started = true
      for (const tag of e.snapshot) job.states.set(tag,'pending')
      return
    }
    if (e.kind !== 'result' || !['unknown','waiting','blocked','failed','skipped','sent'].includes(e.state)) throw Error()
    if (e.tag) {
      if (!job.states.has(e.tag)) throw Error()
      job.states.set(e.tag,e.state === 'waiting' ? 'pending' : e.state)
      if (e.state === 'blocked') this.blocked.add(e.tag)
    } else {
      job.self = e.state
      job.reason = e.reason
      job.owner = e.owner
      job.request = e.request
      this.requests.add(e.request)
    }
    if (e.fileId) this.files.set(e.image,e.fileId)
    this.next = Math.max(this.next,e.next ?? 0)
  }

  save(event) {
    if (this.broken) throw Error()
    try {
      const fd = openSync(this.path,constants.O_WRONLY | constants.O_APPEND)
      try {
        const stat = fstatSync(fd,{bigint:true})
        if (stat.ino !== this.identity.ino || stat.size !== this.identity.size || stat.nlink !== 1n) throw Error()
        writeFileSync(fd,JSON.stringify(event)+'\n')
        fsyncSync(fd)
        this.identity = fstatSync(fd,{bigint:true})
      } finally { closeSync(fd) }
      this.apply(event)
    } catch {
      this.broken = true
      throw Error()
    }
  }
}

export function liveSettings(env) {
  const token = env.TG_TOKEN_MAIN
  const owner = env.PUBLISHER_OWNER_CHAT_ID
  const username = env.PUBLISHER_BOT_USERNAME?.replace(/^@/,'')
  if (!/^[1-9]\d{3,15}:[\w-]{20,200}$/.test(token ?? '') || !privateId(owner) ||
      !/^[a-z][a-z0-9_]{1,28}bot$/i.test(username ?? '') || token.split(':')[0] === owner) throw Error()
  return {api:telegramApi(token),bot:token.split(':')[0],owner,username}
}

export class Delivery {
  constructor({api,bot,owner,username,dir=privateDir,source=database(bot),now=Date.now,wait=sleep}) {
    if (!privateId(owner) || !privateId(bot) || owner === bot) throw Error()
    if (realpathSync.native(resolve(dir,'..')) !== resolve(dir,'..')) throw Error()
    mkdirSync(dir,{recursive:true,mode:0o700})
    if (realpathSync.native(dir) !== resolve(dir) || lstatSync(dir).isSymbolicLink()) throw Error()
    this.api = api
    this.bot = bot
    this.owner = owner
    this.username = username
    this.now = now
    this.wait = wait
    this.log = new Ledger(join(dir,'delivery.jsonl'))
    this.source = source
    this.exclude = exclusions(join(dir,'excluded.txt'))
  }

  tag(id) {
    return createHmac('sha256',this.log.salt).update(this.bot+'/'+id).digest('hex')
  }

  async audience() {
    try {
      const rows = await this.source.snapshot()
      const exclude = this.exclude()
      const people = new Map()
      for (const id of rows) {
        if (!privateId(id) || id === this.owner || id === this.bot || exclude.has(id)) continue
        const key = this.tag(id)
        if (!this.log.blocked.has(key)) people.set(key,id)
      }
      return people
    } catch { return null }
  }

  async identify(envelope) {
    const {message,photo} = envelope
    const image = photo ? hash(Buffer.from(await photo.arrayBuffer())) : null
    const fields = message.entities.map(m=>[m.type,m.offset,m.length,m.type==='custom_emoji' ? m.custom_emoji_id : m.url ?? null])
    const version = hash(JSON.stringify([this.bot,message.text,fields,image,
      message.button?.label ?? null,message.button?.url ?? null]))
    return {version,image:image && this.bot+'/'+image,envelope}
  }

  summary(item) {
    const job = this.log.jobs.get(item.version)
    const result = {ok:true,bot:this.username,url:item.envelope.message.button?.url ?? null,
      trial:job?.self ?? 'none',phase:'idle',total:0}
    if (['emoji','emojiRights'].includes(job?.reason)) result.reason = job.reason
    if (!job?.started) return result
    const counts = {sent:0,unknown:0,failed:0,blocked:0,skipped:0,pending:0}
    for (const state of job.states.values()) counts[state]++
    result.total = job.states.size
    result.counts = counts
    result.phase = this.active === item.version ? 'running' : counts.pending ? 'paused' : 'done'
    if (this.log.broken) result.reason = 'journal'
    else if (this.pause && result.phase === 'paused') result.reason = this.pause
    return result
  }

  async offer(item) {
    const result = this.summary(item)
    const people = await this.audience()
    this.ready = null
    if (!people?.size) return {...result,reason:people ? 'empty' : 'source'}
    this.ready = {version:item.version,proof:randomUUID(),snapshot:[...people.keys()]}
    return {...result,phase:'ready',total:people.size,proof:this.ready.proof}
  }

  async action(action,envelope,{proof,request,reviewed}={}) {
    const item = await this.identify(envelope)
    const {version} = item
    if (this.log.broken) {
      if (action === 'status') return {...this.summary(item),reason:'journal'}
      throw Error()
    }
    const job = this.log.jobs.get(version)
    if (job?.owner && job.owner !== this.tag(this.owner)) throw Error()
    // Reserve the transition before any DB await. A duplicate cannot consume the same proof.
    if (this.active || this.busy) {
      if (action === 'status') return this.summary(item)
      throw Error()
    }
    this.busy = true
    try {
      if (action === 'status') {
        const result = this.summary(item)
        if (!job?.started && job?.self === 'sent' && request && request === job.request &&
            this.lastTrial === request) return await this.offer(item)
        if (result.phase === 'paused') {
          this.resume = null
          if (this.log.next > this.now()+200) result.reason = 'wait'
          else if (!await this.audience()) result.reason = 'source'
          else {
            this.resume = {version,proof:randomUUID()}
            result.proof = this.resume.proof
            if (result.reason === 'source') delete result.reason
          }
        }
        return result
      }
      if (action === 'self') {
        if (!/^[a-f0-9-]{36}$/.test(request ?? '') || job?.started) throw Error()
        if (job?.self === 'unknown' || this.log.requests.has(request)) return this.summary(item)
        this.lastTrial = this.ready = this.resume = null
        if (this.log.next > this.now()+200) return {...this.summary(item),reason:'wait'}
        await verifyBot(this.api,this.bot,this.username)
        const state = await this.deliver(item,null,request)
        if (state !== 'sent') return this.summary(item)
        this.lastTrial = request
        return await this.offer(item)
      }

      const resuming = action === 'resume'
      const permit = resuming ? this.resume : this.ready
      if ((!resuming && action !== 'send') || !permit || !proof || proof !== permit.proof ||
          reviewed !== 'yes' || version !== permit.version || job?.self !== 'sent' ||
          !!job.started !== resuming) throw Error()
      this.ready = this.resume = null
      // Persist the confirmed set even if PostgreSQL disappears during the pre-send check.
      if (resuming) await verifyBot(this.api,this.bot,this.username)
      else this.log.save({kind:'start',version,snapshot:permit.snapshot})
      const people = await this.audience()
      if (!people) {
        this.pause = 'source'
        return this.summary(item)
      }
      this.active = version
      this.pause = null
      this.task = this.run(item,people).catch(()=>{this.pause='journal'}).finally(()=>{this.active=null})
      return this.summary(item)
    } finally { this.busy = false }
  }

  async deliver(item,tag,request,people) {
    const base = {kind:'result',version:item.version,tag,request,owner:tag ? undefined : this.tag(this.owner)}
    for (let tries=0; tries<3; tries++) {
      const delay = this.log.next - this.now()
      if (delay > 0) await this.wait(delay)
      // One targeted EXISTS after each wait, including a 429. Never widen the journal snapshot.
      let recipient = tag ? people.get(tag) : this.owner
      if (tag && recipient) {
        try {
          if (!await this.source.available(recipient) || this.exclude().has(recipient) ||
              this.log.blocked.has(tag)) recipient = null
        } catch {
          this.pause = 'source'
          return 'pause'
        }
      }
      if (!recipient) {
        this.log.save({...base,state:'skipped'})
        return 'skipped'
      }
      this.log.save({...base,state:'unknown',next:this.now()+200})
      const outcome = await sendOne(this.api,this.bot,recipient,item.envelope,this.log.files.get(item.image))
      this.log.save({...base,state:outcome.state,reason:outcome.reason,image:item.image,fileId:outcome.fileId ?? undefined,
        next:this.now()+Math.max(200,outcome.delay ?? 0)})
      if (outcome.state !== 'waiting') {
        if (tag && (outcome.stop || outcome.state === 'unknown')) this.pause=outcome.reason ?? (outcome.stop ? 'failed' : 'unknown')
        return outcome.state
      }
      if (outcome.delay > 10000 || tries === 2) {
        this.pause='wait'
        return 'waiting'
      }
    }
  }

  async run(item,people) {
    const job = this.log.jobs.get(item.version)
    for (const [tag,state] of job.states) {
      if (state !== 'pending') continue
      await this.deliver(item,tag,undefined,people)
      if (this.pause) break
    }
  }
}
