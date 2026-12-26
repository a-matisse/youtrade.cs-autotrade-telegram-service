import {useChoice} from '../hooks/preferences'
import {useApiData} from '../hooks/useApiData'
import {Fragment, useCallback, useEffect, useRef, useState} from 'react'
import {documentApi, landingApi, type DocumentAcceptance} from '../api/services'
import {useAuth} from '../auth/authState'
import '../landing.css'
import '../offers-document.css'
import {useNotifications} from '../components/ui/notifications'

const deferredDocumentTypes = new Set(['CLIENT_EXCHANGE_TERMS', 'OPERATOR_EXCHANGE_TERMS', 'YCS_REFERRAL_PARTNER_TERMS'])
const contractDocumentTypes = new Set(['YCS_SERVICE_TERMS', 'YCS_PAYMENT_TERMS', 'YCS_REFUND_POLICY'])

type DocumentLocale = 'ru' | 'en' | 'ka'
const locales: DocumentLocale[] = ['ru', 'en', 'ka']
const documentNames: Record<DocumentLocale, Record<string, string>> = {
  ru: {
    YCS_SERVICE_TERMS: 'Условия использования Y.CS',
    YCS_PAYMENT_TERMS: 'Условия оплаты услуг Y.CS',
    YCS_REFUND_POLICY: 'Правила возврата средств',
    YCS_PRIVACY_POLICY: 'Политика обработки персональных данных',
    YCS_REFERRAL_PARTNER_TERMS: 'Условия для реферальных партнёров',
  },
  en: {
    YCS_SERVICE_TERMS: 'Y.CS Terms of Service',
    YCS_PAYMENT_TERMS: 'Y.CS Payment Terms',
    YCS_REFUND_POLICY: 'Refund Policy',
    YCS_PRIVACY_POLICY: 'Privacy Policy',
    YCS_REFERRAL_PARTNER_TERMS: 'Referral Partner Terms',
  },
  ka: {
    YCS_SERVICE_TERMS: 'Y.CS-ის მომსახურების პირობები',
    YCS_PAYMENT_TERMS: 'Y.CS-ის გადახდის პირობები',
    YCS_REFUND_POLICY: 'თანხის დაბრუნების წესები',
    YCS_PRIVACY_POLICY: 'პერსონალურ მონაცემთა დაცვის პოლიტიკა',
    YCS_REFERRAL_PARTNER_TERMS: 'რეფერალური პარტნიორების პირობები',
  },
}
const labels = {
  ru: {documents: 'Документы', title: 'Оферты и условия', back: 'На главную', available: 'Доступные документы',
    version: 'Версия', published: 'Опубликовано', draft: 'Проект', publishedDocument: 'Опубликованный документ',
    draftDocument: 'Проект документа', language: 'Язык', loading: 'Загрузка документов…', loadError: 'Не удалось загрузить документы',
    choose: 'Выберите документ', accepted: 'Документ принят', accepting: 'Сохраняем согласие…', accept: 'Принять условия',
    saveError: 'Не удалось сохранить согласие', acceptanceError: 'Не удалось загрузить ваши согласия',
    empty: 'Доступных документов пока нет', retry: 'Повторить', fallback: 'Перевод недоступен. Ниже документ на языке оригинала.'},
  en: {documents: 'Documents', title: 'Offers and terms', back: 'Home', available: 'Available documents',
    version: 'Version', published: 'Published', draft: 'Draft', publishedDocument: 'Published document',
    draftDocument: 'Draft document', language: 'Language', loading: 'Loading documents…', loadError: 'Could not load documents',
    choose: 'Select a document', accepted: 'Document accepted', accepting: 'Saving acceptance…', accept: 'Accept terms',
    saveError: 'Could not save acceptance', acceptanceError: 'Could not load your acceptances',
    empty: 'No documents available yet', retry: 'Retry', fallback: 'Translation unavailable. The original language is shown.'},
  ka: {documents: 'დოკუმენტები', title: 'ოფერტები და პირობები', back: 'მთავარზე', available: 'ხელმისაწვდომი დოკუმენტები',
    version: 'ვერსია', published: 'გამოქვეყნებულია', draft: 'პროექტი', publishedDocument: 'გამოქვეყნებული დოკუმენტი',
    draftDocument: 'დოკუმენტის პროექტი', language: 'ენა', loading: 'დოკუმენტები იტვირთება…', loadError: 'დოკუმენტები ვერ ჩაიტვირთა',
    choose: 'აირჩიეთ დოკუმენტი', accepted: 'დოკუმენტი მიღებულია', accepting: 'თანხმობა ინახება…', accept: 'პირობების მიღება',
    saveError: 'თანხმობა ვერ შეინახა', acceptanceError: 'თქვენი თანხმობები ვერ ჩაიტვირთა',
    empty: 'დოკუმენტები ჯერ არ არის', retry: 'ხელახლა', fallback: 'თარგმანი მიუწვდომელია. ნაჩვენებია ორიგინალი.'},
}

function InlineText({text}: {text: string}) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)]+\)|https?:\/\/[^\s)]+)/g).filter(Boolean)
  return <>{parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/)
    if (link) return <a key={index} href={link[2]} target="_blank" rel="noreferrer">{link[1]}</a>
    if (part.startsWith('http')) return <a key={index} href={part} target="_blank" rel="noreferrer">{part}</a>
    return <Fragment key={index}>{part}</Fragment>
  })}</>
}

function DocumentText({content}: {content: string}) {
  return <div className="document-content">{content.split(/\r?\n/).map((line, index) => {
    const heading = line.match(/^(#{1,3})\s+(.+)/)
    const clause = line.match(/^(\d+)\.\s+(.+)/)
    if (heading?.[1] === '#') return <h1 key={index}><InlineText text={heading[2]}/></h1>
    if (heading) return <h2 className="document-section-title" key={index}><InlineText text={heading[2]}/></h2>
    if (clause) return <div className="document-clause" key={index}><span>{clause[1]}</span><p><InlineText text={clause[2]}/></p></div>
    if (!line.trim()) return <div className="document-space" key={index}/>
    return <p key={index}><InlineText text={line}/></p>
  })}</div>
}

export function OffersPage() {
  const {user} = useAuth()
  return <Documents key={user?.id ?? 'guest'} signedIn={!!user}/>
}

function Documents({signedIn}: {signedIn: boolean}) {
  const [locale, setLocale] = useChoice<DocumentLocale>('public', 'locale', 'ru', value => locales.some(item => item === value))
  const [selectedType, setSelectedType] = useChoice<string>('public', 'document', '', value => !!value, 'tab')
  const t = labels[locale]
  const load = useCallback((signal: AbortSignal) => landingApi.documents(locale, signal), [locale])
  const {data, error, loading, reload} = useApiData(load)
  const documents = (data ?? []).filter(item => !deferredDocumentTypes.has(item.type))
  const approvals = useApiData(documentApi.acceptances, undefined, signedIn)
  const [saved, setSaved] = useState<DocumentAcceptance[]>([])
  const [accepting, setAccepting] = useState(false)
  const {error: notifyError, dismiss} = useNotifications()
  const documentTab = useRef(0)

  function changeTab() {
    documentTab.current++
    dismiss()
  }

  useEffect(() => {
    if (error) notifyError(t.loadError)
  }, [error, notifyError, t])
  useEffect(() => {
    if (approvals.error) notifyError(t.acceptanceError)
  }, [approvals.error, notifyError, t])

  const selected = documents.find(item => item.type === selectedType) ?? documents.find(item => item.published) ?? documents[0]
  const contract = selected?.published && selected.locale === locale && contractDocumentTypes.has(selected.type)
    && !!selected.version && !!selected.contentHash
  const matches = (item: DocumentAcceptance) => item.type === selected.type
    && item.version === selected.version && item.contentHash === selected.contentHash
  const accepted = selected && (saved.some(matches) || approvals.data?.data.some(matches))

  async function acceptSelected() {
    if (!selected || !contract || accepting || accepted || !approvals.data) return
    const tab = documentTab.current
    setAccepting(true)
    dismiss()
    try {
      const response = await documentApi.accept(selected)
      if (!matches(response.data)) {
        approvals.reload()
        throw new Error(t.saveError)
      }
      setSaved(items => [...items, response.data])
    } catch (cause) {
      if (tab === documentTab.current) notifyError(cause instanceof Error ? cause.message : t.saveError)
    } finally {
      setAccepting(false)
    }
  }
  return <main className="offers-page">
    <div className="offers-heading"><span>{t.documents}</span><h1>{t.title}</h1></div>
    <div className="offers-layout">
      <aside className="documents-nav"><div className="documents-nav-head"><span>{t.available}</span><b>{documents.length.toString().padStart(2, '0')}</b></div>{documents.map(document => <button type="button" aria-pressed={document.type === selected?.type} className={`site-control site-control--quiet${document.type === selected?.type ? ' is-selected' : ''}`} key={`${document.type}-${document.version}`} onClick={() => { changeTab(); setSelectedType(document.type) }}><span>{documentNames[locale][document.type] ?? document.type}</span><small>{t.version} {document.version.replace(/-(en|ka)$/, '')} · {document.published ? t.published : t.draft}</small></button>)}
        {loading && <div className="documents-state" role="status">{t.loading}</div>}
        {error && <div className="documents-state is-error">{t.loadError}
          <button type="button" className="site-control site-control--quiet site-control--large" onClick={reload}>{t.retry}</button>
        </div>}</aside>
      <article className="document-view site-control-surface--light"><nav className="document-languages" aria-label={t.language}>{locales.map(option => <button type="button" key={option} lang={option} aria-pressed={locale === option} className={`site-control site-control--large site-control--${locale === option ? 'solid' : 'quiet'}`} onClick={() => { if (option === locale) return; changeTab(); setLocale(option) }}>{option === 'ru' ? 'Русский' : option === 'en' ? 'English' : 'ქართული'}</button>)}</nav>{selected ? <><div className="document-meta"><div><span>{selected.published ? t.publishedDocument : t.draftDocument}</span><b>{documentNames[locale][selected.type] ?? selected.type}</b></div><dl><div><dt>{t.version}</dt><dd>{selected.version.replace(/-(en|ka)$/, '')}</dd></div><div><dt>{t.language}</dt><dd>{selected.locale.toUpperCase()}</dd></div></dl></div>{selected.locale !== locale && <p className="document-language-fallback">{t.fallback}</p>}<DocumentText content={selected.content}/>{contract && signedIn && <div className="document-acceptance">
        {approvals.error ? <button type="button" className="site-control site-control--quiet site-control--large"
          onClick={approvals.reload}>{t.retry}</button> : accepted ? <span>{t.accepted}</span>
          : <button className="site-control site-control--accent site-control--large" type="button" disabled={accepting || approvals.loading} onClick={() => void acceptSelected()}>{accepting ? t.accepting : t.accept}</button>}
      </div>}</> : !error && !loading && <div className="document-empty" role="status">{t.empty}</div>}</article>
    </div>
  </main>
}
