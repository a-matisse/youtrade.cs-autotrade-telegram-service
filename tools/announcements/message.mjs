export const styles = {
  bold: 'b', italic: 'i', underline: 'u', strikethrough: 's',
  spoiler: 'tg-spoiler', blockquote: 'blockquote', code: 'code', text_link: 'a', custom_emoji: 'tg-emoji'
}
export const count = text => Array.from(text).length
export const limit = photo => photo ? 1024 : 4096
export const maxBytes = 10_000_000

export const emojiId = id => typeof id === 'string' && /^[1-9]\d{0,18}$/.test(id)
  && (id.length < 19 || id <= '9223372036854775807')

const fallback = value => /^(?:\p{RGI_Emoji}|\p{Extended_Pictographic}\uFE0F?)$/v.test(value)

// Parse only literal Telegram tags in plain text. All other markup stays escaped.
export function pastedText(input, previous=[]) {
  const tags = /<tg-emoji\s+emoji-id=(["'])([1-9]\d{0,18})\1\s*>([^<>\r\n]{1,40})<\/tg-emoji>/gu
  let text = '', cursor = 0
  const entities = []
  for (const match of input.matchAll(tags)) {
    const [, , id, value] = match
    if (!emojiId(id) || !fallback(value)) continue
    // Older panels saved these tags literally. Remove just the delimiters so
    // formatting on the fallback character and following text keeps its offsets.
    const start = text.length + match.index - cursor
    const end = start + match[0].length
    if (previous.some(m=>m.type==='custom_emoji' && m.offset<end && m.offset+m.length>start)) continue
    if (previous.length) {
      const close = end - '</tg-emoji>'.length
      previous = replaceRange(previous,close,end,0)
      previous = replaceRange(previous,start,close-value.length,0)
    }
    text += input.slice(cursor,match.index)
    entities.push({type:'custom_emoji',offset:text.length,length:value.length,custom_emoji_id:id})
    text += value
    cursor = match.index + match[0].length
  }
  text += input.slice(cursor)
  if (!entities.length) return {text,entities:previous}
  return {text,entities:previous.length ? normalize(text,previous.concat(entities)) : entities}
}

export function validUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || !/^https:\/\/[^/?#@]+/i.test(value)
      || /[\s\\<>"\u0000-\u001f\u007f]|%(?![\da-f]{2})/i.test(value)) return false
  try {
    const u = new URL(value)
    const path = decodeURIComponent(u.pathname)
    if (u.username || u.password || !u.hostname.includes('.') || u.hostname.includes('..')
        || /[\u0000-\u001f\u007f]/.test(decodeURIComponent(value))) return false
    const rewind = /(?:^|[./_-])rewind(?:[./_-]|$)/i.test(u.hostname + path)
    for (const [key, val] of u.searchParams) {
      if (/token|secret|password|chat_id|userid|user_id|session|email|^(?:auth|code|key|id|tg|ref|start)$|_key$/i.test(key)) return false
      if (rewind && !(key === 'src' && /^(bot|group|share)$/.test(val)
          || key === 'lang' && /^[a-z]{2}(-[A-Z]{2})?$/.test(val)
          || /^utm_(campaign|medium|source)$/.test(key) && /^[a-z][a-z_-]{0,32}\d{0,4}$/i.test(val))) return false
    }
    return !rewind || (u.searchParams.getAll('src').length <= 1
      && !/[%@]|[0-9]{5,}|[?=&]/.test(path)
      && (!u.hash || /^#[a-z][a-z_-]{0,31}\d{0,2}$/i.test(u.hash)))
  } catch { return false }
}

export function compatible(a, b) {
  const structural = ['text_link', 'blockquote']
  return a !== b && a !== 'code' && b !== 'code'
    && !(structural.includes(a) && structural.includes(b))
}

// A single style can span several HTML siblings. Treat only a gap with
// visible text (or a different link destination) as a break in the selection.
export function coveringMark(text, entities, start, end, type) {
  const selected = text.slice(start, end).trimEnd()
  if (!selected) return
  let cursor = start, first
  for (const mark of entities) {
    const right = mark.offset + mark.length
    if (mark.type !== type || right <= cursor) continue
    if (mark.offset > cursor && text.slice(cursor, mark.offset).trim()) return
    if (mark.offset >= start + selected.length || (first && first.url !== mark.url)) return
    first ??= mark
    cursor = right
    if (cursor >= start + selected.length) return first
  }
}

// Rejoin runs split by earlier nesting before imposing a canonical stack.
// Keep links and quotes whole even if decoration crosses either boundary.
function runs(marks) {
  const joined = []
  const last = new Map()
  for (const m of [...marks].sort((a,b) => a.offset - b.offset)) {
    const prev = last.get(m.type)
    if (m.type !== 'custom_emoji' && prev && prev.url === m.url && prev.offset + prev.length === m.offset) {
      prev.length += m.length
    } else {
      const run = {...m}
      last.set(m.type,run)
      joined.push(run)
    }
  }
  const structural = m => m.type === 'custom_emoji' ? -1 : Number(['text_link','blockquote'].includes(m.type))
  return joined.sort((a,b) => structural(b) - structural(a) || a.offset - b.offset
    || b.length - a.length || a.type.localeCompare(b.type))
}

// JS string indices and the selection API both use UTF-16 code units.
export function normalize(text, marks) {
  marks = runs(marks)
  const points = [...new Set(marks.flatMap(m => [m.offset, m.offset + m.length]))].sort((a,b) => a-b)
  const result = []
  let stack = []
  for (const [i, start] of points.slice(0, -1).entries()) {
    const end = points[i + 1]
    let active = marks.filter(m => m.offset <= start && m.offset + m.length >= end)
    // Preserve the atomic emoji and split incompatible wrappers around it.
    if (active.some(m=>m.type === 'custom_emoji')) active = active.filter(m=>!['code','text_link'].includes(m.type))
    const next = []
    for (const mark of active) {
      const prev = stack[next.length]
      if (mark.type !== 'custom_emoji' && prev && prev.type === mark.type && prev.url === mark.url) {
        prev.length = end - prev.offset
        next.push(prev)
      } else {
        stack = stack.slice(0, next.length)
        const created = {...mark, offset:start, length:end-start}
        result.push(created)
        next.push(created)
      }
    }
    stack = next
  }
  for (const m of result) m.length = text.slice(m.offset, m.offset + m.length).trimEnd().length
  return result.filter(m => m.length)
}

export function format(text, entities, start, end, type, url) {
  const remove = coveringMark(text, entities, start, end, type)
  const marks = []
  for (const m of entities) {
    const right = m.offset + m.length
    if (m.type === 'custom_emoji' || right <= start || end <= m.offset || compatible(type, m.type)) marks.push(m)
    else {
      if (m.offset < start) marks.push({...m, length:start - m.offset})
      if (end < right) marks.push({...m, offset:end, length:right - end})
    }
  }
  if (!remove || url) marks.push({type, offset:start, length:end-start, ...(url && {url})})
  return normalize(text, marks)
}

export function replaceRange(entities, start, end, inserted) {
  const delta = inserted - (end - start)
  return entities.flatMap(m => {
    const right = m.offset + m.length
    if (right <= start) return [m]
    if (m.offset >= end) return [{...m, offset:m.offset + delta}]
    if (m.type === 'custom_emoji' || (m.offset >= start && right <= end)) return []
    const left = Math.min(m.offset, start)
    return [{...m, offset:left, length:Math.max(end, right) + delta - left}]
  })
}

export function validate({text, entities, button}, photo) {
  if (typeof text !== 'string' || !text.isWellFormed() || /[\u0000-\u0008\u000b-\u001f]/.test(text)
      || !text.trim()) return 'Введите текст сообщения'
  if (count(text) > limit(photo)) return 'Превышен лимит на ' + (count(text) - limit(photo)) + ' симв.'
  if (button !== null && (!button || typeof button.label !== 'string' || !button.label.trim()
      || button.label.length > 128 || /[\r\n]/.test(button.label) || !validUrl(button.url)))
    return 'Укажите надпись и полный HTTPS-адрес без личных данных и кодов'
  if (Array.isArray(entities) && entities.length > 100) return 'Допустимо до 100 выделений'
  return validateEntities(text, entities)
}

export function validateEntities(text, entities) {
  if (!Array.isArray(entities)) return 'Проверьте форматирование'
  const stack = []
  const boundary = n => !/[\uDC00-\uDFFF]/.test(text.charAt(n))
  let previous = 0
  for (const m of entities) {
    const {type, offset, length, url} = m ?? {}
    const end = offset + length
    while (stack.length && stack.at(-1).end <= offset) stack.pop()
    if (!Number.isInteger(offset) || !Number.isInteger(length) || offset < previous || length <= 0
        || end > text.length || !boundary(offset) || !boundary(end)
        || typeof type !== 'string' || !Object.hasOwn(styles, type)
        || (type === 'text_link' ? !validUrl(url) : url !== undefined)
        || (type === 'custom_emoji' ? !emojiId(m.custom_emoji_id) || !fallback(text.slice(offset,end))
          || stack.some(s=>s.type==='text_link') : m.custom_emoji_id !== undefined)
        || stack.at(-1)?.type === 'custom_emoji'
        || stack.some(s => end > s.end || !compatible(s.type, type))) return 'Проверьте форматирование и ссылки'
    stack.push({type, end})
    previous = offset
  }
  return ''
}

// Generate only known tags. The client and the simulator use the same escaped representation.
export function telegramHtml({text, entities}, preview = false) {
  const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
  const stack = []
  let html = '', index = 0
  function advance(end) {
    while (stack.length && stack.at(-1).end <= end) {
      const m = stack.pop()
      html += escape(text.slice(index, m.end)) + '</' + m.tag + '>'
      index = m.end
    }
    html += escape(text.slice(index, end))
    index = end
  }
  for (const m of entities) {
    advance(m.offset)
    const tag = styles[m.type]
    const attr = tag === 'a' ? (preview ? ' title="' : ' href="') + escape(m.url) + '"'
      : tag === 'tg-emoji' ? ' emoji-id="' + escape(m.custom_emoji_id) + '"' : ''
    html += '<' + tag + attr + '>'
    stack.push({tag, end:m.offset + m.length})
  }
  advance(text.length)
  return html
}

export function photoSize(buffer, type) {
  if (!buffer.byteLength || buffer.byteLength > maxBytes) throw Error()
  const view = new DataView(buffer)
  const u16 = i => view.getUint16(i)
  const u32 = i => view.getUint32(i)
  let w, h
  if (type === 'image/png' && u32(0) === 0x89504e47 && u32(4) === 0x0d0a1a0a
      && u32(8) === 13 && u32(12) === 0x49484452 && u32(buffer.byteLength-8) === 0x49454e44) {
    w = u32(16)
    h = u32(20)
    let data = false
    for (let i = 8; i < buffer.byteLength;) {
      if (u32(i+4) === 0x6163544c) throw Error()
      if (u32(i+4) === 0x49444154 && u32(i)) data = true
      i += u32(i) + 12
      if (i > buffer.byteLength) throw Error()
    }
    if (!data) throw Error()
  } else if (type === 'image/jpeg' && u16(0) === 0xffd8 && u16(buffer.byteLength-2) === 0xffd9) {
    let i = 2
    while (i < buffer.byteLength) {
      if (view.getUint8(i++) !== 255) throw Error()
      while (view.getUint8(i) === 255) i++
      const marker = view.getUint8(i++)
      if (marker === 0xda) break
      if ([192,193,194].includes(marker)) {
        h = u16(i+3)
        w = u16(i+5)
      }
      const length = u16(i)
      if (length < 2) throw Error()
      i += length
    }
    if (i >= buffer.byteLength) throw Error()
  }
  if (!w || !h || w+h > 10000 || Math.max(w,h) > 20*Math.min(w,h)) throw Error()
  return [w,h]
}
