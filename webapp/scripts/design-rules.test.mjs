import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkStyles} from './design-rules.mjs'

const shared = file => readFileSync(new URL('../../shared/site/' + file, import.meta.url), 'utf8')
const base = [
  ['shared/site/tokens.css', shared('tokens.css')],
  ['shared/site/palette.css', shared('palette.css')],
]
const inspect = css => checkStyles(new Map([...base, ['page.css', css]]))

test('component uses shared roles and can keep its own responsive geometry', () => {
  assert.deepEqual(inspect('.panel { color: var(--site-ink); gap: var(--site-space-12); width: min(50%, 480px); }'), [])
})
for (const [css, reason] of [
  ['.panel { color: rebeccapurple; }', 'colour role'],
  ['.panel { box-shadow: 0 0 1px TOMATO; }', 'colour role'],
  ['.panel { color: #123456; }', 'colour role'],
  ['.panel { background: linear-gradient(rgb(0 0 0), transparent); }', 'colour role'],
  ['.panel { --site-ink: transparent; }', 'palette.css'],
  ['.panel { --site-form-height: 20px; }', 'tokens.css'],
  ['.panel { width: var(--site-wrong); }', 'unknown variable'],
  ['.panel { border-radius: 10px; }', 'radius'],
  ['.panel { padding: 0 12px; }', 'site-space-12'],
  ['.panel { font: 600 14px/1.4 sans-serif; }', 'site-text-14'],
  ['.panel { font-family: Arial; }', 'font family'],
  ['.panel { transition: opacity .2s ease; }', 'duration'],
  ['@media (hover: hover) { .site-control--quiet:hover { color: inherit; } }', 'button states'],
  ['.button-row .site-control:hover { border: 1px solid currentColor; }', 'button states'],
  ['.site-control { &:active { transform: scale(1.1); } }', 'button states'],
  ['.page .site-footer-inner { width: 70%; }', 'footer layout'],
]) {
  test('rejects ' + css, () => {
    const errors = inspect(css)
    assert.ok(errors.some(issue => issue.startsWith('page.css:1 ') && issue.includes(reason)), errors.join('\n'))
  })
}

test('story artwork retains its colour and large rows soften hover only', () => {
  const css = shared('buttons.css')
  assert.match(css, /\.site-control--art\s*\{\s*background: transparent;\s*transition: none;/)
  assert.doesNotMatch(css, /\.site-control--art[^{}]*:(?:hover|active|focus)/)
  assert.match(css, /@media \(hover: hover\) and \(prefers-reduced-motion: no-preference\)\s*\{\s*\.site-control--quiet\.site-control--row:not\(:active\)\s*\{\s*transition: background-color var\(--site-theme-duration\)/)
})

test('glyph keeps shared focus and only changes its graphic on hover', () => {
  const css = shared('buttons.css')
  assert.match(css, /@media \(hover: hover\)[^{]*\{[^}]*\.site-control--glyph:not\(:disabled\).*:hover/)
  const hover = css.match(/\.site-control--glyph[^{}]*:hover\s*\{([^}]+)\}/)
  assert.ok(hover)
  assert.doesNotMatch(hover[1], /background|outline|shadow|border/)
  assert.match(css, /\.site-control--glyph[^{}]*:active svg/)
  assert.match(css, /:focus-visible/)
})
