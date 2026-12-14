import htmx from "htmx.org";
import "./htmxextensions/pathdeps";
import "./htmxextensions/trigger-children";
import "./htmxextensions/debug";
import "./htmxextensions/response-targets";
import "./htmxextensions/mutation-error";
import "./htmxextensions/livereload";
import "./htmxextensions/htmgo";
import "./htmxextensions/sse";
import "./htmxextensions/ws";
import "./htmxextensions/ws-event-handler";
import "./htmxextensions/alpine-compat";

// @ts-ignore
window.htmx = htmx;

function watchUrl(callback: (oldUrl: string, newUrl: string) => void) {
  let lastUrl = window.location.href;
  setInterval(() => {
    if (window.location.href !== lastUrl) {
      callback(lastUrl, window.location.href);
      lastUrl = window.location.href;
    }
  }, 101);
}

watchUrl((_, newUrl) => {
  onUrlChange(newUrl);
});

function onUrlChange(newUrl: string) {
  const url = new URL(newUrl);

  document.querySelectorAll("[hx-trigger]").forEach(function (element) {
    const triggers = element.getAttribute("hx-trigger");
    if (!triggers) {
      return;
    }
    const events = triggers
      .split(",")
      .map((spec) => spec.trim().split(/\s+/)[0]);
    if (events.includes("url")) {
      htmx.trigger(element, "url");
    } else {
      for (const key of url.searchParams.keys()) {
        const eventName = "qs:" + key;
        if (events.includes(eventName)) {
          htmx.trigger(element, eventName);
          break;
        }
      }
    }
  });

  document.querySelectorAll("[hx-match-qp]").forEach((el) => {
    const prefix = "hx-match-qp-mapping:";
    const match = el
      .getAttributeNames()
      .find(
        (name) =>
          name.startsWith(prefix) &&
          url.searchParams.get(name.slice(prefix.length)),
      );
    const fallback = el.getAttribute("hx-match-qp-default");
    if (!match && !fallback) return;
    htmx.swap({
      sourceElement: el,
      target: el,
      text: el.getAttribute(match ?? prefix + fallback) ?? "",
      swap: "innerHTML",
    });
  });
}
