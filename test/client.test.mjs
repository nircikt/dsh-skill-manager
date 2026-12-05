// 离线验证 client bundle：mock window.__ModuleLoader__ 与 ctx，不发网络、不起服务。
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const src = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

let captured = null
const registered = { tabs: [], panelList: [], main: [] }

const fakeReact = {
  createElement: (type, props, ...children) => ({ type, props, children }),
}

const sandbox = {
  window: {
    __ModuleLoader__: {
      load: (spec) => {
        captured = spec
        spec.exports = spec.factory((name) => {
          if (name === 'react') return fakeReact
          throw new Error(`unexpected require: ${name}`)
        })
      },
    },
  },
  console,
  document: { currentScript: { src: 'file:///mock/client.js' } },
}
vm.createContext(sandbox)
vm.runInContext(src, sandbox, { filename: 'client.js' })

console.log('load() called:', captured !== null, '| id:', captured?.id)
console.log('exports:', Object.keys(captured?.exports ?? {}).join(', '))
console.log('name:', captured?.exports?.name, '| apply:', typeof captured?.exports?.apply)

/** 造一个带 slots + sidebarRightTabs 的 scope。 */
function makeScope() {
  const slots = {
    inject(name, factory) {
      const dispose = factory()
      return () => dispose?.()
    },
    register(spec, component) {
      const bucket =
        spec.name === 'sidebar.panellist' ? registered.panelList :
        spec.name === 'main' ? registered.main : registered.tabs
      const record = { spec, component }
      bucket.push(record)
      return () => {
        const i = bucket.indexOf(record)
        if (i >= 0) bucket.splice(i, 1)
      }
    },
  }
  const sidebarRightTabs = {
    register(def) {
      registered.tabs.push({ spec: def, component: null, kind: 'tabtype' })
      return () => {
        const i = registered.tabs.findIndex((r) => r.spec === def)
        if (i >= 0) registered.tabs.splice(i, 1)
      }
    },
  }
  return { slots, sidebarRightTabs }
}

/**
 * 造一个模拟真实 Cordis 的 ctx：
 *   · ctx 是代理 —— 未 inject 的属性直接访问抛 "cannot get property X without inject"
 *   · ctx.inject([deps], cb)：cb 收到只含被请求服务的作用域对象
 */
function makeCtx() {
  const scope = makeScope()
  const ctx = new Proxy(
    {
      inject(deps, cb) {
        // 真实宿主：注入作用域带着已注册的常见服务（dsh-context 在
        // sidebarRightTabs 作用域里直接读 e.slots，就是这个证据）。
        const out = { slots: scope.slots }
        if (deps.includes('slots')) out.slots = scope.slots
        if (deps.includes('sidebarRightTabs')) out.sidebarRightTabs = scope.sidebarRightTabs
        cb(out)
      },
      logger: { info() {}, warn() {} },
    },
    {
      get(target, key) {
        if (key in target) return target[key]
        // 与真实 Cordis 一致的硬错误：未 inject 的属性不能读
        throw new Error(`cannot get property "${String(key)}" without inject`)
      },
    },
  )
  return ctx
}

captured.exports.apply(makeCtx())

console.log('\n=== 注册结果 ===')
console.log('main keys:', JSON.stringify(registered.main.map((r) => r.spec.key)))
console.log('panellist:', JSON.stringify(registered.panelList.map((r) => ({ id: r.spec.id, order: r.spec.order, label: typeof r.spec.label === 'function' ? r.spec.label() : r.spec.label }))))
const tabType = registered.tabs.find((r) => r.kind === 'tabtype')
const tabSlots = registered.tabs.filter((r) => r.kind !== 'tabtype')
console.log('tab type:', JSON.stringify({ id: tabType?.spec.id, kind: tabType?.spec.kind, guide: tabType?.spec.guide?.length }))
console.log('tab slots:', JSON.stringify(tabSlots.map((r) => r.spec.name + ' key=' + r.spec.key)))

// 正文渲染
const mainBody = registered.main[0]?.component
const tree = mainBody?.({})
const iframe = tree?.children?.[0]
console.log('\n=== 渲染 ===')
console.log('main 外层:', tree?.type, '| iframe src:', iframe?.props?.src)

// 图标组件
const icon = registered.panelList[0]?.component
const iconTree = icon?.({ size: 18, active: false })
console.log('icon:', iconTree?.type, '| width:', iconTree?.props?.width, '| paths:', iconTree?.children?.length)

// 标题组件
const titleComp = tabSlots.find((r) => r.spec.name === 'sidebar.right.pane.tab.title')?.component
console.log('title:', titleComp?.()?.children?.[0])

// ---- 异常路径 ----
const checks = []
try { captured.exports.apply(undefined); checks.push('空 ctx OK') } catch (e) { checks.push('空 ctx 抛错: ' + e.message) }
try { captured.exports.apply({}); checks.push('{} ctx OK') } catch (e) { checks.push('{} ctx 抛错: ' + e.message) }
try {
  captured.exports.apply({ inject: (deps, cb) => cb({}) })
  checks.push('服务全缺 OK')
} catch (e) { checks.push('服务全缺 抛错: ' + e.message) }
try {
  captured.exports.apply({ inject: (deps, cb) => cb({ slots: { inject() { throw new Error('boom') }, register() {} } }) })
  checks.push('slots 抛错时 OK')
} catch (e) { checks.push('slots 抛错时崩了: ' + e.message) }
console.log('\n=== 异常路径 ===')
for (const c of checks) console.log(' ', c)

const ok =
  registered.main.length === 1 &&
  registered.panelList.length === 1 &&
  registered.main[0].spec.key === registered.panelList[0].spec.id &&
  tabType !== undefined &&
  tabSlots.length === 2 &&
  iframe?.props?.src?.includes('49310')
console.log('\nRESULT:', ok ? 'PASS' : 'FAIL')
if (!ok) process.exitCode = 1
process.exit(process.exitCode ?? 0)
