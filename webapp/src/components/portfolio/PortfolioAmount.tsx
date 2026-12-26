import {useEffect, useRef} from 'react'
import {pulse} from './updates'
import {MoneyGroup} from '../ui/MoneyGroup'
import {formatPercent, formatUsd} from './format'
import {usePortfolioPrivacy} from './portfolioPrivacy'

export function PortfolioAmount({value, percent = false, signed = false, highlight = false}: {
  value: number | null
  percent?: boolean
  signed?: boolean
  highlight?: boolean
}) {
  const {hidden} = usePortfolioPrivacy()
  const ref = useRef<HTMLSpanElement>(null)
  const previous = useRef<string | null>(null)
  const text = value === null || (hidden && !percent) ? null
    : percent ? formatPercent(value, signed) : formatUsd(value, signed)
  useEffect(() => {
    if (highlight && text && previous.current && previous.current !== text) pulse(ref.current)
    previous.current = text
  }, [highlight, text])
  if (hidden && !percent) return <span className="portfolio-amount" aria-label="Скрыто">****</span>
  if (value === null || !text) return <span className="portfolio-amount">—</span>

  const sign = signed && Math.abs(value) >= .005 ? (value > 0 ? 'positive' : 'negative') : undefined
  return <span ref={ref} className="portfolio-amount" data-sign={sign}>
    <MoneyGroup text={text}/>
  </span>
}
