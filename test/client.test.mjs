// 离线验证 client bundle：mock window.__ModuleLoader__ 与 ctx，不发网络、不起服务。
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const src = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

// ---- mock 宿主环境 ----
let captured = null
const registered = { tabs: [], slots: [] }

const fakeReact = {
  createElement: (type, props, ...children) => ({ type, props, children }),
}

const sandbox = {
  window: {
    __ModuleLoader__: {
      load: (spec) => {
        captured = spec
        // 模拟宿主：给出 require 与 module/exports
        const mod = spec.factory((name) => {
          if (name === 'react') return fakeReact
          throw new Error(`unexpected require: ${name}`)
        })
        captured.exports = mod
      },
    },
  },
  console,
  document: { currentScript: { src: 'file:///mock/client.js' } },
}
vm.createContext(sandbox)
vm.runInContext(src, sandbox, { filename: 'client.js' })

console.log('load() called:', captured !== null)
console.log('module id:', captured?.id)
console.log('exports keys:', Object.keys(captured?.exports ?? {}).join(', '))
console.log('name:', captured?.exports?.name, '| apply:', typeof captured?.exports?.apply)

// ---- mock ctx ----
const effects = []
const ctx = {
  inject(deps, cb) {
    if (deps.includes('sidebarRightTabs')) {
      const scope = {
        sidebarRightTabs: {
          register(def) {
            registered.tabs.push(def)
            return () => registered.tabs.splice(registered.tabs.indexOf(def), 1)
          },
        },
        slots: {
          inject(name, factory) {
            const dispose = factory()
            return () => dispose?.()
          },
          register(spec, component) {
            registered.slots.push({ spec, component })
            return () => registered.slots.splice(registered.slots.findIndex((s) => s.spec === spec), 1)
          },
        },
      }
      effects.push(cb(scope))
    }
  },
  effect(fn) {
    effects.push(fn(() => {}))
  },
  logger: { info() {}, warn() {} },
}

captured.exports.apply(ctx)

console.log('\n=== 注册结果 ===')
console.log('tabs:', JSON.stringify(registered.tabs.map((t) => ({ id: t.id, kind: t.kind, guide: t.guide?.length }))))
console.log('slots:', JSON.stringify(registered.slots.map((s) => s.spec.name + ' key=' + s.spec.key)))

// 正文组件能渲染出 iframe 吗
const body = registered.slots.find((s) => s.spec.name === 'sidebar.right.pane.tab')?.component
const tree = body?.({})
console.log('\n=== 正文渲染 ===')
console.log('element type:', tree?.type, '| src:', tree?.props?.src)

// 标题组件
const title = registered.slots.find((s) => s.spec.name === 'sidebar.right.pane.tab.title')?.component
console.log('title element:', title?.()?.type, '| text:', title?.()?.children?.[0])

// 异常路径：ctx 缺 sidebarRightTabs 时不应抛
const bareCtx = { inject(deps, cb) { if (deps.includes('sidebarRightTabs')) cb({}) } }
try {
  captured.exports.apply(bareCtx)
  console.log('\n缺 sidebarRightTabs 时安全退出: OK')
} catch (e) {
  console.log('\n缺 sidebarRightTabs 时抛错（不应该）:', e.message)
  process.exitCode = 1
}

// 完全空 ctx
try {
  captured.exports.apply(undefined)
  captured.exports.apply({})
  console.log('空 ctx 安全退出: OK')
} catch (e) {
  console.log('空 ctx 抛错（不应该）:', e.message)
  process.exitCode = 1
}

console.log('\nRESULT:', registered.tabs.length === 1 && registered.slots.length === 2 ? 'PASS' : 'FAIL')
process.exit(process.exitCode ?? 0)
