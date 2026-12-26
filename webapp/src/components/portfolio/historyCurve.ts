import type {PortfolioHistory} from '../../api/portfolioTypes'

export const secondsInDay = 86_400
export const secondsInSixHours = secondsInDay / 4
const relativeTolerance = .0025
const maxCornerInset = 4
const plotStartX = 1
const plotEndX = 99
const plotTopY = 10
const plotBottomY = 90

type ChartPoint = {x: number; y: number}
type ChartSegment = {from: ChartPoint; to: ChartPoint; control?: ChartPoint}
type Observation = {snapshotAt: number; value: number}

function averageHistory(observations: Observation[], interval: number): Observation[] {
  const buckets = new Map<number, {snapshotAt: number; sum: number; count: number}>()
  for (const {snapshotAt, value} of observations) {
    const start = Math.floor(snapshotAt / interval) * interval
    const bucket = buckets.get(start)
    if (bucket) {
      bucket.snapshotAt = snapshotAt
      bucket.sum += value
      bucket.count++
    } else {
      buckets.set(start, {snapshotAt, sum: value, count: 1})
    }
  }
  return Array.from(buckets.values(), ({snapshotAt, sum, count}) => ({snapshotAt, value: sum / count}))
}

function toleranceUsd(value: number) {
  return Math.max(.01, Math.abs(value) * relativeTolerance)
}

// Douglas–Peucker with vertical error measured at the actual snapshot time.
function simplifyHistory(points: Observation[]) {
  const last = points.length - 1
  const keep = new Set([0, last])
  const ranges = [[0, last]]
  while (ranges.length) {
    const [start, end] = ranges.pop()!
    const first = points[start]
    const final = points[end]
    const duration = final.snapshotAt - first.snapshotAt
    let largestError = 1
    let split = start
    for (let i = start + 1; i < end; i++) {
      const {snapshotAt, value} = points[i]
      const progress = duration ? (snapshotAt - first.snapshotAt) / duration : 0
      const estimate = first.value + progress * (final.value - first.value)
      const error = Math.abs(value - estimate) / toleranceUsd(value)
      if (error > largestError) {
        largestError = error
        split = i
      }
    }
    if (split !== start) {
      keep.add(split)
      ranges.push([start, split], [split, end])
    }
  }
  return points.filter((_, index) => keep.has(index))
}

function insetCorner(corner: ChartPoint, toward: ChartPoint) {
  const dx = toward.x - corner.x
  const dy = toward.y - corner.y
  const ratio = Math.min(.45, maxCornerInset / Math.hypot(dx, dy))
  return {x: corner.x + dx * ratio, y: corner.y + dy * ratio}
}

function historyCurve(points: ChartPoint[]) {
  const distinct = points.filter(({x, y}, index) => x !== points[index - 1]?.x || y !== points[index - 1]?.y)
  // Only the ends of each plateau affect the shape of the line.
  const vertices = distinct.filter(({y}, index) => y !== distinct[index - 1]?.y || y !== distinct[index + 1]?.y)
  const segments: ChartSegment[] = []
  let from = vertices[0]
  vertices.slice(1, -1).forEach((corner, index) => {
    const entry = insetCorner(corner, vertices[index])
    const exit = insetCorner(corner, vertices[index + 2])
    segments.push({from, to: entry}, {from: entry, to: exit, control: corner})
    from = exit
  })
  segments.push({from, to: vertices[vertices.length - 1]})

  const format = ({x, y}: ChartPoint) => `${x.toFixed(3)} ${y.toFixed(3)}`
  const commands = segments.map(({to, control}) => control
    ? `Q ${format(control)} ${format(to)}`
    : `L ${format(to)}`)
  return {segments, path: [`M ${format(vertices[0])}`, ...commands].join(' ')}
}

function quadratic(from: number, control: number, to: number, progress: number) {
  const remaining = 1 - progress
  return remaining ** 2 * from + 2 * remaining * progress * control + progress ** 2 * to
}

export function pointOnCurve(segments: ChartSegment[], x: number): ChartPoint {
  let left = 0
  let right = segments.length - 1
  while (left < right) {
    const middle = Math.floor((left + right) / 2)
    if (segments[middle].to.x < x) left = middle + 1
    else right = middle
  }

  const {from, to, control} = segments[left]
  if (from.x === to.x) return to
  if (!control) return {x, y: from.y + (x - from.x) / (to.x - from.x) * (to.y - from.y)}

  let start = 0
  let end = 1
  for (let step = 0; step < 14; step++) {
    const progress = (start + end) / 2
    if (quadratic(from.x, control.x, to.x, progress) < x) start = progress
    else end = progress
  }
  return {x, y: quadratic(from.y, control.y, to.y, (start + end) / 2)}
}

export function prepareHistory(history: PortfolioHistory, interval: number | null) {
  const ordered = [...history.points].sort((a, b) => a.snapshotAt - b.snapshotAt || a.revision - b.revision)
  const observations = ordered.flatMap(({snapshotAt, capital}, index) => {
    if (ordered[index + 1]?.snapshotAt === snapshotAt) return []
    const value = capital.totalCapitalUsd
    if (!Number.isFinite(snapshotAt) || value === null || !Number.isFinite(value) || snapshotAt < history.fromSeconds || snapshotAt > history.untilSeconds) return []
    return [{snapshotAt, value}]
  })
  if (!observations.length) return null

  const samples = interval === null ? observations : averageHistory(observations, interval)
  const from = samples[0].snapshotAt
  const until = samples[samples.length - 1].snapshotAt
  const timeRange = until - from
  const values = samples.map(({value}) => value)
  const lowest = Math.min(...values)
  const highest = Math.max(...values)
  const center = lowest + (highest - lowest) / 2
  // Avoid stretching cent-level noise across the full chart height.
  const padding = highest === lowest ? 0 : Math.max(0, toleranceUsd(center) * 2 - (highest - lowest) / 2)
  const min = lowest - padding
  const max = highest + padding
  const vertices = interval === null ? simplifyHistory(samples) : samples
  const project = ({snapshotAt, value}: Observation) => {
    const x = timeRange === 0 ? 50 : plotStartX + (snapshotAt - from) / timeRange * (plotEndX - plotStartX)
    const y = max === min ? 50 : plotBottomY - (value - min) / (max - min) * (plotBottomY - plotTopY)
    return {x, y}
  }
  const points = vertices.map(project)
  const lastPoint = points[points.length - 1]
  const curve = timeRange === 0 && max === min ? null : historyCurve(points)
  const targets = samples.map(sample => ({...project(sample), ...sample}))
  return {from, until, min, max, lastPoint, curve, targets, positions: targets.map(sample => sample.x), dates: targets.map(sample => sample.snapshotAt),
    timeAt: (x: number) => from + (x - plotStartX) / (plotEndX - plotStartX) * timeRange,
    valueAt: (y: number) => min + (plotBottomY - y) / (plotBottomY - plotTopY) * (max - min)}
}
