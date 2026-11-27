/*
 * 数学小星球：全部知识点页面渲染审计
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
const consoleErrors = [];

function record(name, pass, detail = "") {
  results.push({ name, pass, detail });
  console.log(`  ${pass ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
}
function assert(name, condition, detail = "") {
  record(name, Boolean(condition), detail);
  return Boolean(condition);
}

async function main() {
  const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((response) => response.json());
  const page = list.find((item) => item.type === "page" && item.url.startsWith("file:")) || list.find((item) => item.type === "page");
  if (!page) throw new Error("没有可用的 CDP 页面");

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("CDP WebSocket 连接失败"));
  });

  let seq = 0;
  const pending = new Map();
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
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      consoleErrors.push(message.params.args.map((arg) => arg.value || arg.description).join(" "));
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });

  async function evaluate(expression) {
    const response = await send("Runtime.evaluate", {
      expression, returnByValue: true, awaitPromise: true, userGesture: true
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    }
    return response.result.value;
  }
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

  async function screenshot(name, fullPage = false) {
    let clip;
    if (fullPage) {
      const metrics = await send("Page.getLayoutMetrics");
      clip = { x: 0, y: 0, width: Math.ceil(metrics.cssContentSize.width), height: Math.ceil(metrics.cssContentSize.height), scale: 1 };
    }
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: Boolean(fullPage), ...(clip ? { clip } : {}) });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(shot.data, "base64"));
    console.log(`  SHOT  ${name}`);
  }

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `${APP_URL}#/home` });
  await wait(1200);

  if (await evaluate(`Boolean(document.querySelector("#onboard-name"))`)) {
    await fill("#onboard-name", "审计小星");
    await click('[data-action="onboard-grade"][data-grade="1"]');
    await click('[data-action="finish-onboarding"]');
    await wait(700);
  }

  const topics = await evaluate(`window.MathPlanetQuestions.TOPICS.map((topic) => ({ id: topic.id, name: topic.name, grade: topic.grade }))`);
  console.log(`\n开始审计 ${topics.length} 个知识点\n`);

  for (const topic of topics) {
    const label = `${topic.grade} 年级 · ${topic.name}`;
    await send("Page.navigate", { url: `${APP_URL}#/grades` });
    await wait(320);
    await click(`[data-action="select-grade"][data-grade="${topic.grade}"]`);
    await click(`[data-action="start-topic"][data-topic="${topic.id}"]`);
    await wait(420);

    const state = await evaluate(`(() => {
      const prompt = document.querySelector(".question-prompt");
      const input = document.querySelector("#answer-input");
      const choice = document.querySelector(".choice-grid");
      const hint = document.querySelector("[data-action='show-hint']");
      return {
        hash: location.hash,
        prompt: prompt ? prompt.innerText.trim() : "",
        hasInput: Boolean(input),
        choiceCount: choice ? document.querySelectorAll(".choice-btn").length : 0,
        hasHint: Boolean(hint)
      };
    })()`);

    const clean = state.prompt && !/undefined|NaN|\$\{/.test(state.prompt);
    const modeOk = state.hasInput || state.choiceCount >= 2;
    assert(`${label}：题目正常显示`, clean && modeOk, `${state.prompt.replace(/\n/g, " / ")}${state.choiceCount ? ` [选项 ${state.choiceCount}]` : ""}`);

    if (topic.id === "g1-compare") await screenshot("topic-choice.png", false);
    if (topic.id === "g3-fraction") await screenshot("topic-fraction.png", false);

    if (state.hasHint) {
      await click("[data-action='show-hint']");
      const hintText = await evaluate(`(document.querySelector(".hint-panel")?.innerText || "").trim()`);
      assert(`${label}：提示可展开`, hintText.length > 0, hintText.slice(0, 80));
    }

    if (state.choiceCount >= 2) {
      await click(".choice-btn");
      await click("[data-action='submit-answer']");
      await wait(260);
      assert(`${label}：选择题可以提交`, await evaluate(`Boolean(document.querySelector(".feedback"))`));
    } else if (state.hasInput) {
      await fill("#answer-input", "999999");
      await click("[data-action='submit-answer']");
      await wait(260);
      assert(`${label}：填空题可以提交`, await evaluate(`Boolean(document.querySelector(".feedback"))`));
      assert(`${label}：反馈含正确答案与解析`, await evaluate(`Boolean(document.querySelector(".feedback-answer")) && Boolean(document.querySelector(".explanation"))`));
    }

    await click("[data-action='exit-practice']");
    await wait(180);
    if (await evaluate(`Boolean(document.querySelector("[data-action='confirm-exit-practice']"))`)) {
      await click("[data-action='confirm-exit-practice']");
    }
    await wait(260);
  }

  await send("Emulation.setDeviceMetricsOverride", { width: 430, height: 900, deviceScaleFactor: 1, mobile: true });
  await send("Page.navigate", { url: `${APP_URL}#/home` });
  await wait(900);
  await screenshot("home-mobile-night.png", false);
  if (await evaluate(`Boolean(document.querySelector('[data-action="timed-modal"]'))`)) {
    await click('[data-action="timed-modal"]');
    await wait(300);
    assert("移动端限时弹窗可打开", await evaluate(`Boolean(document.querySelector("#timed-grade"))`));
    await click("[data-action='close-modal']");
  }

  assert("没有未捕获的 JavaScript 错误", consoleErrors.length === 0, consoleErrors.join(" | "));

  const failed = results.filter((item) => !item.pass);
  console.log(`\n总计 ${results.length} 项，通过 ${results.length - failed.length} 项，失败 ${failed.length} 项。`);
  if (failed.length) {
    for (const item of failed) console.error(`  - ${item.name}: ${item.detail}`);
    process.exitCode = 1;
  }
  ws.close();
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exit(1);
});