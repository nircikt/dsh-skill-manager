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
import { buildPayload } from './lib/scan.mjs'
import { PAGE_HTML } from './lib/page.mjs'

/** Cordis 插件名；cordis.patch.yml 的 insert id 就是它。 */
export const name = 'skill-manager'

/** 宿主 skills 服务是唯一硬依赖：没有它就没有「权威启用清单」。 */
export const inject = ['skills']

const API_PATH = '/dsh-skill-manager/api/skills'
const PAGE_PATH = '/dsh-skill-manager'

function respond(res, status, contentType, body) {
  res.writeHead(status, {
    'content-type': contentType,
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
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
      respond(
        res,
        500,
        'application/json; charset=utf-8',
        JSON.stringify({ error: error instanceof Error ? error.message : String(error) }),
      )
    }
    return
  }
  respond(res, 200, 'text/html; charset=utf-8', PAGE_HTML)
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
