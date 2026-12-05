// dsh-skill-manager —— 浏览器端：在右侧 Sidebar 注册一个「技能管理」tab。
//
// 设计取舍：正文用 iframe 指向插件自带的 127.0.0.1:49310 面板，而不是重写一套
// React 组件。理由：
//   · 面板本身已有完整交互（筛选 / 启用 / 禁用 / 恢复），重复实现会双份维护；
//   · iframe 只需要一个 DOM 节点，不依赖 dockkit / primitives / 会话 store 的任何
//     内部结构，宿主升级时最不容易坏；
//   · client bundle 出问题时最容易连带 GUI，所以这里把能省的依赖全省了。
//
// 注册走与 dsh-context 完全相同的公开路径（两阶段）：
//   1. ctx.sidebarRightTabs.register({ id, kind, title, guide })
//   2. ctx.slots.register({ name: 'sidebar.right.pane.tab', key: id }, Body)
// 全过程包在 try/catch 里：任何一步失败都只让这个 tab 不出现，绝不影响宿主。

(() => {
  const MODULE_ID = 'dsh-skill-manager'
  const TAB_ID = 'dsh-skill-manager/panel'
  const TAB_KIND = 'dsh-skill-manager'
  const PANEL_URL = 'http://127.0.0.1:49310/dsh-skill-manager'
  const TITLE = '技能管理'

  window.__ModuleLoader__.load({
    id: MODULE_ID,
    factory: (require) => {
      const module = { exports: {} }
      const exports = module.exports

      let React = null
      try {
        React = require('react')
      } catch {
        React = null
      }
      const h = React && typeof React.createElement === 'function'
        ? React.createElement
        : null

      /**
       * tab 正文：一个填满容器的 iframe。
       *
       * 尺寸策略：父级（dockkit 的 pane body）不保证有确定高度，所以用
       * absolute + inset 填满最近的定位祖先，并额外给一个 100% 的兜底尺寸。
       */
      function SkillPanel() {
        if (!h) return null
        const style = {
          width: '100%',
          height: '100%',
          minHeight: '320px',
          border: '0',
          display: 'block',
          background: 'transparent',
        }
        return h('iframe', {
          src: PANEL_URL,
          title: TITLE,
          style,
          // 面板是同源本机服务，允许脚本与表单，但不需要顶层导航权限
          sandbox: 'allow-scripts allow-forms allow-same-origin allow-popups',
          referrerPolicy: 'no-referrer',
        })
      }

      /** 标题组件：返回纯文本，样式交给 dockkit。 */
      function SkillTitle() {
        return h ? h('span', null, TITLE) : null
      }

      /**
       * 两阶段注册。返回 disposer 供宿主的 effect 生命周期使用。
       * @param {any} ctx - 浏览器侧 Cordis 上下文
       */
      function registerTab(ctx) {
        const disposers = []
        const track = (value) => {
          if (typeof value === 'function') disposers.push(value)
        }
        try {
          // 阶段一：tab 类型（静态面）
          const tabs = ctx.sidebarRightTabs
          if (!tabs || typeof tabs.register !== 'function') return () => {}
          track(
            tabs.register({
              id: TAB_ID,
              kind: TAB_KIND,
              title: () => TITLE,
              guide: [
                {
                  id: TAB_ID,
                  order: 30,
                  title: () => TITLE,
                  description: () => '查看并管理全部会话技能：启用、禁用、从隔离区恢复。',
                },
              ],
            }),
          )

          // 阶段二：正文与标题（按 definition.id 匹配）
          const slots = ctx.slots
          if (slots && typeof slots.inject === 'function' && typeof slots.register === 'function') {
            track(
              slots.inject('sidebar.right.pane.tab', () =>
                slots.register({ name: 'sidebar.right.pane.tab', key: TAB_ID }, SkillPanel),
              ),
            )
            track(
              slots.inject('sidebar.right.pane.tab.title', () =>
                slots.register({ name: 'sidebar.right.pane.tab.title', key: TAB_ID }, SkillTitle),
              ),
            )
          }
        } catch {
          // 注册失败：撤销已成功的部分，安静退出
          for (const dispose of disposers.splice(0)) {
            try {
              dispose()
            } catch {
              /* already gone */
            }
          }
        }
        return () => {
          for (const dispose of disposers.splice(0)) {
            try {
              dispose()
            } catch {
              /* already gone */
            }
          }
        }
      }

      /**
       * Cordis 插件体。
       * @param {any} ctx - 浏览器侧上下文
       */
      function apply(ctx) {
        if (!ctx || typeof ctx.inject !== 'function') return
        let disposeTab = null
        try {
          ctx.inject(['sidebarRightTabs'], (scope) => {
            disposeTab = registerTab(scope ?? ctx)
            return () => {
              try {
                disposeTab?.()
              } catch {
                /* ignore */
              }
            }
          })
        } catch {
          /* sidebar 不可用：不注册，不影响其它 UI */
        }
      }

      module.exports = { name: MODULE_ID, inject: [], apply }
      return module.exports
    },
  })
})()
