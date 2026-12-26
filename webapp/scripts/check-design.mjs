import {readdirSync, readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {checkStyles} from './design-rules.mjs'

const root = new URL('../../', import.meta.url)
const files = new Map()
function collect(directory) {
  for (const entry of readdirSync(fileURLToPath(new URL(directory, root)), {withFileTypes:true})) {
    const path = directory + entry.name
    if (entry.isDirectory()) collect(path + '/')
    if (!entry.isFile()) continue
    if (path.endsWith('.css')) files.set(path, readFileSync(new URL(path, root), 'utf8'))
    if (path.endsWith('.vue')) {
      const source = readFileSync(new URL(path, root), 'utf8')
      for (const match of source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
        const line = source.slice(0, match.index).split('\n').length
        files.set(path + ':style@' + line, match[1])
      }
    }
  }
}
for (const directory of ['webapp/src/', 'shared/site/', 'user-docs/.vitepress/theme/']) collect(directory)
const errors = checkStyles(files)
if (errors.length) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log('Design rules passed for ' + files.size + ' stylesheets')
}
