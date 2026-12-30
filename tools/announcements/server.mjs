import {createServer} from 'node:http'
import {readFileSync,realpathSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {parseArgs,parseEnv} from 'node:util'
import {createHash} from 'node:crypto'
import {emojiFiles,telegramApi} from './telegram.mjs'
import {Delivery,liveSettings,regular} from './delivery.mjs'
import {count, maxBytes, photoSize, telegramHtml, validate} from './message.mjs'

const origin = 'http://127.0.0.1:19885'
const assets = new Map()
for (const file of ['index.html', 'editor.mjs', 'message.mjs', 'emoji-preview.mjs', 'lottie_light_canvas.min.js', 'editor.css', 'pattern.svg',
                    'buttons.css', 'palette.css', 'tokens.css', 'icons.svg']) {
  const base = ['buttons.css', 'palette.css', 'tokens.css', 'icons.svg'].includes(file) ? '../../shared/site/' : './'
  assets.set(file === 'index.html' ? '/' : '/' + file, {
    bytes:readFileSync(new URL(base + file, import.meta.url)),
    type:({html:'text/html', css:'text/css', svg:'image/svg+xml', mjs:'text/javascript', js:'text/javascript'})[file.split('.').at(-1)]
  })
}

// The simulator and the server-only adapter share one preparation path.
export function prepare(message, photo) {
  const problem = validate(message, photo)
  if (problem) throw Error(problem)
  const html = telegramHtml(message)
  const button = message.button
  return {
    parse_mode:'HTML',
    ...(photo ? {caption:html, photo} : {text:html}),
    ...(button && {reply_markup:{inline_keyboard:[[{text:button.label, url:button.url}]]}})
  }
}

export function simulate(message, photo) {
  const draft = prepare(message, photo)
  return {
    ok:true, type:draft.photo ? 'photo' : 'text', characters:count(message.text),
    bytes:Buffer.byteLength(message.text) + (draft.photo?.size ?? 0),
    url:draft.reply_markup?.inline_keyboard[0][0].url ?? null
  }
}

export function loadDraft(directory) {
  const dir = resolve(directory)
  if (realpathSync.native(dir) !== dir) throw Error()
  function read(name,limit) {
    const path = join(dir,name)
    regular(path,limit)
    return readFileSync(path)
  }
  const message = JSON.parse(read('message.json',280000).toString('utf8').replace(/^\uFEFF/,''))
  const bytes = read('photo.png',maxBytes)
  photoSize(Uint8Array.from(bytes).buffer,'image/png')
  prepare(message,true)
  const {text,entities,button} = message
  return {text,entities,button,png:bytes.toString('base64'),image:createHash('sha256').update(bytes).digest('hex')}
}

async function submission(req,action) {
  const length = Number(req.headers['content-length'])
  if (!Number.isSafeInteger(length) || length < 1 || length > maxBytes + 300000) throw Error()
  const type = req.headers['content-type']
  if (!/^multipart\/form-data;\s*boundary=[\w-]{1,70}$/i.test(type)) throw Error()
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const form = await new Response(Buffer.concat(chunks), {headers:{'Content-Type':type}}).formData()
  const keys = ['message','photo']
  if (action === 'self' || action === 'status') keys.push('request')
  if (action === 'send' || action === 'resume') keys.push('proof','reviewed')
  if (form.getAll('message').length !== 1 ||
      [...form.keys()].some(k => !keys.includes(k) || form.getAll(k).length !== 1)) throw Error()
  const raw = form.get('message')
  if (typeof raw !== 'string' || raw.length > 280000) throw Error()
  const message = JSON.parse(raw)
  if (Object.keys(message).some(k => !['text','entities','button'].includes(k))) throw Error()
  const photo = form.get('photo')
  if (photo !== null) {
    if (!(photo instanceof File) || photo.size > maxBytes) throw Error()
    photoSize(await photo.arrayBuffer(), photo.type)
  }
  const draft = prepare(message,photo)
  return {message,photo,draft,control:{request:form.get('request'),proof:form.get('proof'),reviewed:form.get('reviewed')}}
}

// Local preview can fetch sticker files without constructing Delivery, opening a
// ledger or exposing any of the live routes. Only use this checkout's main bot.
function localMedia() {
  if (process.env.NODE_DEBUG || process.env.NODE_DEBUG_NATIVE ||
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') return
  try {
    let token = process.env.TG_TOKEN_MAIN
    const root = resolve(import.meta.dirname,'../..')
    if (!token && root === resolve(root,'../../../.tmp/w/YTATS-005')) {
      token = parseEnv(readFileSync(resolve(root,'../../../default.env'),'utf8')).TG_TOKEN_MAIN
    }
    if (/^[1-9]\d{3,15}:[\w-]{20,200}$/.test(token ?? '')) return emojiFiles(telegramApi(token,true))
  } catch { /* Missing local configuration leaves the ordinary emoji visible. */ }
}

export function handler({draft,delivery,media=delivery && emojiFiles(delivery.api)}={}) {
  const boot = Buffer.from(JSON.stringify({draft,bot:delivery?.username,emoji:!!media})).toString('base64')
  const page = assets.get('/').bytes.toString('utf8').replace('<body>','<body data-boot="' + boot + '">')
  return async (req,res) => {
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Referrer-Policy','no-referrer')
    const reject = code => res.writeHead(code).end()
    const h = req.headers
    if (h.host !== '127.0.0.1:19885' || (h.origin !== undefined && h.origin !== origin)
        || ['cross-site','same-site'].includes(h['sec-fetch-site'])) return reject(403)
    if (media && req.method === 'GET' && req.url.startsWith('/emoji/')) {
      if (h['x-publisher'] !== 'local') return reject(403)
      try {
        const {type,bytes} = await media(req.url.slice(7))
        res.writeHead(200,{'Content-Type':type}).end(bytes)
      } catch { reject(404) }
      return
    }
    const asset = assets.get(req.url)
    if (req.method === 'GET' && asset) {
      res.writeHead(200, {'Content-Type':asset.type + '; charset=utf-8'}).end(req.url === '/' ? page : asset.bytes)
    } else if (req.method === 'POST' && (req.url === '/check' ||
        (delivery && ['/self','/send','/status','/resume'].includes(req.url)))) {
      if (h.origin !== origin || h['x-publisher'] !== 'local') return reject(403)
      try {
        const action = req.url.slice(1)
        const item = await submission(req,action)
        if (action !== 'check' && draft && !item.photo) throw Error()
        const result = action === 'check' ? simulate(item.message,item.photo)
          : await delivery.action(action,item,item.control)
        res.writeHead(200, {'Content-Type':'application/json'}).end(JSON.stringify(result))
      } catch { reject(400) }
    } else reject(404)
  }
}

function start() {
  const {values} = parseArgs({options:{live:{type:'boolean'},draft:{type:'string'}}})
  const draft = values.draft === undefined ? null : loadDraft(values.draft)
  if (values.live && (process.env.NODE_DEBUG || process.env.NODE_DEBUG_NATIVE ||
      process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0')) throw Error()
  const config = values.live ? liveSettings(process.env) : null
  const server = createServer({requestTimeout:15000, headersTimeout:10000})
  server.maxConnections = 24
  server.on('error', error => {
    console.error(origin, error.code)
    process.exitCode = 1
  })
  server.listen(19885,'127.0.0.1',()=>{
    try {
      // Acquire the single listener before opening the private journal.
      const delivery = config && new Delivery(config)
      server.on('request',handler({draft,delivery,media:config ? undefined : localMedia()}))
      console.log(origin, config ? 'LIVE' : 'LOCAL')
    } catch {
      server.close()
      console.error('Проверьте права на приватные файлы и целостность журнала.')
      process.exitCode = 1
    }
  })
}

if (import.meta.main) {
  try { start() } catch {
    console.error('Проверьте --draft, TG_TOKEN_MAIN, PUBLISHER_OWNER_CHAT_ID и PUBLISHER_BOT_USERNAME.')
    process.exitCode = 1
  }
}
