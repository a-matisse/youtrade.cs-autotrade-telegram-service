import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {delimiter, join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parseEnv} from 'node:util'

const root = fileURLToPath(new URL('../../',import.meta.url))
const here = join(root,'tools','announcements')
const temp = join(root,'.tmp')

function launch(bot) {
  const config = parseEnv(readFileSync(resolve(root,'../../../default.env'),'utf8'))
  const {DB_HOST_TERTIARY,DB_UNAME,DB_PASSWORD} = config
  const main = config.TG_TOKEN_MAIN?.split(':')[0]
  if (!/^[1-9]\d{3,15}$/.test(main) || main !== bot || !DB_UNAME || !DB_PASSWORD ||
      !/^jdbc:postgresql:\/\/[\w.-]+(?::\d+)?\/[\w-]+$/.test(DB_HOST_TERTIARY)) throw Error()
  const jdk = process.env.PUBLISHER_JDK || join(homedir(),'.jdks','corretto-25.0.4.1')
  const repo = join(homedir(),'.m2','repository')
  const cp = readFileSync(join(here,'audience-classpath.txt'),'utf8').trim().split(/\r?\n/)
    .map(jar=>join(repo,jar)).join(delimiter)
  return spawn(join(jdk,'bin','java.exe'),['-XX:-UsePerfData','-Djava.io.tmpdir='+temp,
    '-cp',cp,join(here,'Audience.java')],{
    windowsHide:true,cwd:temp,stdio:['pipe','pipe','ignore'],
    env:{SystemRoot:process.env.SystemRoot,TEMP:temp,TMP:temp,DB_HOST_TERTIARY,DB_UNAME,DB_PASSWORD,MAIN_BOT_ID:main}
  })
}

// One request at a time. The child only responds to its parent's pipe and exits on EOF.
export function database(bot) {
  let worker, pending, idle
  function close() {
    clearTimeout(idle)
    const child = worker
    worker = undefined
    child?.stdin.destroy()
    child?.kill()
    pending?.reject(Error('source'))
    pending = undefined
  }
  function query(command) {
    if (pending) throw Error()
    clearTimeout(idle)
    if (!worker) {
      const child = worker = launch(bot)
      const fail = ()=>{ if (worker === child) close() }
      child.on('error',fail).on('exit',fail)
      child.stdin.on('error',fail)
      let line = ''
      child.stdout.setEncoding('utf8').on('error',fail).on('data',chunk=>{
        if (worker !== child) return
        line += chunk
        if (!pending || line.length > 16_000_000) return fail()
        if (!line.endsWith('\n')) return
        const result = /^ok ([^\r\n]*)\r?\n$/.exec(line)
        if (!result) return fail()
        clearTimeout(idle)
        idle = setTimeout(close,60000).unref()
        pending.resolve(result[1])
        pending = undefined
        line = ''
      })
    }
    return new Promise((resolve,reject)=>{
      pending = {resolve,reject}
      idle = setTimeout(close,60000)
      worker.stdin.write(command+'\n')
    })
  }
  return {
    close,
    async count() {
      const n = await query('count')
      if (!/^\d+$/.test(n)) throw Error()
      return Number(n)
    },
    async snapshot() {
      const rows = await query('snapshot')
      if (rows && !/^\d+(,\d+)*$/.test(rows)) throw Error()
      return rows ? rows.split(',') : []
    },
    async available(id) {
      if (!/^[1-9]\d{0,15}$/.test(id)) throw Error()
      const reply = await query(id)
      if (!['yes','no'].includes(reply)) throw Error()
      return reply==='yes'
    }
  }
}
