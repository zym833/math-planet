const fs = require("fs");
const path = require("path");
const PORT = 9223;
const URL = "file:///D:/dsh/math-planet/dist/%E6%95%B0%E5%AD%A6%E5%B0%8F%E6%98%9F%E7%90%83.html#/home";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((r) => r.json());
  const page = list.find((p) => p.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg.result); waiting.delete(msg.id); }
    if (msg.method === "Runtime.exceptionThrown") errors.push(msg.params.exceptionDetails.text);
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") errors.push(msg.params.args.map((a) => a.value || a.description).join(" "));
  };
  const send = (method, params = {}) => new Promise((res) => { const n = ++id; waiting.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
  const evaljs = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true })).result.value;
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: URL });
  await sleep(1500);
  console.log("title:", await evaljs("document.title"));
  console.log("engine:", await evaljs("!!window.MathPlanetQuestions"));
  console.log("hero:", await evaljs("document.querySelector('.hero h1')?.innerText"));
  console.log("styles:", await evaljs("getComputedStyle(document.body).backgroundColor"));
  console.log("external:", await evaljs("performance.getEntriesByType('resource').map(r => r.name).filter(n => /^https?:/.test(n))"));
  console.log("inline scripts:", await evaljs("document.querySelectorAll('script:not([src])').length"));
  if (await evaljs("!!document.querySelector('.modal-backdrop')")) {
    await evaljs("document.querySelector('[data-action=finish-onboarding]')?.click()");
    await sleep(400);
  }
  await evaljs("document.querySelector('[data-action=quick-start]')?.click()");
  await sleep(500);
  console.log("practice:", await evaljs("!!document.querySelector('.question-card')"), await evaljs("document.querySelectorAll('.question-card').length"));
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(path.join(__dirname, "..", "shots", "standalone.png"), Buffer.from(shot.data, "base64"));
  console.log("console errors:", JSON.stringify(errors));
  ws.close();
}
main().catch((e) => { console.error(e); process.exit(1); });