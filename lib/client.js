
// dsh-plugin-zove-poses · 侧栏入口 + 主区页面（iframe 指向服务端页面）
window.__ModuleLoader__.load({
  id: "dsh-plugin-zove-poses",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

    const React = require("react");
    const h = React.createElement;
    const PANEL = "zove-poses";
    const SRC = "/plugins/zove-poses/";
    const LABEL = "姿势生成";

    function ZoveIcon(props) {
      const s = (props && props.size) || 18;
      return h(
        "svg",
        { width: s, height: s, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" },
        h("circle", { cx: 12, cy: 5, r: 2.2 }),
        h("path", { d: "M12 8v6m0-3-3.5 2m3.5-2 3.5 2m-3.5 2-2.5 6m2.5-6 2.5 6" })
      );
    }

    function ZovePanel() {
      return h("iframe", {
        src: SRC,
        title: LABEL,
        allow: "fullscreen",
        style: { width: "100%", height: "100%", border: 0, display: "block", background: "#0f1115" },
      });
    }

    function apply(ctx) {
      ctx.slots.inject("sidebar.panellist", () =>
        ctx.slots.register({ name: "sidebar.panellist", id: PANEL, order: 7, label: () => LABEL }, ZoveIcon)
      );
      ctx.slots.inject("main", () => ctx.slots.register({ name: "main", key: PANEL }, ZovePanel));
    }

    exports.isPlugin = true;
    exports.inject = ["slots", "uiWorkspace"];
    exports.apply = apply;
    return module.exports;
  },
});
