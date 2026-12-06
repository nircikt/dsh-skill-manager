/**
 * dsh-skill-manager — DSH 会话技能管理面板。
 *
 * 宿主没有 skill 管理页面：技能来自三个文件位置 + app.asar 内置，加载与否
 * 由 dsh-skill-filesystem / bundle 声明 / purge 隔离等机制静默决定。本插件把
 * 两边拼起来：
 *   · 磁盘扫描 —— DSH_HOME\skills、profile bundle 的 skills/、~/.agents\skills、
 *     _purge-quarantine（隔离区）
 *   · 宿主权威清单 —— ctx.skills.list()（只有真正注册进会话的技能）
 * 差集即「未启用」，原因按来源 / bundle 声明 / cordis disabled 推导。
 *
 * 页面：  GET /dsh-skill-manager
 * API：   GET /dsh-skill-manager/api/skills?profile=<可选>
 */

import { join } from 'node:path'
import { createServer } from 'node:http'
import { buildPayload, resolveHomes, scanDisk } from './lib/scan.mjs'
import {
  disableUserSkill,
  enableUserSkill,
  installBundleSkill,
  materializeSkill,
  resyncBundleSkill,
  restoreQuarantined,
  uninstallCopy,
  uninstallSkill,
  updatePluginCopies,
} from './lib/actions.mjs'
import { PAGE_HTML } from './lib/page.mjs'

/** Cordis 插件名；cordis.patch.yml 的 insert id 就是它。 */
export const name = 'skill-manager'

/** 宿主 skills 服务是唯一硬依赖：没有它就没有「权威启用清单」。 */
export const inject = ['skills']

const API_PATH = '/dsh-skill-manager/api/skills'
const ACTION_PATH = '/dsh-skill-manager/api/action'
const PAGE_PATH = '/dsh-skill-manager'

function respond(res, status, contentType, body) {
  res.writeHead(status, {
    'content-type': contentType,
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

function readJsonBody(req, limit = 64 * 1024) {
  return new Promise((resolvePromise, rejectPromise) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        rejectPromise(new Error('请求体过大'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim()
        resolvePromise(text ? JSON.parse(text) : {})
      } catch (error) {
        rejectPromise(new Error(`请求体不是合法 JSON：${error.message}`))
      }
    })
    req.on('error', rejectPromise)
  })
}

/** 执行一个管理动作。返回给客户端的结果对象。 */
async function runAction(payload, env, profileFallback) {
  const { action, name } = payload ?? {}
  if (!action) throw new Error('缺少 action')
  // plugin: 前缀用于整组操作，不做技能名校验
  if (!name && action !== 'uninstall' && action !== 'update') throw new Error('缺少 name')
  const homes = resolveHomes(env, profileFallback)
  // 用最新磁盘视图定位条目（不使用客户端传来的 path，避免伪造路径）
  const disk = scanDisk(homes)
  const skill = disk.skills.find((s) => s.name === name)
  // 未装成副本的 bundle 技能不在 skills 里（去重时被折叠），单独到 bundleIndex 取
  const bundleSkill = disk.bundleIndex?.get(name)

  switch (action) {
    case 'enable': {
      // 统一入口：插件内技能 → 复制成独立副本；禁用区 → 搬回用户目录
      if (skill && skill.source === 'bundle') {
        return installBundleSkill(homes, skill)
      }
      if (skill && skill.source === '禁用区（可启用）') {
        return enableUserSkill(homes, skill)
      }
      if (bundleSkill) {
        return installBundleSkill(homes, bundleSkill)
      }
      throw new Error(`无法启用：${name} 当前状态不支持（${skill?.source ?? '未知'}）`)
    }
    case 'disable': {
      if (!skill) throw new Error(`磁盘上找不到技能：${name}`)
      if (skill.source === 'bundle') throw new Error('插件内技能本来就未启用，无需禁用')
      if (skill.source === '隔离（dsh-purge）' || skill.source === '禁用区（可启用）') {
        throw new Error(`当前来源不可再禁用：${skill.source}`)
      }
      return disableUserSkill(homes, skill)
    }
    case 'resync': {
      if (!bundleSkill) throw new Error(`插件里已找不到 ${name}，无法同步`)
      return resyncBundleSkill(homes, bundleSkill)
    }
    case 'update': {
      // 整组更新：name = plugin:<id>
      return updatePluginCopies(homes, name)
    }
    case 'uninstall': {
      // plugin:<id> = 整组卸载副本；否则按磁盘条目定位，任意来源的单个技能都能删
      if (String(name).startsWith('plugin:')) return uninstallCopy(homes, name)
      if (!skill) throw new Error(`磁盘上找不到技能：${name}`)
      return uninstallSkill(homes, skill)
    }
    case 'restore': {
      if (!skill) throw new Error(`磁盘上找不到技能：${name}`)
      return restoreQuarantined(homes, skill)
    }
    case 'materialize': {
      // magpie 联动 junction → 真实目录副本（脱离 magpie 管理）
      if (!skill) throw new Error(`磁盘上找不到技能：${name}`)
      if (!skill.magpieLink) throw new Error(`「${name}」不是 magpie junction 技能，无需落成实体副本`)
      return materializeSkill(homes, skill)
    }
    default:
      throw new Error(`未知动作：${action}`)
  }
}

/** 请求分发：webServer 路由与独立 HTTP 服务共用同一套逻辑。 */
async function dispatch(skillsService, req, res) {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.pathname === API_PATH) {
    try {
      const profile = url.searchParams.get('profile') || undefined
      const payload = await buildPayload(skillsService, process.env, profile)
      respond(res, 200, 'application/json; charset=utf-8', JSON.stringify(payload))
    } catch (error) {
      respond(res, 500, 'application/json; charset=utf-8', JSON.stringify({ error: error instanceof Error ? error.message : String(error) }))
    }
    return
  }
  if (url.pathname === ACTION_PATH) {
    if (req.method !== 'POST') {
      respond(res, 405, 'application/json; charset=utf-8', JSON.stringify({ ok: false, error: '请用 POST' }))
      return
    }
    try {
      const body = await readJsonBody(req)
      const profile = url.searchParams.get('profile') || undefined
      const result = await runAction(body, process.env, profile)
      respond(res, 200, 'application/json; charset=utf-8', JSON.stringify({ ok: true, ...result }))
    } catch (error) {
      respond(res, 400, 'application/json; charset=utf-8', JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }))
    }
    return
  }
  if (url.pathname === PAGE_PATH || url.pathname === `${PAGE_PATH}/`) {
    respond(res, 200, 'text/html; charset=utf-8', PAGE_HTML)
    return
  }
  // 未知路径明确 404：早先这里兜底返回 HTML，接口路径写错时会伪装成
  // 「Unexpected token '<' ... is not valid JSON」，把真问题藏起来。
  respond(res, 404, 'application/json; charset=utf-8', JSON.stringify({
    ok: false,
    error: `未知路径 ${url.pathname}`,
    routes: [PAGE_PATH, API_PATH, ACTION_PATH],
  }))
}

export function apply(ctx, config = {}) {
  if (!ctx || typeof ctx.inject !== 'function') return

  // 捕获宿主 skills 服务（权威清单的来源）。回调时机由宿主决定，所以存到
  // 闭包变量里，API 命中时若仍为 null 就如实降级为纯磁盘视图。
  let skillsService = null
  try {
    ctx.inject(['skills'], (scope) => {
      skillsService = scope?.skills ?? null
    })
  } catch {
    /* skills 作用域不可用：页面仍能看磁盘全集 */
  }

  // ── 独立 HTTP 服务 ──────────────────────────────────────────────
  // 宿主 webServer 对普通浏览器有「Browser access is disabled」守卫（只有带
  // x-dsh-desktop-renderer 票据的渲染进程能过），页面必须自开端口才能在任意
  // 浏览器打开。只绑 127.0.0.1、只读数据、宿主卸载时随 effect 关闭。
  const port = Number(config?.port) || 49310
  try {
    const standalone = createServer((req, res) => {
      dispatch(skillsService, req, res).catch(() => {
        try {
          respond(res, 500, 'application/json; charset=utf-8', JSON.stringify({ error: 'internal' }))
        } catch {
          /* socket already gone */
        }
      })
    })
    standalone.on('error', (error) => {
      try {
        ctx.logger?.warn?.(`[skill-manager] standalone server on :${port} failed: ${error instanceof Error ? error.message : String(error)}`)
      } catch {
        /* nothing left to report to */
      }
    })
    standalone.listen(port, '127.0.0.1', () => {
      try {
        ctx.logger?.info?.(`[skill-manager] panel on http://127.0.0.1:${port}/dsh-skill-manager`)
      } catch {
        /* logger optional */
      }
    })
    if (typeof ctx.effect === 'function') {
      ctx.effect(() => () => {
        try {
          standalone.close()
        } catch {
          /* already closed */
        }
      })
    }
  } catch (error) {
    try {
      ctx.logger?.warn?.(`[skill-manager] standalone server unavailable: ${error instanceof Error ? error.message : String(error)}`)
    } catch {
      /* nothing left to report to */
    }
  }

  // ── 宿主 webServer 路由（渲染进程内可达；外部浏览器被守卫挡住，无害）──
  ctx.inject(['webServer'], (scope) => {
    const server = scope?.webServer
    if (!server || typeof server.register !== 'function') return

    const disposers = []
    try {
      disposers.push(
        server.register({
          kind: 'exact',
          path: PAGE_PATH,
          handler: (req, res) => {
            void dispatch(skillsService, req, res)
          },
        }),
      )
      disposers.push(
        server.register({
          kind: 'exact',
          path: API_PATH,
          handler: (req, res) => {
            void dispatch(skillsService, req, res)
          },
        }),
      )
      disposers.push(
        server.register({
          kind: 'exact',
          path: ACTION_PATH,
          handler: (req, res) => {
            void dispatch(skillsService, req, res)
          },
        }),
      )
      if (typeof ctx.effect === 'function') ctx.effect(() => () => {
        for (const dispose of disposers.splice(0)) {
          try {
            dispose()
          } catch {
            /* route already gone */
          }
        }
      })
    } catch (error) {
      try {
        ctx.logger?.warn?.(`[skill-manager] web route unavailable: ${error instanceof Error ? error.message : String(error)}`)
      } catch {
        /* nothing left to report to */
      }
    }
  })
}

export default { name, inject, apply }
