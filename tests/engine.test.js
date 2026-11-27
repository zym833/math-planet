"use strict";

const assert = require("node:assert/strict");
const path = require("node:path");
const engine = require(path.join(__dirname, "..", "js", "questions.js"));

let checks = 0;

function ensure(condition, message) {
  checks += 1;
  assert.ok(condition, message);
}

function validateQuestion(question, label) {
  ensure(question && typeof question === "object", `${label}: 题目不是对象`);
  ensure(typeof question.grade === "number", `${label}: grade 缺失`);
  ensure(typeof question.topicId === "string" && question.topicId, `${label}: topicId 缺失`);
  ensure(typeof question.prompt === "string" && question.prompt.length > 0, `${label}: prompt 为空`);
  ensure(question.answer !== undefined && question.answer !== null && question.answer !== "", `${label}: answer 为空`);
  ensure(typeof question.hint === "string" && question.hint.length > 0, `${label}: hint 为空`);
  ensure(typeof question.explanation === "string" && question.explanation.length > 0, `${label}: explanation 为空`);
  ensure(typeof question.signature === "string" && question.signature.length > 0, `${label}: signature 为空`);

  const textFields = [question.prompt, question.hint, question.explanation, String(question.answer), question.instruction || ""];
  for (const text of textFields) {
    ensure(!text.includes("${"), `${label}: 存在未插值模板 ${text}`);
    ensure(!/undefined|NaN|Infinity/.test(text), `${label}: 存在异常值 ${text}`);
  }

  ensure(engine.checkAnswer(question, String(question.answer)), `${label}: 标准答案判定失败`);
  ensure(engine.checkAnswer(question, engine.answerText(question)), `${label}: 带单位答案判定失败`);

  if (question.inputMode === "fraction") {
    ensure(/^-?\d+(\/\d+)?$/.test(String(question.answer)), `${label}: 分数答案格式异常 ${question.answer}`);
    if (String(question.answer).includes("/")) {
      const [numerator, denominator] = String(question.answer).split("/").map(Number);
      ensure(denominator > 0, `${label}: 分数分母不为正`);
      ensure(engine.utils.gcd(Math.abs(numerator), denominator) === 1, `${label}: 分数未约分 ${question.answer}`);
    }
  }

  if (question.kind === "choice") {
    ensure(Array.isArray(question.choices) && question.choices.length >= 2, `${label}: 选择题选项不足`);
    ensure(question.choices.includes(question.answer), `${label}: 答案不在选项中`);
  }
}

console.log("== 题库结构 ==");
ensure(Array.isArray(engine.GRADES) && engine.GRADES.length === 6, "年级数量应为 6");
const expectedCounts = { 1: 6, 2: 6, 3: 8, 4: 8, 5: 7, 6: 6 };
const ids = new Set();
for (const grade of engine.GRADES) {
  ensure(grade.topics.length === expectedCounts[grade.id], `${grade.name}: 知识点数量异常`);
  for (const topic of grade.topics) {
    ensure(!ids.has(topic.id), `知识点 id 重复：${topic.id}`);
    ids.add(topic.id);
    ensure(topic.grade === grade.id, `${topic.id}: 年级不一致`);
    ensure(engine.getTopic(topic.id) === topic, `${topic.id}: getTopic 查询失败`);
  }
}
ensure(ids.size === 41, `知识点总数应为 41，实际 ${ids.size}`);
console.log(`通过：${ids.size} 个知识点，${engine.GRADES.length} 个年级`);

console.log("== 全题型出题校验 ==");
for (const topic of engine.TOPICS) {
  const seen = new Set();
  for (let i = 0; i < 240; i += 1) {
    const question = engine.generateQuestion(topic.id);
    validateQuestion(question, `${topic.id}#${i}`);
    ensure(question.topicId === topic.id, `${topic.id}#${i}: topicId 不匹配`);
    ensure(question.grade === topic.grade, `${topic.id}#${i}: grade 不匹配`);
    seen.add(question.signature);
  }
  ensure(seen.size >= 30, `${topic.id}: 题目重复度过高，仅 ${seen.size} 种`);
}
console.log(`通过：${engine.TOPICS.length} 个知识点 × 240 题`);

console.log("== 混合练习去重 ==");
for (const grade of engine.GRADES) {
  const set = engine.generateSet({ grade: grade.id, topic: "mixed", count: 60 });
  ensure(set.length === 60, `${grade.name}: 混合练习数量不足`);
  const signatures = new Set(set.map((item) => item.signature));
  ensure(signatures.size === 60, `${grade.name}: 混合练习存在重复题`);
  for (const question of set) {
    ensure(question.grade === grade.id, `${grade.name}: 混入其他年级题目`);
    validateQuestion(question, `${grade.name}混合`);
  }
}
console.log("通过：各年级混合练习 60 题无重复");

console.log("== 指定知识点组卷 ==");
const sampleTopics = ["g1-add10", "g2-multiply", "g3-divide", "g4-decimal", "g5-fraction", "g6-percent"];
for (const topicId of sampleTopics) {
  const topic = engine.getTopic(topicId);
  const set = engine.generateSet({ grade: topic.grade, topic: topicId, count: 40 });
  ensure(set.length === 40, `${topicId}: 组卷数量不足`);
  ensure(new Set(set.map((item) => item.signature)).size === 40, `${topicId}: 组卷重复`);
}
console.log("通过：6 个代表知识点各 40 题");

console.log("== 答案解析 ==");
const parseCases = [
  ["12", 12],
  ["１２", 12],
  ["1,000", 1000],
  ["1 1/2", 1.5],
  ["1又1/2", 1.5],
  ["-1 1/2", -1.5],
  ["11/2", 5.5],
  ["7/4", 1.75],
  ["3/2元", 1.5],
  ["20%", 20],
  ["45°", 45],
  ["2.5千克", 2.5],
  ["x = 18", 18]
];
for (const [input, expected] of parseCases) {
  const actual = engine.parseNumericLike(input);
  ensure(actual !== null && Math.abs(actual - expected) < 1e-9, `解析 ${input} 应为 ${expected}，实际 ${actual}`);
}

ensure(engine.checkAnswer({ answer: "1.5", kind: "numeric" }, "1 1/2"), "小数题应接受带分数");
ensure(engine.checkAnswer({ answer: "5.5", kind: "numeric" }, "11/2"), "假分数不应被误读成带分数");
ensure(engine.checkAnswer({ answer: "3/2", kind: "numeric", inputMode: "fraction" }, "1.5"), "分数题应接受小数");
ensure(engine.checkAnswer({ answer: "20", unit: "%", kind: "numeric" }, "20％"), "百分数应接受全角符号");
ensure(engine.checkAnswer({ answer: ">", kind: "choice" }, "大于"), "选择题应接受中文符号");
ensure(!engine.checkAnswer({ answer: "18", kind: "numeric" }, "81"), "错误答案不应判对");
console.log("通过：数值、分数、带分数、百分数、单位与选择题判定");

console.log("== 工具函数 ==");
ensure(engine.utils.gcd(18, 24) === 6, "gcd 错误");
ensure(engine.utils.lcm(4, 6) === 12, "lcm 错误");
ensure(engine.utils.fractionString(6, 8) === "3/4", "fractionString 未约分");
ensure(engine.utils.fmt(1.5) === "1.5", "fmt 错误");
ensure(engine.utils.round(3.14159, 2) === 3.14, "round 错误");
ensure(engine.answerText({ answer: "25", unit: "%" }) === "25%", "answerText 错误");
ensure(engine.describeTopic("g5-fraction").includes("五年级"), "describeTopic 错误");
console.log("通过：基础工具函数");

console.log(`\n全部通过，共 ${checks} 项断言。`);