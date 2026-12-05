// dsh-skill-manager —— 浏览器端：把「技能管理」挂进 DSH GUI。
//
// 三处注册，都用宿主公开的 slot 契约（与 dsh-context 完全同一条路径）：
//
//   ① sidebar.panellist  左侧导航列表的图标项（id = ENTRY_ID）
//   ② main               该项被选中时中央区域显示的面板（key = ENTRY_ID）
//   ③ sidebarRightTabs   + sidebar.right.pane.tab  右侧边栏的 tab（补充入口）
//
// ①/② 是按 id 配对的：面板列表里的 id 决定中央区 dispatch 哪个 main key。
// 正文一律用 iframe 指向插件自带的 127.0.0.1:49310 面板 —— 面板已有完整交互
// （筛选 / 启用 / 禁用 / 恢复），重复实现只会双份维护；iframe 又只占一个 DOM
// 节点，不碰 dockkit / primitives / 会话 store 的内部结构。
//
// 整个文件是全防御的：client bundle 出问题最容易连带整个 GUI，所以每一步都
// try/catch，缺任何服务都只是这个入口不出现。

(() => {
  const MODULE_ID = 'dsh-skill-manager'
  /** 面板列表项 id 与 main 面板 key 必须一致，宿主靠它配对。 */
  const ENTRY_ID = 'dsh-skill-manager'
  const TAB_ID = 'dsh-skill-manager'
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
      const h = React && typeof React.createElement === 'function' ? React.createElement : null

      /** 填满容器的 iframe。 */
      function panelFrame() {
        return h(
          'div',
          { style: { width: '100%', height: '100%', minHeight: 0, display: 'flex' } },
          h('iframe', {
            src: PANEL_URL,
            title: TITLE,
            style: { flex: '1 1 auto', width: '100%', height: '100%', border: '0', display: 'block' },
            // allow-modals 让面板中残留的原生对话框可用；面板本身已改用自绘确认框，
            // 所以即使宿主将来收紧这条策略也不会再出现「点了没反应」。
            sandbox: 'allow-scripts allow-forms allow-same-origin allow-popups allow-modals',
            referrerPolicy: 'no-referrer',
          }),
        )
      }

      /** main 面板（中央区域）。 */
      function SkillPanel() {
        return h ? panelFrame() : null
      }

      /** sidebar.panellist 的图标组件，props 由宿主给 { size, active }。 */
      function PanelIcon(props) {
        if (!h) return null
        const size = typeof props?.size === 'number' && props.size > 0 ? props.size : 18
        return h(
          'svg',
          {
            width: size,
            height: size,
            viewBox: '0 0 24 24',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.8,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            'aria-hidden': 'true',
          },
          // 一个「清单 + 勾选」的图形
          h('path', { d: 'M4 6h10M4 12h10M4 18h6' }),
          h('path', { d: 'M17 17l2 2 4-4' }),
        )
      }

      /** 右侧 tab 的标题。 */
      function SkillTitle() {
        return h ? h('span', null, TITLE) : null
      }

      /**
       * ①+② 左侧导航项与主面板。
       * @param {any} ctx
       * @param {(dispose: any) => void} track
       */
      function registerPanelEntry(ctx, track) {
        const slots = ctx.slots
        if (!slots || typeof slots.inject !== 'function') return
        // 中央面板
        track(
          slots.inject('main', () => slots.register({ name: 'main', key: ENTRY_ID }, SkillPanel)),
        )
        // 左侧图标 + 标签（点击切到上面那个 main key）
        track(
          slots.inject('sidebar.panellist', () =>
            slots.register(
              { name: 'sidebar.panellist', id: ENTRY_ID, order: 40, label: () => TITLE },
              PanelIcon,
            ),
          ),
        )
      }

      /**
       * ③ 右侧边栏 tab。
       * @param {any} ctx - `sidebarRightTabs` 注入作用域（通常也带 slots）
       * @param {(dispose: any) => void} track
       */
      function registerSidebarTab(ctx, track) {
        const tabs = ctx.sidebarRightTabs
        if (!tabs || typeof tabs.register !== 'function') return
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
        // 作用域里带着 slots 才注册正文；没有就只留 tab 类型（引导页入口仍可用）。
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
      }

      /**
       * Cordis 插件体。两块注册各自独立 try/catch：一块失败不影响另一块。
       * @param {any} ctx
       */
      function apply(ctx) {
        if (!ctx || typeof ctx.inject !== 'function') return

        // 注意：Cordis 的 ctx 是代理，未 inject 的属性直接访问会抛
        // 「cannot get property X without inject」——绝不能读 ctx.slots 之类。
        // 所有服务一律经 ctx.inject([...]) 的作用域拿。

        const run = (deps, body) => {
          const disposers = []
          const track = (value) => {
            if (typeof value === 'function') disposers.push(value)
          }
          try {
            ctx.inject(deps, (scope) => {
              try {
                body(scope ?? ctx, track)
              } catch {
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
            })
          } catch {
            /* 该服务不可用：这一块入口不出现，其它 UI 不受影响 */
          }
        }

        run(['slots'], registerPanelEntry)
        run(['sidebarRightTabs'], registerSidebarTab)
      }

      module.exports = { name: MODULE_ID, inject: [], apply }
      return module.exports
    },
  })
})()
