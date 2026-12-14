// @vitest-environment node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { JSDOM } from "jsdom";
import { expect, it, onTestFinished, vi } from "vitest";
import { dependencies, devDependencies } from "../../package.json";

const bundle = readFileSync("../dist/htmgo.js", "utf8");
const alpine = readFileSync(
  createRequire(import.meta.url).resolve("alpinejs/dist/cdn.min.js"),
  "utf8",
);

function loadPage(body: string) {
  const { window } = new JSDOM(body, {
    url: "https://htmgo.test/",
    runScripts: "outside-only",
  });
  onTestFinished(() => window.close());
  // jsdom requires the result type that browsers default to XPathResult.ANY_TYPE.
  const xpath = window.XPathExpression.prototype;
  const evaluate = xpath.evaluate;
  xpath.evaluate = function (node, type = 0, result) {
    return evaluate.call(this, node, type, result);
  };
  window.eval(bundle);
  window.htmx.config.logAll = false;
  return window;
}

it("ships the pinned htmx in both bundles and leaves Alpine optional", () => {
  const window = loadPage("");
  expect(window.htmx.version).toBe(dependencies["htmx.org"]);
  expect(window.Alpine).toBeUndefined();
  expect(
    readFileSync("../../../examples/minimal-htmgo/public/htmgo.js", "utf8") ===
      bundle,
    "Rebuild the minimal example with the framework bundle",
  ).toBe(true);
});

it.each([
  "htmgo-site/pages/docs/htmx-extensions/alpine-compat.go",
  ".claude/skills/htmgo-guidance/SKILL.md",
])("uses the tested Alpine CDN version in %s", (file) => {
  expect(readFileSync("../../../" + file, "utf8")).toContain(
    "alpinejs@" + devDependencies.alpinejs + "/dist/cdn.min.js",
  );
});

it("preserves Alpine state and initializes new bindings across a morph", async () => {
  const counter = '<button x-on:click="n++" x-text="n"></button>';
  const window = loadPage(`<div id="app" x-data="{ n: 0 }">${counter}</div>`);
  window.eval(alpine);
  const { document, Alpine, htmx } = window;
  expect(Alpine.version).toBe(devDependencies.alpinejs);
  await Alpine.nextTick();
  const app = document.getElementById("app")!;
  app.querySelector("button")!.click();
  await Alpine.nextTick();
  await htmx.swap({
    sourceElement: app,
    target: app,
    swap: "outerMorph",
    text: `<div id="app" x-data="{ n: 0 }">${counter}<b x-text="n"></b></div>`,
  });
  await Alpine.nextTick();
  expect(app.querySelector("b")?.textContent).toBe("1");
  app.querySelector("button")!.click();
  await Alpine.nextTick();
  expect(app.querySelector("b")?.textContent).toBe("2");
});

it("resumes Alpine observation after a cancelled standalone swap", async () => {
  const window = loadPage("<main></main>");
  window.eval(alpine);
  const { document, Alpine, htmx } = window;
  await Alpine.nextTick();
  const main = document.querySelector("main")!;
  main.addEventListener("htmx:before:swap", (event) => event.preventDefault());
  await htmx.swap({ sourceElement: main, target: main, text: "cancelled" });
  main.innerHTML = '<span x-data="{ n: 42 }" x-text="n"></span>';
  await Alpine.nextTick();
  expect(main.textContent).toBe("42");
});

it.each([
  [
    '<button hx-target-422="#errors"></button><div id="errors"></div>',
    "#errors",
  ],
  [
    '<section hx-target-4xx:inherited="this"><button></button></section>',
    "section",
  ],
  ["<button></button>", "button"],
])(
  "swaps a validation response into the expected target in %s",
  async (body, selector) => {
    const { document, htmx } = loadPage(body);
    await htmx.ajax("GET", "/validate", {
      source: "button",
      fetch: async () => new Response("Invalid", { status: 422 }),
    });
    expect(document.querySelector(selector)?.textContent).toBe("Invalid");
  },
);

it("delivers mutation errors once to JS and HTML listeners", async () => {
  const { document, htmx } = loadPage(`
    <form hx-swap="none" hx-on::on-mutation-error="this.dataset.calls += '!'" data-calls="">
      <button hx-on::onMutationError="this.dataset.status = event.detail.status"></button>
    </form>
  `);
  const form = document.querySelector("form")!;
  const button = document.querySelector("button")!;
  const onError = vi.fn();
  form.addEventListener("htmx:onMutationError", onError);
  htmx.process(form);
  await htmx.ajax("POST", "/save", {
    source: form,
    fetch: async () => new Response("Invalid", { status: 422 }),
  });
  expect(onError).toHaveBeenCalledOnce();
  expect(button.dataset.status).toBe("422");
  expect(form.dataset.calls).toBe("!");
});

it("fires URL triggers and swaps query parameter content in place", async () => {
  const { document, history } = loadPage(`
    <button hx-trigger="click,url"></button>
    <span hx-trigger="qs:tab"></span>
    <div hx-match-qp hx-match-qp-mapping:tab="Selected"
      hx-match-qp-default="home" hx-match-qp-mapping:home="Home"></div>
  `);
  const triggered = vi.fn();
  document.querySelector("button")!.addEventListener("url", triggered);
  const query = vi.fn();
  document.querySelector("span")!.addEventListener("qs:tab", query);
  const tab = document.querySelector("div")!;
  history.pushState({}, "", "?tab=1");
  await vi.waitFor(() => expect(tab.textContent).toBe("Selected"));
  history.pushState({}, "", "/");
  await vi.waitFor(() => expect(tab.textContent).toBe("Home"));
  expect(triggered).toHaveBeenCalledTimes(2);
  expect(query).toHaveBeenCalledOnce();
});
