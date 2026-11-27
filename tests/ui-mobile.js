/*
 * 数学小星球：移动端布局与夜间主题检查
 * 需要先启动带 CDP 的 Edge（默认端口 9223）。
 */
const fs = require("fs");
const path = require("path");

const PORT = 9223;
const APP_URL = "file:///D:/dsh/math-planet/index.html";
const SHOTS = path.join(__dirname, "..", "shots");
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];

function assert(name, condition, detail = "") {
  results.push({ name, pass: Boolean(condition), detail });
  console.log(`  ${condition ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((response) => response.json());
  const page = list.find((item) => item.type === "page" && item.url.startsWith("file:")) || list.find((item) => item.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });

  let seq = 0;
  const pending = new Map();
  const consoleErrors = [];
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
      return;
    }
    if (message.method === "Runtime.exceptionThrown") {
      consoleErrors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const response = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    return response.result.value;
  };
  const wait = (ms = 300) => sleep(ms);

  async function click(selector) {
    const clicked = await evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      element.click();
      return true;
    })()`);
    if (!clicked) throw new Error(`找不到可点击元素：${selector}`);
    await wait(300);
  }

  async function fill(selector, value) {
    const filled = await evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      element.value = ${JSON.stringify(value)};
      element.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`);
    if (!filled) throw new Error(`找不到输入框：${selector}`);
    await wait(60);
  }

  async function shot(name) {
    const image = await send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(image.data, "base64"));
    console.log(`  SHOT  ${name}`);
  }

  async function pageFits() {
    return evaluate(`document.documentElement.scrollWidth <= window.innerWidth + 1`);
  }

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 430, height: 900, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url: `${APP_URL}#/home` });
  await wait(1000);

  await evaluate(`(() => {
    const state = JSON.parse(localStorage.getItem("math-planet-state-v1"));
    if (!state) return false;
    state.profile.onboarded = true;
    state.profile.theme = "night";
    localStorage.setItem("math-planet-state-v1", JSON.stringify(state));
    return true;
  })()`);
  await send("Page.reload", { ignoreCache: true });
  await wait(1000);
  assert("夜间主题已生效", (await evaluate(`document.body.dataset.theme`)) === "night");
  assert("移动端首页无横向滚动", await pageFits());
  assert("夜间对话气泡文字为深色", (await evaluate(`getComputedStyle(document.querySelector(".speech-bubble")).color`)) === "rgb(36, 46, 86)");
  await shot("home-mobile-night.png");

  for (const route of ["grades", "mistakes", "growth", "settings"]) {
    await send("Page.navigate", { url: `${APP_URL}#/${route}` });
    await wait(520);
    assert(`${route} 页无横向滚动`, await pageFits());
  }

  await send("Page.navigate", { url: `${APP_URL}#/home` });
  await wait(520);
  await click('[data-action="select-grade"][data-grade="1"]');
  await click('[data-action="start-topic"][data-topic="g1-add10"]');
  await wait(500);
  assert("移动端练习页无横向滚动", await pageFits());
  assert("移动端数字键盘完整显示", (await evaluate(`document.querySelectorAll(".key-btn").length`)) === 12);
  await shot("practice-mobile-night.png");

  const prompt = await evaluate(`document.querySelector(".question-prompt").innerText.replace(/\\s+/g, " ").trim()`);
  const match = prompt.match(/^(\d+) ([+-]) (\d+) = \?$/);
  if (match) {
    const answer = match[2] === "+" ? Number(match[1]) + Number(match[3]) : Number(match[1]) - Number(match[3]);
    await fill("#answer-input", String(answer));
    await click('[data-action="submit-answer"]');
    await wait(350);
    assert("移动端答题反馈正常显示", await evaluate(`Boolean(document.querySelector(".feedback-correct"))`));
    await shot("feedback-mobile-night.png");
  } else {
    assert("移动端题目可解析", false, prompt);
  }

  assert("没有未捕获的 JavaScript 错误", consoleErrors.length === 0, consoleErrors.join(" | "));

  const failed = results.filter((item) => !item.pass);
  console.log(`\n总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项。`);
  if (failed.length) process.exit(1);
  ws.close();
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});