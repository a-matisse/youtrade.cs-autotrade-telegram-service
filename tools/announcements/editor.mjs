import {showPreview} from './emoji-preview.mjs'
import {pastedText, count, coveringMark, format, limit, maxBytes, normalize, photoSize, replaceRange, telegramHtml, validate, validateEntities, validUrl} from './message.mjs'

const $ = id => document.getElementById(id)
const editor = $('editor')
const boot = JSON.parse(new TextDecoder().decode(Uint8Array.fromBase64(document.body.dataset.boot)))
delete document.body.dataset.boot
let seedImage = null, proof = null, trialKey, phase, sending = false
if (boot.bot) {
  $('delivery').hidden = false
  document.querySelector('.mode').textContent = 'Рабочий режим · @' + boot.bot
}
const storageKey = 'ycs.announcement'
const undo = [], redo = []
let content = {text:'', entities:[]}
let selection = [0,0], before = null
let photo = null, loading = false, ticket = 0, busy = false, revision = 0
let storageWarning = false
// Unresolved intent survives edits and reloads. No photo bytes leave this page until check.
let photoPending = false
const needsPhoto = () => !!photo || photoPending
const blocked = () => loading || photoPending || !!validate(message(), needsPhoto())
const message = () => ({...content, button:$('fields').hidden ? null : {label:$('label').value, url:$('url').value}})

function save() {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({...message(), hadPhoto:needsPhoto(),seedImage}))
  } catch { storageWarning = true }
}

function refresh() {
  revision++
  trialKey = crypto.randomUUID()
  proof = phase = null
  $('progress').textContent = boot.bot && boot.draft && !photo ? 'Для отправки этого объявления нужна шапка.' : ''
  updateDelivery()
  $('result').textContent = ''
  const data = message()
  const problem = validate(data, needsPhoto())
  const size = count(data.text)
  const max = limit(needsPhoto())
  $('counter').textContent = size + ' / ' + max
  $('counter').classList.toggle('over', size > max)
  $('title').textContent = needsPhoto() ? 'Подпись к фото' : 'Текст сообщения'
  showPreview($('preview'), telegramHtml(content, true), boot.emoji)
  $('toggle').textContent = data.button ? 'Удалить' : 'Добавить'
  $('cta').hidden = !data.button?.label.trim()
  $('cta').textContent = data.button?.label ?? ''
  $('destination').textContent = data.button?.url ?? ''
  $('error').textContent = data.text || data.button ? problem : ''
  $('check').disabled = busy || blocked()
  $('keepPhoto').hidden = !photoPending || loading || !photo
  $('withoutPhoto').hidden = !photoPending || loading || !!photo
  $('copy').disabled = !data.text.trim()
  $('remove').hidden = !photo
  $('choose').textContent = photo ? 'Заменить' : 'Выбрать'
  $('photoName').textContent = photo?.name || 'Фото к сообщению'
  $('hint').textContent = photo ? 'Фото хранится до обновления страницы' : 'Вставьте или перетащите JPEG / PNG до 10 МБ'
  $('undo').disabled = !undo.length
  $('redo').disabled = !redo.length
  $('info').textContent = storageWarning ? 'Хранилище недоступно. Черновик сохранён только в памяти.' : ''
  pressed()
}

function changed() {
  save()
  refresh()
}

function pressed() {
  const [a,b] = selection
  for (const button of document.querySelectorAll('[data-mark]')) {
    button.setAttribute('aria-pressed', !!coveringMark(content.text,content.entities,a,b,button.dataset.mark))
  }
}

function remember() {
  const s = getSelection()
  if (!s.rangeCount || !editor.contains(s.anchorNode) || !editor.contains(s.focusNode)) return
  const range = s.getRangeAt(0)
  const prefix = range.cloneRange()
  prefix.selectNodeContents(editor)
  prefix.setEnd(range.startContainer, range.startOffset)
  const start = prefix.toString().length
  selection = [start, start + range.toString().length]
  pressed()
}

function render(focus = true) {
  editor.innerHTML = telegramHtml(content, true)
  if (!focus) return
  editor.focus({preventScroll:true})
  const position = offset => {
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT)
    for (let node; (node = walker.nextNode());) {
      if (node.length >= offset) return [node,offset]
      offset -= node.length
    }
    return [editor,editor.childNodes.length]
  }
  const range = new Range()
  range.setStart(...position(selection[0]))
  range.setEnd(...position(selection[1]))
  const s = getSelection()
  s.removeAllRanges()
  s.addRange(range)
  const box = range.getBoundingClientRect()
  const bounds = editor.getBoundingClientRect()
  if (box.height && box.bottom > bounds.bottom) editor.scrollTop += box.bottom - bounds.bottom + 12
  if (box.height && box.top < bounds.top) editor.scrollTop -= bounds.top - box.top + 12
}

document.addEventListener('selectionchange', remember)
function commit(next, range) {
  undo.push({content,selection})
  if (undo.length > 100) undo.shift()
  redo.length = 0
  content = next
  selection = range
  render()
  changed()
}
function historyStep(from, to) {
  if (!from.length) return
  to.push({content,selection})
  ;({content,selection} = from.pop())
  render()
  changed()
}

function atomicRange(start,end) {
  for (const m of content.entities) {
    if (m.type !== 'custom_emoji') continue
    const right = m.offset + m.length
    if (m.offset < start && start < right) start = start === end ? right : m.offset
    if (m.offset < end && end < right) end = right
  }
  return [start,end]
}

function edit(start, end, inserted, marks=[]) {
  ;[start,end] = atomicRange(start,end)
  const text = content.text.slice(0,start) + inserted + content.text.slice(end)
  const shifted = marks.map(m=>({...m,offset:start+m.offset}))
  const entities = normalize(text, replaceRange(content.entities,start,end,inserted.length).concat(shifted))
  const caret = start + inserted.length
  commit({text,entities}, [caret,caret])
}

editor.onbeforeinput = event => {
  remember()
  before = selection
  if (event.cancelable && !event.isComposing && ['deleteContentBackward','deleteContentForward'].includes(event.inputType)) {
    const [a,b] = selection
    const back = event.inputType === 'deleteContentBackward'
    const hit = content.entities.find(m=>m.type==='custom_emoji' &&
      m.offset < (b + Number(a===b && !back)) && m.offset + m.length > (a - Number(a===b && back)))
    if (hit) {
      event.preventDefault()
      if (a===b) edit(hit.offset,hit.offset+hit.length,'')
      else edit(a,b,'')
      return
    }
  }
  if (['insertParagraph','insertLineBreak','insertText'].includes(event.inputType) && !event.isComposing && event.cancelable) {
    event.preventDefault()
    edit(...selection, event.inputType === 'insertText' ? event.data ?? '' : '\n')
  }
}
// Native deletion, input methods and mobile replacement can edit a different range.
function reconcile() {
  const old = content.text, value = editor.textContent
  if (old === value) { render(); return }
  let a = Math.min(before?.[0] ?? old.length, old.length, value.length)
  while (a && old.slice(0,a) !== value.slice(0,a)) a--
  let b = old.length, c = value.length
  while (b > a && c > a && old[b-1] === value[c-1]) { b--; c-- }
  if (before) selection = before
  edit(a,b,value.slice(a,c))
  before = null
}
editor.oninput = e => { if (!e.isComposing) reconcile() }
editor.oncompositionend = reconcile

function mark(type, url) {
  const [a,b] = atomicRange(...selection)
  if (!content.text.slice(a,b).trim()) {
    $('info').textContent = 'Сначала выделите текст'
    return
  }
  if (type === 'text_link' && url === undefined) {
    $('inlineUrl').value = coveringMark(content.text,content.entities,a,b,type)?.url ?? ''
    $('unlink').hidden = !$('inlineUrl').value
    $('linkError').textContent = ''
    $('linkDialog').showModal()
    $('inlineUrl').focus()
    return
  }
  commit({...content, entities:format(content.text, content.entities, a,b,type,url)}, selection)
}
for (const button of $('toolbar').querySelectorAll('button')) {
  button.className = 'site-control site-control--quiet site-control--large'
  button.onmousedown = e => e.preventDefault()
  if (button.dataset.mark) button.onclick = () => mark(button.dataset.mark)
}
$('more').onclick = () => {
  $('extra').hidden = !$('extra').hidden
  $('more').setAttribute('aria-expanded', !$('extra').hidden)
}
$('undo').onclick = () => historyStep(undo,redo)
$('redo').onclick = () => historyStep(redo,undo)
$('cancel').onclick = () => $('linkDialog').close()
$('apply').onclick = () => {
  const url = $('inlineUrl').value
  if (!validUrl(url)) {
    $('linkError').textContent = 'Нужна HTTPS-ссылка без личных данных и кодов'
    return
  }
  $('linkDialog').close()
  mark('text_link',url)
}
$('inlineUrl').onkeydown = event => { if (event.key === 'Enter') $('apply').click() }
$('unlink').onclick = () => { $('linkDialog').close(); mark('text_link',null) }

editor.onkeydown = event => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return
  const type = ({KeyB:'bold', KeyI:'italic', KeyU:'underline', KeyK:'text_link', KeyX:event.shiftKey && 'strikethrough'})[event.code]
  if (type) {
    event.preventDefault()
    remember()
    mark(type)
  } else if (['KeyZ','KeyY'].includes(event.code)) {
    event.preventDefault()
    if (event.shiftKey || event.code === 'KeyY') historyStep(redo,undo)
    else historyStep(undo,redo)
  }
}

function setPhoto(file, url) {
  const img = $('photo')
  if (photo) URL.revokeObjectURL(img.src)
  seedImage = null
  photo = file
  photoPending = false
  img.hidden = !file
  if (file) img.src = url
  else img.removeAttribute('src')
  $('photoError').textContent = ''
}
async function loadPhoto(files,seed=null) {
  const request = ++ticket
  // A failed replacement must not silently restore the old seed on reload.
  seedImage = seed
  loading = photoPending = true
  $('photoError').textContent = ''
  changed()
  let url
  try {
    const file = files[0]
    if (files.length !== 1 || file.size > maxBytes) throw Error()
    photoSize(await file.arrayBuffer(), file.type)
    const image = new Image()
    image.src = url = URL.createObjectURL(file)
    await image.decode()
    if (request !== ticket) return
    setPhoto(file,url)
    seedImage = seed
    url = null
  } catch {
    if (request === ticket) {
      seedImage = null
      const state = photo ? 'Замена не удалась. В превью прежнее фото.' : 'Фото не загружено.'
      $('photoError').textContent = state + ' Выберите одно JPEG или PNG до 10 МБ. Сумма сторон до 10 000 px, пропорции до 20∶1.'
    }
  } finally {
    if (url) URL.revokeObjectURL(url)
    if (request === ticket) { loading = false; changed() }
  }
}
$('choose').onclick = () => $('file').click()
$('file').onchange = () => {
  if ($('file').files.length) loadPhoto([...$('file').files])
  $('file').value = ''
}
$('keepPhoto').onclick = () => {
  if (!photo || loading) return
  photoPending = false
  $('photoError').textContent = ''
  changed()
}
$('withoutPhoto').onclick = $('remove').onclick = () => {
  ticket++
  loading = false
  setPhoto(null)
  changed()
}
document.ondragover = e => { e.preventDefault(); $('drop').classList.add('drag') }
document.ondragleave = () => $('drop').classList.remove('drag')
document.ondrop = e => {
  e.preventDefault()
  $('drop').classList.remove('drag')
  if (e.dataTransfer.files.length) loadPhoto(e.dataTransfer.files)
}
document.onpaste = e => {
  if (e.clipboardData.files.length) {
    e.preventDefault()
    loadPhoto(e.clipboardData.files)
  } else if (editor.contains(e.target)) {
    e.preventDefault()
    remember()
    const {text,entities} = pastedText(e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n'))
    edit(...selection,text,entities)
  }
}

function buttonFields(button) {
  $('fields').hidden = !button
  $('label').value = button?.label ?? ''
  $('url').value = button?.url ?? ''
}
$('toggle').onclick = () => {
  buttonFields($('fields').hidden ? {} : null)
  changed()
  if (!$('fields').hidden) $('label').focus()
}
$('label').oninput = $('url').oninput = changed
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(content.text)
    $('result').textContent = 'Текст скопирован без кнопки'
  } catch { $('result').textContent = 'Нет доступа к буферу. Выделите и скопируйте текст вручную.' }
}
$('clear').onclick = () => {
  undo.length = redo.length = 0
  selection = [0,0]
  before = null
  content = {text:'',entities:[]}
  buttonFields(null)
  $('inlineUrl').value = ''
  ticket++
  loading = false
  setPhoto(null)
  try { sessionStorage.removeItem(storageKey) } catch { storageWarning = true }
  render()
  refresh()
}

function submission() {
  const form = new FormData()
  form.set('message', JSON.stringify(message()))
  if (photo) form.set('photo', photo, photo.type === 'image/png' ? 'photo.png' : 'photo.jpg')
  return form
}

function updateDelivery() {
  const invalid = sending || blocked() || !!(boot.draft && !photo)
  $('self').disabled = invalid || ['ready','running','done','paused','unknown','awaiting'].includes(phase)
  $('status').disabled = invalid
  $('confirm').hidden = !proof || invalid
  if ($('confirm').hidden) $('reviewed').checked = false
  $('send').disabled = $('confirm').hidden || !$('reviewed').checked
}

function showDelivery(r) {
  phase = r.trial === 'unknown' && r.phase === 'idle' ? 'unknown' : r.phase
  proof = r.proof
  const reasons = {
    source:'Не удалось проверить получателей. Проверьте подключение к БД и исключения на сервере.',
    empty:'После исключений нет получателей.',
    wait:'Ограничение частоты. Проверьте статус позже.',
    journal:'Ошибка журнала. Остановите панель и проверьте файл.',
    unknown:'Есть неподтверждённая попытка. Она не будет повторена.',
    emojiRights:'Telegram не разрешил этому боту отправлять пользовательские эмодзи. Рассылка остановлена.',
    emoji:'Telegram не подтвердил пользовательские эмодзи. Проверьте право бота отправлять их и правильность ID.',
    failed:'Проверьте настройки бота перед продолжением.'
  }
  const labels = {
    none:'Сначала отправьте себе.', sent:'Проба доставлена.', blocked:'Бот не может написать владельцу.',
    unknown:'Исход пробы неизвестен. Не повторяйте отправку. Проверьте Telegram.',
    waiting:'Лимит запросов. Подождите перед повторной пробой.', failed:'Проба отклонена.'
  }
  const lines = ['@' + r.bot + ' · ' + labels[r.trial], r.url || 'Без кнопки']
  if (r.counts) {
    const c = r.counts
    lines.push(({running:'Рассылка идёт',paused:'Приостановлено',done:'Рассылка завершена'})[phase] + ' · всего ' + r.total)
    lines.push('Доставлено ' + c.sent + ' · осталось ' + c.pending + ' · пропущено ' + c.skipped +
      ' · блокировок ' + c.blocked + ' · отказов ' + c.failed + ' · без подтверждения ' + c.unknown)
  } else if (r.trial === 'sent') {
    lines.push(phase === 'ready' ? 'Получателей без владельца: ' + r.total :
      r.reason ? 'Рассылка недоступна.' : 'Для нового подтверждения повторите пробу.')
  }
  if (r.reason) lines.push(reasons[r.reason])
  if (r.trial === 'sent' && r.phase === 'idle' && ['source','empty'].includes(r.reason)) {
    phase = 'awaiting'
    lines.push('Нажмите «Проверить статус», чтобы повторить чтение без новой пробы.')
  }
  $('progress').textContent = lines.join('\n')
  $('instructions').textContent = phase === 'paused' ? 'Проверил результаты. Продолжить только оставшиеся отправки.' :
    r.url ? 'Проверил сообщение на телефоне и открыл кнопку в Telegram.' : 'Проверил сообщение на телефоне в Telegram.'
  $('send').textContent = phase === 'paused' ? 'Продолжить (' + r.counts.pending + ')' : 'Разослать всем (' + r.total + ')'
}

async function deliver(action,event) {
  if (!boot.bot || sending || event.detail > 1 || event.currentTarget.disabled) return
  const snapshot = revision
  const form = submission()
  if (action === 'self' || action === 'status') form.set('request',trialKey)
  if (action === 'send' || action === 'resume') {
    if (!$('reviewed').checked || !proof) return
    form.set('proof',proof)
    form.set('reviewed','yes')
  }
  proof = null
  sending = true
  updateDelivery()
  $('progress').textContent = 'Ожидаем ответ…'
  try {
    const response = await fetch('/'+action,{method:'POST',headers:{'X-Publisher':'local'},body:form,
      credentials:'omit', redirect:'error', signal:AbortSignal.timeout(150000)})
    if (!response.ok) throw Error()
    const r = await response.json()
    if (revision !== snapshot) return
    if (action === 'self' && ['failed','blocked','waiting'].includes(r.trial)) trialKey = crypto.randomUUID()
    showDelivery(r)
  } catch {
    if (revision === snapshot) $('progress').textContent =
      'Нет подтверждения. Проверьте статус и настройки. Не повторяйте отправку вслепую.'
  } finally {
    sending = false
    updateDelivery()
  }
}
$('self').onclick = e => deliver('self',e)
$('status').onclick = e => deliver('status',e)
$('send').onclick = e => deliver(phase === 'paused' ? 'resume' : 'send',e)
$('reviewed').onchange = updateDelivery

$('check').onclick = async event => {
  if (busy || event.detail > 1 || blocked()) return
  const snapshot = revision
  busy = $('check').disabled = true
  $('result').textContent = 'Проверяем…'
  const form = submission()
  try {
    const response = await fetch('/check',{method:'POST',headers:{'X-Publisher':'local'},body:form,
      credentials:'omit', redirect:'error', signal:AbortSignal.timeout(15000)})
    if (!response.ok) throw Error()
    const r = await response.json()
    if (!r.ok || r.url !== (message().button?.url ?? null)) throw Error()
    if (revision === snapshot) $('result').textContent = [
      'Проверка пройдена', r.type === 'photo' ? 'фото с подписью' : 'текст',
      r.characters + ' симв.', r.bytes + ' Б', r.url ? 'с кнопкой' : 'без кнопки'
    ].join(' · ')
  } catch {
    if (revision === snapshot) $('result').textContent = 'Проверка не удалась. Проверьте локальный сервер и повторите.'
  } finally {
    setTimeout(() => {
      busy = false
      $('check').disabled = blocked()
    }, 450)
  }
}

let saved
try { saved = JSON.parse(sessionStorage.getItem(storageKey)) } catch { storageWarning = true }
let fillPhoto = false
try {
  if (saved) {
    if (typeof saved.text !== 'string' || !Array.isArray(saved.entities)) throw Error()
    const restored = {text:saved.text, entities:saved.entities}
    // Never inject an unvalidated tag or URL from browser storage.
    if (validateEntities(saved.text, saved.entities)) restored.entities = []
    content = pastedText(restored.text,restored.entities)
    buttonFields(saved.button)
    photoPending = saved.hadPhoto === true
    fillPhoto = photoPending && !!boot.draft && boot.draft.image === saved.seedImage
    if (content.text !== saved.text && !fillPhoto) save()
    if (photoPending && !fillPhoto) $('photoError').textContent = 'Текст восстановлен. Добавьте фото заново.'
  } else if (boot.draft) {
    content = {text:boot.draft.text,entities:boot.draft.entities}
    buttonFields(boot.draft.button)
    fillPhoto = true
  }
} catch { storageWarning = true }
render(false)
if (fillPhoto) {
  const file = new File([Uint8Array.fromBase64(boot.draft.png)],'photo.png',{type:'image/png'})
  delete boot.draft.png
  loadPhoto([file],boot.draft.image)
} else refresh()
