import {request} from 'node:https'
import {gunzipSync} from 'node:zlib'
import {emojiId,styles} from './message.mjs'

// The endpoint and method are never supplied by the browser. Never propagate
// request errors (which can contain the token-bearing path).
export function telegramApi(token, mediaOnly=false) {
  const call = async (method,form,file) => {
    const body = form && new Response(form)
    const bytes = body && Buffer.from(await body.arrayBuffer())
    return new Promise((resolve,reject) => {
      const fail = () => reject(Error('transport'))
      const req = request({
        hostname:'api.telegram.org', method:file ? 'GET' : 'POST',
        path:(file ? '/file/bot' : '/bot') + token + '/' + method,
        signal:AbortSignal.timeout(30000), agent:false,
        headers:body ? {'Content-Type':body.headers.get('content-type'),'Content-Length':bytes.length} : {}
      }, res => {
        const chunks = []
        let size = 0
        res.on('error',fail)
        res.on('data',chunk => {
          size += chunk.length
          if (size > 1000000) return res.destroy(Error('size'))
          chunks.push(chunk)
        })
        res.on('end',()=>{
          try {
            if (file) return res.statusCode === 200 ? resolve(Buffer.concat(chunks)) : fail()
            const answer = JSON.parse(Buffer.concat(chunks).toString('utf8'))
            if (res.statusCode !== 200 && res.statusCode !== answer.error_code) return fail()
            resolve(answer)
          } catch { fail() }
        })
      })
      req.on('error',fail)
      req.end(bytes)
    })
  }
  const api = (method,form) => {
    if (!['getCustomEmojiStickers','getFile'].includes(method) &&
        (mediaOnly || !['getMe','sendPhoto','sendMessage'].includes(method))) throw Error()
    return call(method,form,false)
  }
  api.download = path => call(path,undefined,true)
  return api
}

async function loadSticker(api,id) {
  const query = new FormData()
  query.set('custom_emoji_ids',JSON.stringify([id]))
  const stickers = await api('getCustomEmojiStickers',query)
  const sticker = stickers.ok === true && stickers.result?.find(m=>m.custom_emoji_id === id)
  if (!sticker || typeof sticker.file_id !== 'string' || !sticker.file_id) throw Error()
  const file = new FormData()
  file.set('file_id',sticker.file_id)
  const reply = await api('getFile',file)
  const path = reply.ok === true && reply.result?.file_path
  if (typeof path !== 'string' || !/^(?:[\w-]+\/)*[\w-]+\.(?:tgs|webp|webm)$/i.test(path)) throw Error()
  const bytes = await api.download(path)
  const ext = path.split('.').at(-1).toLowerCase()
  if (ext === 'webm' && bytes.readUInt32BE(0) === 0x1a45dfa3) return {type:'video/webm',bytes}
  if (ext === 'webp' && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP')
    return {type:'image/webp',bytes}
  if (ext !== 'tgs') throw Error()
  const raw = gunzipSync(bytes,{maxOutputLength:1_500_000})
  const animation = JSON.parse(raw)
  if (!Array.isArray(animation.layers) || !animation.layers.length || animation.fonts || animation.segments ||
      animation.assets?.some(asset=>asset.p || asset.u) || !(animation.w>0 && animation.w<=512 &&
      animation.h>0 && animation.h<=512 && animation.fr>0 && animation.fr<=120 && animation.op>animation.ip)) throw Error()
  return {type:'application/json',bytes:raw}
}

// Only media bytes reach the browser. Deduplicate concurrent loads as well as later edits.
export function emojiFiles(api) {
  const cache = new Map()
  return async id => {
    if (!emojiId(id)) throw Error()
    if (!cache.has(id)) {
      if (cache.size >= 100) cache.delete(cache.keys().next().value)
      const pending = loadSticker(api,id)
      cache.set(id,pending)
      pending.catch(()=>{ if (cache.get(id)===pending) cache.delete(id) })
    }
    return cache.get(id)
  }
}

// Compare the parsed text and explicitly requested markup in UTF-16.
// Telegram can detect additional plain URLs, mentions, etc. in the same text.
function spans(entities) {
  if (!Array.isArray(entities)) throw Error()
  return entities.filter(e => !['url','email','mention','hashtag','cashtag','phone_number','bot_command'].includes(e.type))
    .map(e => {
      if (!Object.hasOwn(styles,e.type)) throw Error()
      return JSON.stringify([e.type,e.offset,e.length,e.type==='custom_emoji' ? e.custom_emoji_id : e.url ?? null])
    }).sort()
}

function receipt(result, bot, recipient, {message,photo}) {
  if (!Number.isSafeInteger(result?.message_id) || result.message_id <= 0 ||
      result.chat?.type !== 'private' || String(result.chat.id) !== recipient ||
      !result.from?.is_bot || String(result.from.id) !== bot) throw Error()
  const text = photo ? result.caption : result.text
  const entities = photo ? result.caption_entities : result.entities
  if (text !== message.text || JSON.stringify(spans(entities ?? [])) !== JSON.stringify(spans(message.entities))) throw Error()
  const rows = result.reply_markup?.inline_keyboard
  if (message.button) {
    if (!Array.isArray(rows) || rows.length !== 1 || !Array.isArray(rows[0]) || rows[0].length !== 1 ||
        rows[0][0].text !== message.button.label || rows[0][0].url !== message.button.url) throw Error()
  } else if (result.reply_markup) throw Error()
  if (!photo) {
    if (result.photo) throw Error()
    return null
  }
  if (!Array.isArray(result.photo)) throw Error()
  const best = result.photo.reduce((a,b)=>a.width*a.height > b.width*b.height ? a : b)
  if (!Number.isInteger(best.width) || best.width < 1 || !Number.isInteger(best.height) || best.height < 1 ||
      typeof best.file_id !== 'string' || !/^[\w-]{1,1024}$/.test(best.file_id)) throw Error()
  return best.file_id
}

export async function verifyBot(api, bot, username) {
  const answer = await api('getMe', new FormData())
  if (answer?.ok !== true || answer.result?.is_bot !== true || String(answer.result.id) !== bot ||
      answer.result.username?.toLowerCase() !== username.toLowerCase()) throw Error()
}

export async function sendOne(api, bot, recipient, envelope, fileId) {
  try {
    const {draft,photo} = envelope
    const form = new FormData()
    form.set('chat_id',recipient)
    form.set('parse_mode',draft.parse_mode)
    if (photo) {
      if (fileId) form.set('photo',fileId)
      else form.set('photo',photo,photo.type === 'image/png' ? 'photo.png' : 'photo.jpg')
      form.set('caption',draft.caption)
    } else {
      if (!draft.text || draft.photo || fileId) throw Error()
      form.set('text',draft.text)
    }
    if (draft.reply_markup) form.set('reply_markup',JSON.stringify(draft.reply_markup))
    const answer = await api(photo ? 'sendPhoto' : 'sendMessage',form)
    const custom = envelope.message.entities.some(e=>e.type==='custom_emoji')
    if (answer?.ok === true) {
      try { return {state:'sent',fileId:receipt(answer.result,bot,recipient,envelope)} }
      catch {
        const returned = photo ? answer.result?.caption_entities : answer.result?.entities
        const emojiSpans = entities=>JSON.stringify(spans(entities.filter(e=>e.type==='custom_emoji')))
        if (custom && emojiSpans(returned ?? []) !== emojiSpans(envelope.message.entities))
          return {state:'unknown',reason:'emoji'}
        return {state:'unknown'}
      }
    }
    if (answer?.ok === false) {
      const code = answer.error_code
      if (custom && [400,403].includes(code) && /emoji/i.test(answer.description)) {
        const denied = /not.allowed|forbidden|not.enough.rights|not.permitted|can.t.send/i.test(answer.description)
        return {state:'failed',stop:true,reason:denied ? 'emojiRights' : 'emoji'}
      }
      if (code === 403) return {state:'blocked'}
      const seconds = answer.parameters?.retry_after
      if (code === 429 && Number.isSafeInteger(seconds) && seconds > 0 && seconds <= 2147483)
        return {state:'waiting',delay:seconds * 1000}
      if ([400,401,404,413].includes(code)) return {state:'failed',stop:code !== 400}
    }
  } catch { /* A timeout or a mismatched receipt can still mean delivery. */ }
  return {state:'unknown'}
}
