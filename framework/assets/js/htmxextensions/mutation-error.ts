import htmx from "htmx.org";

const mutationMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// HTML lowercases attribute names. htmx 4 listens for the literal suffix
// of hx-on::, while JS listeners still use the original camelCase event.
const handlerNames = ["onmutationerror", "on-mutation-error"];

function broadcast(status: number, source: Element) {
  const selector = handlerNames
    .map((name) => `[${CSS.escape("hx-on::" + name)}]`)
    .join(",");
  document.querySelectorAll(selector).forEach((el) => {
    const detail = { status, elt: el };
    // The source event already bubbles to ancestors. Keep extra deliveries local.
    if (!el.contains(source)) {
      htmx.trigger(el, "htmx:onMutationError", detail, false);
    }
    for (const name of handlerNames) {
      if (el.hasAttribute("hx-on::" + name)) {
        htmx.trigger(el, "htmx:" + name, detail, false);
      }
    }
  });
}

htmx.registerExtension("mutation-error", {
  init(_api: unknown) {},

  htmx_after_request(elt: HTMLElement, detail: any) {
    const ctx = detail?.ctx;
    if (!ctx || !ctx.request) return;
    const method = (ctx.request.method || "").toUpperCase();
    if (!mutationMethods.has(method)) return;
    const status = ctx.response?.status ?? 0;
    if (status === 0 || status >= 400) {
      htmx.trigger(elt, "htmx:onMutationError", { status, elt });
      broadcast(status, elt);
    }
  },
});
