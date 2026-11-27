/*
 * 数学小星球 UI 冒烟测试
 * 先启动带 CDP 的 Edge：
 *   msedge --headless=new --remote-debugging-port=9223 --user-data-dir=... about:blank
 * 再运行：node tests/ui-smoke.js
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

function ok(name, detail = "") {
  results.push({ name, pass: true, detail });
  console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ""}`);
}
function fail(name, detail = "") {
  results.push({ name, pass: false, detail });
  console.error(`  FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
}
function assert(name, condition, detail = "") {
  if (condition) ok(name, detail);
  else fail(name, detail);
  return Boolean(condition);
}

async function main() {
  const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((response) => response.json());
  const page = list.find((item) => item.type === "page" && item.url.startsWith("file:")) || list.find((item) => item.type === "page");
  if (!page) throw new Error("没有找到可用的 CDP 页面");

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
      const text = message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text;
      consoleErrors.push(text);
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
      expression,
      returnByValue: true,
      awaitPromise: true,
      userGesture: true
    });
    if (response.exceptionDetails) {
      throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
    }
    return response.result.value;
  }

  async function wait(ms = 300) {
    await sleep(ms);
  }

  async function click(selector) {
    const clicked = await evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      element.click();
      return true;
    })()`);
    if (!clicked) throw new Error(`找不到可点击元素：${selector}`);
    await wait(320);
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
    await wait(80);
  }

  async function text(selector) {
    return evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      return element ? element.innerText.trim() : "";
    })()`);
  }

  async function screenshot(name, fullPage = true) {
    let clip;
    if (fullPage) {
      const metrics = await send("Page.getLayoutMetrics");
      clip = {
        x: 0,
        y: 0,
        width: Math.ceil(metrics.cssContentSize.width),
        height: Math.ceil(metrics.cssContentSize.height),
        scale: 1
      };
    }
    const shot = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: Boolean(fullPage),
      ...(clip ? { clip } : {})
    });
    fs.writeFileSync(path.join(SHOTS, name), Buffer.from(shot.data, "base64"));
    console.log(`  SHOT  ${name}`);
  }

  function solve(prompt) {
    const clean = prompt.replace(/\s+/g, " ").replace(/[？?]/g, "?").trim();
    let match = clean.match(/^(\d+) \+ \? = (\d+)$/);
    if (match) return String(Number(match[2]) - Number(match[1]));
    match = clean.match(/^(\d+) \+ (\d+) = \?$/);
    if (match) return String(Number(match[1]) + Number(match[2]));
    match = clean.match(/^(\d+) - (\d+) = \?$/);
    if (match) return String(Number(match[1]) - Number(match[2]));
    return null;
  }

  async function answerCurrent(value) {
    await fill("#answer-input", value);
    const disabled = await evaluate(`document.querySelector('[data-action="submit-answer"]').disabled`);
    if (disabled) throw new Error("答案已经填写，但提交按钮仍然禁用");
    await click('[data-action="submit-answer"]');
    await wait(220);
  }

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1100,
    deviceScaleFactor: 1,
    mobile: false
  });
  await send("Page.navigate", { url: `${APP_URL}#/home` });
  await wait(900);
  await evaluate(`localStorage.clear()`);
  await send("Page.reload", { ignoreCache: true });
  await wait(1300);

  console.log("\n[1] 首次进入与年级分类");
  assert("首次引导弹窗出现", await evaluate(`Boolean(document.querySelector("#onboard-name"))`));
  await screenshot("onboarding.png", false);
  await fill("#onboard-name", "测试小星");
  await click('[data-action="onboard-grade"][data-grade="1"]');
  await click('[data-action="finish-onboarding"]');
  await wait(700);
  assert("引导填写后显示昵称", (await text(".hero .eyebrow")).includes("测试小星"));
  assert("首页显示 6 个年级标签", (await evaluate(`document.querySelectorAll(".grade-tab").length`)) === 6);
  assert("一年级显示 6 个知识点 + 综合练习", (await evaluate(`document.querySelectorAll(".topic-card").length`)) === 7);
  assert("首次引导后弹窗关闭", await evaluate(`document.querySelectorAll(".modal-backdrop").length === 0`));
  await screenshot("home-desktop.png");

  console.log("\n[2] 年级切换");
  await click('a[href="#/grades"]');
  await wait(450);
  assert("题库页标题正确", (await text(".page-head h1")) === "按年级找题目");
  await click('[data-action="select-grade"][data-grade="3"]');
  await wait(450);
  assert("切到三年级后知识点标题更新", (await text(".grade-summary h2")).includes("三年级"));
  assert("三年级有 8 个知识点 + 综合练习", (await evaluate(`document.querySelectorAll(".topic-card").length`)) === 9);
  await screenshot("grades.png");
  await click('[data-action="select-grade"][data-grade="1"]');
  await wait(350);

  console.log("\n[3] 完整答题流程");
  await click('[data-action="start-topic"][data-topic="g1-add10"]');
  await wait(500);
  assert("进入练习页", (await evaluate(`location.hash`)) === "#/practice");
  assert("练习共 10 题", (await text(".practice-counter")).includes("/ 10"));
  await screenshot("practice.png", false);

  const firstPrompt = await text(".question-prompt");
  const firstAnswer = solve(firstPrompt);
  assert("第一题可以被自动求解", Boolean(firstAnswer), `${firstPrompt} → ${firstAnswer}`);
  await answerCurrent(firstAnswer);
  assert("答对反馈出现", await evaluate(`Boolean(document.querySelector(".feedback-correct"))`));
  assert("答对显示解析", (await text(".explanation")).includes("解析"));

  console.log("\n[4] 答错与错题本");
  await click('[data-action="next-question"]');
  await wait(300);
  await answerCurrent("999");
  assert("答错反馈出现", await evaluate(`Boolean(document.querySelector(".feedback-wrong"))`));
  assert("答错显示正确答案", (await text(".feedback-answer")).includes("正确答案"));
  const storedAfterWrong = await evaluate(`JSON.parse(localStorage.getItem("math-planet-state-v1"))`);
  assert("错题已经写入 localStorage", storedAfterWrong && storedAfterWrong.stats.mistakes.length === 1,
    storedAfterWrong ? `错题数 ${storedAfterWrong.stats.mistakes.length}` : "localStorage 不可用");

  console.log("\n[5] 完成一组并结算");
  for (let index = 2; index < 10; index += 1) {
    await click('[data-action="next-question"]');
    await wait(260);
    const prompt = await text(".question-prompt");
    const answer = solve(prompt);
    if (!answer) {
      fail(`第 ${index + 1} 题解析失败`, prompt);
      break;
    }
    await answerCurrent(answer);
  }
  if (await evaluate(`Boolean(document.querySelector('[data-action="next-question"]'))`)) {
    await click('[data-action="next-question"]');
    await wait(700);
  }
  assert("进入结果页", (await evaluate(`location.hash`)) === "#/result");
  assert("结果页显示 9 / 10", (await text(".result-stats")).includes("9 / 10"), await text(".result-stats"));
  assert("结果页有错题回看", await evaluate(`Boolean(document.querySelector(".review-section"))`));
  const storedAfterFinish = await evaluate(`JSON.parse(localStorage.getItem("math-planet-state-v1"))`);
  assert("总答题数累计为 10", storedAfterFinish.stats.totalAnswered === 10, `实际 ${storedAfterFinish.stats.totalAnswered}`);
  assert("总正确数累计为 9", storedAfterFinish.stats.totalCorrect === 9, `实际 ${storedAfterFinish.stats.totalCorrect}`);
  assert("获得星星至少 9 颗", storedAfterFinish.stats.stars >= 9, `实际 ${storedAfterFinish.stats.stars}`);
  await screenshot("result.png");

  console.log("\n[6] 错题本筛选与重练");
  await click('a[href="#/mistakes"]');
  await wait(450);
  assert("错题本有 1 道题", (await evaluate(`document.querySelectorAll(".mistake-card").length`)) === 1);
  await click('[data-action="mistake-filter"][data-filter="2"]');
  await wait(300);
  assert("筛选二年级后为空", (await text(".empty-state")).includes("这个年级还没有错题"), await text(".empty-state"));
  await click('[data-action="mistake-filter"][data-filter="1"]');
  await wait(300);
  await screenshot("mistakes.png");
  await click('[data-action="start-mistakes"]');
  await wait(450);
  assert("进入错题重练模式", (await text(".practice-heading")).includes("错题重练"));
  assert("错题重练只有 1 道题", (await text(".practice-counter")).includes("/ 1"));
  const mistakePrompt = await text(".question-prompt");
  const mistakeAnswer = solve(mistakePrompt);
  assert("错题重练题目仍可求解", Boolean(mistakeAnswer), mistakePrompt);
  await answerCurrent(mistakeAnswer);
  if (await evaluate(`Boolean(document.querySelector('[data-action="next-question"]'))`)) {
    await click('[data-action="next-question"]');
    await wait(650);
  }
  const storedAfterFix = await evaluate(`JSON.parse(localStorage.getItem("math-planet-state-v1"))`);
  assert("答对后错题从本子移除", storedAfterFix.stats.mistakes.length === 0, `剩余 ${storedAfterFix.stats.mistakes.length}`);
  assert("订正数 +1", storedAfterFix.stats.mistakesFixed === 1, `实际 ${storedAfterFix.stats.mistakesFixed}`);

  console.log("\n[7] 成长册与设置");
  await click('a[href="#/growth"]');
  await wait(450);
  assert("成长册显示等级", (await text(".growth-hero")).includes("Lv."), await text(".growth-hero"));
  assert("成长册有徽章墙", (await evaluate(`document.querySelectorAll(".badge-card").length`)) === 12);
  await screenshot("growth.png");

  await click('a[href="#/settings"]');
  await wait(450);
  await fill('input[name="nickname"]', "星星同学");
  await click('[data-action="choose-goal"][data-goal="30"]');
  await click('input[name="night"]');
  await click('#settings-form button[type="submit"]');
  await wait(500);
  const savedSettings = await evaluate(`JSON.parse(localStorage.getItem("math-planet-state-v1"))`);
  assert("昵称保存成功", savedSettings.profile.name === "星星同学", savedSettings.profile.name);
  assert("每日目标保存为 30", savedSettings.settings.dailyGoal === 30, `实际 ${savedSettings.settings.dailyGoal}`);
  assert("夜间模式生效", (await evaluate(`document.body.dataset.theme`)) === "night");
  await screenshot("settings-night.png");

  console.log("\n[8] 刷新持久化");
  await send("Page.reload", { ignoreCache: false });
  await wait(1100);
  await send("Page.navigate", { url: `${APP_URL}#/home` });
  await wait(700);
  assert("刷新后没有重复出现首次引导", await evaluate(`document.querySelectorAll(".modal-backdrop").length === 0`));
  assert("刷新后昵称保持", (await text(".hero .eyebrow")).includes("星星同学"));
  assert("刷新后夜间模式保持", (await evaluate(`document.body.dataset.theme`)) === "night");
  assert("刷新后每日目标保持", (await text(".goal-card")).includes("/30"), await text(".goal-card"));

  console.log("\n[9] 限时挑战入口");
  await click('[data-action="timed-modal"]');
  await wait(300);
  assert("限时弹窗出现", await evaluate(`Boolean(document.querySelector("#timed-grade"))`));
  await click('[data-action="timed-duration"][data-duration="3"]');
  await click('[data-action="start-timed"]');
  await wait(500);
  assert("限时练习显示倒计时", await evaluate(`Boolean(document.querySelector("#timer-value"))`));
  assert("限时练习共 30 题", (await text(".practice-counter")).includes("/ 30"));
  await screenshot("timed.png", false);
  await click('[data-action="exit-practice"]');
  await wait(250);
  await click('[data-action="confirm-exit-practice"]');
  await wait(400);
  assert("退出练习回到首页", (await evaluate(`location.hash`)) === "#/home");

  console.log("\n[10] 响应式布局");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 430,
    height: 900,
    deviceScaleFactor: 1,
    mobile: true
  });
  await send("Page.navigate", { url: `${APP_URL}#/home` });
  await wait(1000);
  assert("移动端底部导航显示", await evaluate(`getComputedStyle(document.querySelector(".mobile-nav")).display !== "none"`));
  assert("移动端桌面导航隐藏", await evaluate(`getComputedStyle(document.querySelector(".main-nav")).display === "none"`));
  await screenshot("home-mobile.png", false);
  await send("Emulation.clearDeviceMetricsOverride");

  console.log("\n[11] 控制台错误");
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