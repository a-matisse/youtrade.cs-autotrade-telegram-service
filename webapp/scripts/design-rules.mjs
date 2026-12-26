import postcss from 'postcss'
import colors from 'color-name'

const tokens = 'shared/site/tokens.css'
const palette = 'shared/site/palette.css'
const runtime = new Set(['--operation-preview-exit-time', '--operation-preview-shift', '--vp-z-index-sidebar'])
const color = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i
const namedColor = new RegExp('(?<![\\w-])(?:' + Object.keys(colors).join('|') + ')(?![\\w-])', 'i')
const colorProperty = /^(?:--|background|border|outline|fill|stroke|box-shadow|text-shadow|text-decoration)|color$/i
const control = /\.(?:site-control(?:--[\w-]+)?|VPButton)(?![\w-])/
const presentation = /^(?:background|color|transition|animation|transform|translate|scale|box-shadow|outline|border(?!-radius))(?:-|$)/

// Inspect declarations, including those in media queries and nested rules.
export function checkStyles(files) {
  const sheets = new Map([...files].map(([file, css]) => [file, postcss.parse(css, {from:file})]))
  const issues = []
  const defined = new Set(runtime)
  const owners = new Map()
  for (const [file, root] of sheets) {
    root.walkDecls(/^--/, ({prop}) => {
      defined.add(prop)
      if (file === tokens || file === palette) owners.set(prop, file)
    })
  }
  const scale = new Map()
  sheets.get(tokens)?.walkDecls(/^--site-(space|text)-\d+$/, ({prop, value}) => {
    scale.set((prop.startsWith('--site-text-') ? 'text:' : 'space:') + value, prop)
  })

  for (const [file, root] of sheets) {
    root.walkDecls(decl => {
      const {prop, value} = decl
      const fail = message => issues.push(file + ':' + decl.source.start.line + ' ' + message)
      const owner = owners.get(prop)
      if (owner && owner !== file) fail(prop + ' belongs in ' + owner)
      for (const [,name] of value.matchAll(/var\(\s*(--[\w-]+)/g)) {
        if (!defined.has(name)) fail('unknown variable ' + name)
      }
      const literal = value.replace(/url\([^)]*\)/gi, '')
      if (file !== palette && (color.test(literal) || (colorProperty.test(prop) && namedColor.test(literal)))) {
        fail('use a colour role from ' + palette)
      }
      if (file === tokens || file === palette) return
      if (/^border(?:-[\w-]+)?-radius$/.test(prop) && /\d(?:px|r?em)\b/.test(value)) {
        fail('use a radius from ' + tokens)
      }
      if (/^(animation|transition)(-|$)/.test(prop) &&
          [...value.matchAll(/(\d*\.?\d+)m?s\b/g)].some(([,n]) => Number(n) > 0)) {
        fail('use a duration from ' + tokens)
      }
      if (prop === 'font-family' && !/^(var\(|inherit$|initial$|unset$)/.test(value)) {
        fail('use the shared font family')
      }
      const group = /^(padding|margin|gap|row-gap|column-gap)(-|$)/.test(prop) ? 'space'
        : /^(font-size|font)$/.test(prop) ? 'text' : null
      if (group) {
        for (const part of value.split(/[\s/]+/)) {
          const name = scale.get(group + ':' + part)
          if (name) fail('use var(' + name + ') for ' + prop)
        }
      }
      if (file === 'shared/site/buttons.css') return
      for (let node = decl.parent; node; node = node.parent) {
        if (node.type !== 'rule') continue
        const selector = node.selector.replace(/:not\([^)]*\)/g, '')
        if (control.test(selector) && presentation.test(prop)) {
          fail('keep shared button states in shared/site/buttons.css')
        }
        if (file !== 'shared/site/footer.css' && /\.site-footer(?!\w)/.test(selector)) {
          fail('keep footer layout in shared/site/footer.css')
        }
      }
    })
  }
  return issues
}
