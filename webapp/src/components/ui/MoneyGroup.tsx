import {Fragment} from 'react'

// Keep the formatter's sign, fraction, currency and original separators.
// The only optional breaks are between complete groups of thousands.
export function MoneyGroup({text}: {text: string}) {
  return <>{text.split(/(?<=[\d][\u00a0\u202f,])(?=\d{3}(?:\D|$))/u).map((group, index) =>
    <Fragment key={index}>{index > 0 && <wbr/>}<span className="money-group">{group}</span></Fragment>)}</>
}
