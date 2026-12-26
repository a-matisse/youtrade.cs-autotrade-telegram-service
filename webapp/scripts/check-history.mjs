// Node 22.18+ TypeScript stripping. No DOM or API required.
import assert from 'node:assert/strict'
import {prepareHistory, pointOnCurve, secondsInSixHours, secondsInDay} from '../src/components/portfolio/historyCurve.ts'

const prepare = (values, interval = null, times) => prepareHistory({
  fromSeconds: 0, untilSeconds: 999999,
  points: values.map((totalCapitalUsd, i) => ({
    snapshotAt: times?.[i] ?? i * 300, revision: i, capital: {totalCapitalUsd}
  })),
}, interval)

assert.equal(prepare([null]), null)
assert.equal(prepare([null,0,null]).lastPoint.x, 50)
assert.equal(prepare([3,7], null, [33,33]).min, 7)
const times = [0,21599,21600,86400]
for (const [interval, expected] of [[secondsInSixHours, [[21599,2],[21600,5],[86400,7]]], [secondsInDay, [[21600,3],[86400,7]]]]) {
  const chart = prepare([1,3,5,7],interval,times)
  assert.deepEqual(chart.targets.map(({snapshotAt,value}) => [snapshotAt,value]), expected)
}
const dense = Array.from({length:289}, (_,i) => 1000 + Math.sin(i / 18) * 40 + (i === 100 ? 70 : 0))
let checked = 0
for (const values of [[1,2],[2,2,2],[1,3,4,7],[7,5,3,1],[1,9,1],[4,4,4,1,1,1,9],[2,null,4],
  [100000000,100000001,100000000],dense]) {
  const chart = prepare(values)
  const {segments, path} = chart.curve
  assert.doesNotMatch(path,/NaN|Infinity/)
  assert.equal(segments[0].from.x,1)
  assert.equal(segments.at(-1).to.x,99)
  const up = values.every((v,i) => !i || v >= values[i-1])
  const down = values.every((v,i) => !i || v <= values[i-1])
  for (const {from, to, control} of segments) {
    assert.ok(from.x <= to.x)
    if (control) assert.ok(from.x <= control.x && control.x <= to.x)
    const project = (a,b,c,t) => b === undefined ? a + t*(c-a) : (1-t)**2*a + 2*(1-t)*t*b + t*t*c
    let prev = from.y
    for (let i=0; i<=100; i++) {
      const x = project(from.x,control?.x,to.x,i/100)
      const y = project(from.y,control?.y,to.y,i/100)
      assert.ok(y >= Math.min(from.y,to.y,control?.y ?? to.y)-1e-6)
      assert.ok(y <= Math.max(from.y,to.y,control?.y ?? to.y)+1e-6)
      if (up) assert.ok(y <= prev+1e-6)
      if (down) assert.ok(y >= prev-1e-6)
      assert.ok(Math.abs(pointOnCurve(segments,x).y-y) < .001)
      prev = y
      checked++
    }
  }
}
console.log({checked, denseSamples:dense.length, denseSegments:prepare(dense).curve.segments.length})

// Compare a width-dependent last-sample-per-pixel candidate with the fixed model.
for (const width of [180,181,640]) {
  const buckets = new Map()
  dense.forEach((value,index) => buckets.set(Math.floor(index * width / dense.length),{value,index}))
  const reduced = Array.from(buckets.values())
  const peak = Math.max(...dense)
  console.log({width, retained:reduced.length, lostPeak:peak - Math.max(...reduced.map(p=>p.value)),
    startShiftSeconds:reduced[0].index * 300})
}
