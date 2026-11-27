/*
 * 数学小星球 · 题目引擎
 * 纯前端、零依赖。按年级和知识点生成题目，并负责答案判定。
 */
(function (global) {
  "use strict";

  /* ---------------------------------- 基础工具 ---------------------------------- */

  const CN_DIGITS = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

  function ri(min, max) {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    return Math.floor(Math.random() * (hi - lo + 1)) + lo;
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function coin(probability = 0.5) {
    return Math.random() < probability;
  }

  function shuffle(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function gcd(a, b) {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y) {
      [x, y] = [y, x % y];
    }
    return x || 1;
  }

  function lcm(a, b) {
    return Math.abs(a * b) / gcd(a, b);
  }

  function makeFraction(numerator, denominator) {
    if (!denominator) return { n: 0, d: 1 };
    let n = numerator;
    let d = denominator;
    if (d < 0) {
      n = -n;
      d = -d;
    }
    const factor = gcd(n, d);
    return { n: n / factor, d: d / factor };
  }

  function fractionString(numerator, denominator) {
    const f = makeFraction(numerator, denominator);
    return f.d === 1 ? String(f.n) : `${f.n}/${f.d}`;
  }

  function fmt(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return String(value);
    const rounded = Math.round((n + Number.EPSILON) * 1000000) / 1000000;
    return String(rounded);
  }

  function fixed(value, places) {
    return Number(value).toFixed(places);
  }

  function round(value, places = 2) {
    const factor = 10 ** places;
    return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
  }

  function timeText(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  function cnNumber(n) {
    if (n < 10) return CN_DIGITS[n];
    if (n === 10) return "一十";
    if (n < 20) return `十${CN_DIGITS[n % 10]}`;
    if (n < 100) {
      const tens = Math.floor(n / 10);
      return `${CN_DIGITS[tens]}十${n % 10 ? CN_DIGITS[n % 10] : ""}`;
    }
    return String(n);
  }

  function multiplicationMnemonic(a, b) {
    const small = Math.min(a, b);
    const large = Math.max(a, b);
    const product = a * b;
    if (product < 10) {
      return `${CN_DIGITS[small]}${CN_DIGITS[large]}得${CN_DIGITS[product]}`;
    }
    return `${CN_DIGITS[small]}${CN_DIGITS[large]}${cnNumber(product)}`;
  }

  function padLeft(value, width) {
    return String(value).padStart(width, " ");
  }

  function verticalBlock(a, b, result, operator) {
    const width = Math.max(String(a).length, String(b).length, String(result).length);
    return `  ${padLeft(a, width)}\n${operator} ${padLeft(b, width)}\n${"—".repeat(width + 2)}\n  ${padLeft(result, width)}`;
  }

  /* ---------------------------------- 课程结构 ---------------------------------- */

  const GRADES = [
    {
      id: 1,
      name: "一年级",
      tag: "启蒙星",
      accent: "#ff8a5c",
      soft: "#fff0e8",
      summary: "20 以内加减 · 认识数",
      topics: [
        { id: "g1-add10", name: "10 以内加减法", desc: "数一数，算一算", symbol: "＋", tone: "coral" },
        { id: "g1-add20", name: "20 以内加减法", desc: "凑十法、破十法", symbol: "⑩", tone: "amber" },
        { id: "g1-number", name: "数的认识", desc: "十位、个位和数的组成", symbol: "1", tone: "teal" },
        { id: "g1-compare", name: "比大小", desc: "先算一算，再比一比", symbol: "＞", tone: "violet" },
        { id: "g1-money", name: "认识人民币", desc: "元、角、分换一换", symbol: "¥", tone: "green" },
        { id: "g1-pattern", name: "找规律", desc: "发现数列的小秘密", symbol: "…", tone: "sky" }
      ]
    },
    {
      id: 2,
      name: "二年级",
      tag: "探索星",
      accent: "#f5ad2f",
      soft: "#fff6dd",
      summary: "100 以内加减 · 表内乘除",
      topics: [
        { id: "g2-add100", name: "100 以内加减法", desc: "进位加、退位减", symbol: "＋", tone: "coral" },
        { id: "g2-multiply", name: "表内乘法", desc: "乘法口诀练一练", symbol: "×", tone: "amber" },
        { id: "g2-divide", name: "表内除法", desc: "平均分的小秘密", symbol: "÷", tone: "teal" },
        { id: "g2-mixed", name: "混合运算", desc: "先乘除，后加减", symbol: "（）", tone: "violet" },
        { id: "g2-measure", name: "长度单位", desc: "米和厘米的换算", symbol: "↔", tone: "green" },
        { id: "g2-word", name: "生活中的数学", desc: "读一读，算一算", symbol: "？", tone: "sky" }
      ]
    },
    {
      id: 3,
      name: "三年级",
      tag: "进阶星",
      accent: "#2fbda4",
      soft: "#e5f8f3",
      summary: "多位数运算 · 分数初步",
      topics: [
        { id: "g3-addsub", name: "万以内加减法", desc: "三位数进退位", symbol: "＋", tone: "coral" },
        { id: "g3-multiply", name: "多位数乘法", desc: "两位数乘法拆一拆", symbol: "×", tone: "amber" },
        { id: "g3-divide", name: "除法与余数", desc: "分不完，还剩几", symbol: "÷", tone: "teal" },
        { id: "g3-mixed", name: "混合运算", desc: "括号优先要记牢", symbol: "（）", tone: "violet" },
        { id: "g3-fraction", name: "分数初步", desc: "同分母分数加减", symbol: "½", tone: "rose" },
        { id: "g3-perimeter", name: "周长与面积", desc: "围一围，量一量", symbol: "□", tone: "green" },
        { id: "g3-time", name: "经过时间", desc: "从开始到结束", symbol: "◷", tone: "sky" },
        { id: "g3-word", name: "解决问题", desc: "读懂生活中的题", symbol: "？", tone: "plum" }
      ]
    },
    {
      id: 4,
      name: "四年级",
      tag: "飞跃星",
      accent: "#7c6cf0",
      soft: "#efecff",
      summary: "大数运算 · 小数与角度",
      topics: [
        { id: "g4-bignum", name: "大数加减法", desc: "四位数、五位数运算", symbol: "123", tone: "coral" },
        { id: "g4-multiply", name: "三位数乘法", desc: "三位数乘两位数", symbol: "×", tone: "amber" },
        { id: "g4-divide", name: "两位数除法", desc: "商和余数都会算", symbol: "÷", tone: "teal" },
        { id: "g4-mixed", name: "四则混合运算", desc: "先括号，再乘除", symbol: "（）", tone: "violet" },
        { id: "g4-decimal", name: "小数加减法", desc: "小数点要对齐", symbol: ".", tone: "rose" },
        { id: "g4-law", name: "简便运算", desc: "运用运算定律", symbol: "≡", tone: "green" },
        { id: "g4-angle", name: "角度计算", desc: "三角形与平角", symbol: "∠", tone: "sky" },
        { id: "g4-word", name: "应用题", desc: "面积、购物与生活", symbol: "？", tone: "plum" }
      ]
    },
    {
      id: 5,
      name: "五年级",
      tag: "闪耀星",
      accent: "#5a9fe8",
      soft: "#eaf4ff",
      summary: "小数乘除 · 分数与方程",
      topics: [
        { id: "g5-decimal", name: "小数乘除法", desc: "移动小数点", symbol: "×", tone: "coral" },
        { id: "g5-fraction", name: "分数加减法", desc: "通分再计算", symbol: "½", tone: "rose" },
        { id: "g5-equation", name: "简易方程", desc: "找到未知数 x", symbol: "x", tone: "violet" },
        { id: "g5-mixed", name: "混合运算", desc: "小数四则运算", symbol: "（）", tone: "amber" },
        { id: "g5-unit", name: "单位换算", desc: "长度、面积与体积", symbol: "↔", tone: "green" },
        { id: "g5-volume", name: "体积与表面积", desc: "长方体、正方体", symbol: "□", tone: "teal" },
        { id: "g5-word", name: "应用题", desc: "分数、小数与生活", symbol: "？", tone: "sky" }
      ]
    },
    {
      id: 6,
      name: "六年级",
      tag: "领航星",
      accent: "#ef6b8f",
      soft: "#ffeaf0",
      summary: "分数百分数 · 比与圆",
      topics: [
        { id: "g6-fraction", name: "分数乘除法", desc: "倒数与约分", symbol: "½", tone: "rose" },
        { id: "g6-percent", name: "百分数", desc: "折扣、出勤率", symbol: "%", tone: "amber" },
        { id: "g6-ratio", name: "比和比例", desc: "按比分配", symbol: ":", tone: "violet" },
        { id: "g6-circle", name: "圆的周长与面积", desc: "π 取 3.14", symbol: "○", tone: "teal" },
        { id: "g6-mixed", name: "混合运算", desc: "分数、小数、百分数", symbol: "（）", tone: "coral" },
        { id: "g6-word", name: "应用题", desc: "综合解决问题", symbol: "？", tone: "sky" }
      ]
    }
  ].map((grade) => ({
    ...grade,
    topics: grade.topics.map((topic) => ({ ...topic, grade: grade.id }))
  }));

  const TOPICS = GRADES.flatMap((grade) => grade.topics);
  const TOPIC_MAP = TOPICS.reduce((map, topic) => {
    map[topic.id] = topic;
    return map;
  }, {});

  function getGrade(gradeId) {
    return GRADES.find((grade) => grade.id === Number(gradeId)) || GRADES[2];
  }

  function getTopic(topicId) {
    return TOPIC_MAP[topicId] || null;
  }

  /* ---------------------------------- 题目封装 ---------------------------------- */

  function make(topic, data) {
    const question = Object.assign(
      {
        grade: topic.grade,
        topicId: topic.id,
        topicName: topic.name,
        kind: "input",
        inputMode: "number",
        unit: "",
        instruction: "",
        choices: null,
        accept: null,
        hint: "",
        explanation: ""
      },
      data
    );
    question.prompt = String(question.prompt).trim();
    question.answer = String(question.answer);
    if (question.kind === "choice" && !Array.isArray(question.choices)) {
      question.choices = [">", "=", "<"];
    }
    question.signature = `${topic.id}|${question.prompt}|${question.answer}`;
    return question;
  }

  function numeric(topic, prompt, answer, options = {}) {
    return make(topic, {
      prompt,
      answer: fmt(answer),
      ...options
    });
  }

  function fractionQuestion(topic, prompt, numerator, denominator, options = {}) {
    const simple = makeFraction(numerator, denominator);
    return make(topic, {
      prompt,
      answer: simple.d === 1 ? String(simple.n) : `${simple.n}/${simple.d}`,
      inputMode: "fraction",
      instruction: options.instruction || "结果用分数表示，能约分要约分",
      ...options
    });
  }

  /* ---------------------------------- 一年级题目 ---------------------------------- */

  function genG1Add10(topic) {
    if (coin(0.55)) {
      const a = ri(1, 8);
      const b = ri(1, 10 - a);
      const result = a + b;
      if (coin(0.3)) {
        return numeric(topic, `${a} + ? = ${result}`, b, {
          hint: `想一想：${a} 再添上几，就变成 ${result} 了？`,
          explanation: `从 ${a} 开始，往后数 ${b} 个：${result}。所以括号里是 ${b}。`
        });
      }
      return numeric(topic, `${a} + ${b} = ?`, result, {
        hint: `从 ${a} 开始，往后数 ${b} 个。`,
        explanation: `${a} 和 ${b} 合起来是 ${result}。可以一边数一边伸出手指：${a} → ${result}。`
      });
    }
    const result = ri(3, 10);
    const b = ri(1, result - 1);
    const a = result - b;
    return numeric(topic, `${result} - ${b} = ?`, a, {
      hint: `想一想：${b} 加上几等于 ${result}？`,
      explanation: `因为 ${b} + ${a} = ${result}，所以 ${result} - ${b} = ${a}。`
    });
  }

  function genG1Add20(topic) {
    if (coin(0.55)) {
      let a = ri(5, 9);
      let b = ri(5, 9);
      while (a + b <= 10 || a + b > 18) {
        a = ri(5, 9);
        b = ri(5, 9);
      }
      const result = a + b;
      const need = 10 - a;
      const rest = b - need;
      return numeric(topic, `${a} + ${b} = ?`, result, {
        hint: "先凑成 10，再把剩下的加上。",
        explanation: `把 ${b} 分成 ${need} 和 ${rest}：${a} + ${need} = 10，10 + ${rest} = ${result}。`
      });
    }

    const total = ri(11, 18);
    const ones = total % 10;
    const b = ri(ones + 1, 9);
    const a = total - b;
    if (a < 2) {
      return genG1Add20(topic);
    }
    const first = ones;
    const rest = b - first;
    return numeric(topic, `${total} - ${b} = ?`, a, {
      hint: "把减数拆成两部分，先减到整十。",
      explanation: `把 ${b} 分成 ${first} 和 ${rest}：${total} - ${first} = 10，10 - ${rest} = ${a}。`
    });
  }

  function genG1Number(topic) {
    const mode = ri(1, 4);
    if (mode === 1) {
      const ones = ri(1, 9);
      return numeric(topic, `1 个十和 ${ones} 个一合起来是多少？`, 10 + ones, {
        hint: "1 个十就是 10，再加上几个一。",
        explanation: `1 个十是 10，${ones} 个一是 ${ones}，合起来是 ${10 + ones}。`
      });
    }
    if (mode === 2) {
      const n = ri(11, 20);
      const ones = n % 10;
      return numeric(topic, `${n} 的个位上是几？`, ones, {
        hint: "从右边数，第一位是个位。",
        explanation: `${n} 里面有 1 个十和 ${ones} 个一，所以个位上是 ${ones}。`
      });
    }
    if (mode === 3) {
      const n = ri(10, 19);
      return numeric(topic, `比 ${n} 多 1 的数是几？`, n + 1, {
        hint: "多 1，就是往后数一个数。",
        explanation: `${n} 后面一个数是 ${n + 1}，所以比 ${n} 多 1 的数是 ${n + 1}。`
      });
    }
    const n = ri(11, 20);
    return numeric(topic, `比 ${n} 少 1 的数是几？`, n - 1, {
      hint: "少 1，就是往前数一个数。",
      explanation: `${n} 前面一个数是 ${n - 1}，所以比 ${n} 少 1 的数是 ${n - 1}。`
    });
  }

  function genG1Compare(topic) {
    function expression() {
      if (coin(0.55)) {
        const a = ri(1, 9);
        const b = ri(1, 9);
        return { text: `${a} + ${b}`, value: a + b };
      }
      const total = ri(6, 18);
      const b = ri(1, Math.min(9, total - 1));
      return { text: `${total} - ${b}`, value: total - b };
    }

    let left = expression();
    let right = expression();
    if (left.value === right.value && coin(0.45)) {
      right = expression();
    }
    const answer = left.value > right.value ? ">" : left.value < right.value ? "<" : "=";
    return make(topic, {
      prompt: `${left.text}  ○  ${right.text}`,
      instruction: "在 ○ 里填上合适的符号",
      kind: "choice",
      inputMode: "choice",
      choices: [">", "=", "<"],
      answer,
      hint: "先把左右两边都算出来，再比较大小。",
      explanation: `${left.text} = ${left.value}，${right.text} = ${right.value}，所以填“${answer}”。`
    });
  }

  function genG1Money(topic) {
    const mode = ri(1, 5);
    if (mode === 1) {
      return numeric(topic, "1 元等于多少角？", 10, {
        unit: "角",
        hint: "1 元 = 10 角。",
        explanation: "1 元可以换成 10 个 1 角，所以 1 元 = 10 角。"
      });
    }
    if (mode === 2) {
      return numeric(topic, "1 角等于多少分？", 10, {
        unit: "分",
        hint: "1 角 = 10 分。",
        explanation: "1 角可以换成 10 个 1 分，所以 1 角 = 10 分。"
      });
    }
    if (mode === 3) {
      const yuan = ri(1, 9);
      const jiao = ri(1, 9);
      return numeric(topic, `${yuan} 元 ${jiao} 角等于多少角？`, yuan * 10 + jiao, {
        unit: "角",
        hint: "先把元换成角，再加上原来的角。",
        explanation: `${yuan} 元 = ${yuan * 10} 角，${yuan * 10} + ${jiao} = ${yuan * 10 + jiao}（角）。`
      });
    }
    if (mode === 4) {
      const yuan = ri(2, 6);
      return numeric(topic, `${yuan} 元等于多少分？`, yuan * 100, {
        unit: "分",
        hint: "1 元 = 100 分。",
        explanation: `1 元 = 100 分，${yuan} 元就是 ${yuan} 个 100 分，即 ${yuan * 100} 分。`
      });
    }
    const price = ri(2, 9);
    return numeric(topic, `买一块橡皮要 ${price} 角，付 1 元，应找回多少角？`, 10 - price, {
      unit: "角",
      hint: "先把 1 元换成 10 角，再减去橡皮的价钱。",
      explanation: `1 元 = 10 角，10 - ${price} = ${10 - price}（角），所以应找回 ${10 - price} 角。`
    });
  }

  function genG1Pattern(topic) {
    if (coin(0.58)) {
      const step = ri(1, 4);
      const start = ri(1, 20 - step * 4);
      const terms = [start, start + step, start + 2 * step, start + 3 * step];
      return numeric(topic, `找规律：${terms.join("，")}，____`, start + 4 * step, {
        hint: "看看相邻两个数相差多少。",
        explanation: `相邻两个数都相差 ${step}，所以下一个数是 ${terms[3]} + ${step} = ${start + 4 * step}。`
      });
    }
    const step = ri(1, 4);
    const start = ri(step * 4, 20);
    const terms = [start, start - step, start - 2 * step, start - 3 * step];
    return numeric(topic, `找规律：${terms.join("，")}，____`, start - 4 * step, {
      hint: "数列在慢慢变小，看看每次少多少。",
      explanation: `相邻两个数都相差 ${step}，所以下一个数是 ${terms[3]} - ${step} = ${start - 4 * step}。`
    });
  }

  /* ---------------------------------- 二年级题目 ---------------------------------- */

  function genG2Add100(topic) {
    if (coin(0.52)) {
      let a;
      let b;
      if (coin(0.7)) {
        const aTens = ri(1, 7);
        const bTens = ri(1, 8 - aTens);
        const aOnes = ri(4, 9);
        const bOnes = ri(10 - aOnes, 9);
        a = aTens * 10 + aOnes;
        b = bTens * 10 + bOnes;
      } else {
        a = ri(12, 69);
        b = ri(11, 99 - a);
      }
      const sum = a + b;
      const carries = (a % 10) + (b % 10) >= 10;
      return numeric(topic, `${a} + ${b} = ?`, sum, {
        hint: "相同数位对齐，从个位加起。",
        explanation: `${verticalBlock(a, b, sum, "+")}\n\n相同数位对齐，从个位加起。${carries ? "个位相加满十，向十位进 1。" : "个位相加不满十，直接写在个位上。"}`
      });
    }

    let a;
    let b;
    let borrow = false;
    if (coin(0.72)) {
      const aTens = ri(3, 9);
      const bTens = ri(1, aTens - 1);
      const aOnes = ri(0, 8);
      const bOnes = ri(aOnes + 1, 9);
      a = aTens * 10 + aOnes;
      b = bTens * 10 + bOnes;
      borrow = true;
    } else {
      a = ri(35, 99);
      b = ri(11, a - 1);
      borrow = a % 10 < b % 10;
    }
    const difference = a - b;
    return numeric(topic, `${a} - ${b} = ?`, difference, {
      hint: "相同数位对齐，从个位减起。",
      explanation: `${verticalBlock(a, b, difference, "-")}\n\n相同数位对齐，从个位减起。${borrow ? "个位不够减，从十位退 1 当 10，再继续减。" : "个位够减，直接减。"}`
    });
  }

  function genG2Multiply(topic) {
    const a = ri(2, 9);
    const b = ri(2, 9);
    const product = a * b;
    if (coin(0.27)) {
      return numeric(topic, `${a} × ? = ${product}`, b, {
        hint: `想一想：${a} 乘几等于 ${product}？`,
        explanation: `因为 ${a} × ${b} = ${product}，所以括号里是 ${b}。乘法口诀：${multiplicationMnemonic(a, b)}。`
      });
    }
    return numeric(topic, `${a} × ${b} = ?`, product, {
      hint: `想一想乘法口诀：${multiplicationMnemonic(a, b)}。`,
      explanation: `乘法口诀“${multiplicationMnemonic(a, b)}”，所以 ${a} × ${b} = ${product}。`
    });
  }

  function genG2Divide(topic) {
    const divisor = ri(2, 9);
    const quotient = ri(2, 9);
    const dividend = divisor * quotient;
    if (coin(0.22)) {
      return numeric(topic, `? ÷ ${divisor} = ${quotient}`, dividend, {
        hint: "被除数 = 除数 × 商。",
        explanation: `因为 ${divisor} × ${quotient} = ${dividend}，所以被除数是 ${dividend}。`
      });
    }
    return numeric(topic, `${dividend} ÷ ${divisor} = ?`, quotient, {
      hint: `想一想：${divisor} 乘几等于 ${dividend}？`,
      explanation: `因为 ${divisor} × ${quotient} = ${dividend}，所以 ${dividend} ÷ ${divisor} = ${quotient}。也就是把 ${dividend} 平均分成 ${divisor} 份，每份 ${quotient}。`
    });
  }

  function genG2Mixed(topic) {
    const mode = ri(1, 4);
    if (mode === 1) {
      const a = ri(1, 30);
      const b = ri(2, 8);
      const c = ri(2, 8);
      return numeric(topic, `${a} + ${b} × ${c} = ?`, a + b * c, {
        hint: "先算乘法，再算加法。",
        explanation: `先算乘法：${b} × ${c} = ${b * c}；再算加法：${a} + ${b * c} = ${a + b * c}。`
      });
    }
    if (mode === 2) {
      const b = ri(2, 8);
      const c = ri(2, 8);
      const product = b * c;
      const a = ri(1, product - 1);
      return numeric(topic, `${b} × ${c} - ${a} = ?`, product - a, {
        hint: "先算乘法，再算减法。",
        explanation: `先算乘法：${b} × ${c} = ${product}；再算减法：${product} - ${a} = ${product - a}。`
      });
    }
    if (mode === 3) {
      const c = ri(1, 30);
      const divisor = ri(2, 9);
      const quotient = ri(2, 9);
      const dividend = divisor * quotient;
      return numeric(topic, `${c} + ${dividend} ÷ ${divisor} = ?`, c + quotient, {
        hint: "先算除法，再算加法。",
        explanation: `先算除法：${dividend} ÷ ${divisor} = ${quotient}；再算加法：${c} + ${quotient} = ${c + quotient}。`
      });
    }
    const a = ri(2, 9);
    const b = ri(2, 9);
    const c = ri(1, 20);
    return numeric(topic, `${a} × ${b} + ${c} = ?`, a * b + c, {
      hint: "先算乘法，再算加法。",
      explanation: `先算乘法：${a} × ${b} = ${a * b}；再算加法：${a * b} + ${c} = ${a * b + c}。`
    });
  }

  function genG2Measure(topic) {
    const mode = ri(1, 5);
    if (mode === 1) {
      return numeric(topic, "1 米等于多少厘米？", 100, {
        unit: "厘米",
        hint: "1 米 = 100 厘米。",
        explanation: "1 米里面有 100 个 1 厘米，所以 1 米 = 100 厘米。"
      });
    }
    if (mode === 2) {
      const meters = ri(1, 5);
      const cm = ri(10, 90);
      return numeric(topic, `${meters} 米 ${cm} 厘米等于多少厘米？`, meters * 100 + cm, {
        unit: "厘米",
        hint: "先把米换成厘米。",
        explanation: `${meters} 米 = ${meters * 100} 厘米，${meters * 100} + ${cm} = ${meters * 100 + cm}（厘米）。`
      });
    }
    if (mode === 3) {
      const meters = ri(2, 8);
      return numeric(topic, `${meters} 米等于多少厘米？`, meters * 100, {
        unit: "厘米",
        hint: "1 米 = 100 厘米。",
        explanation: `${meters} 米就是 ${meters} 个 100 厘米，${meters} × 100 = ${meters * 100}（厘米）。`
      });
    }
    if (mode === 4) {
      const meters = ri(1, 4);
      const cm = ri(20, 85);
      return numeric(topic, `一根绳子长 ${meters} 米，剪去 ${cm} 厘米，还剩多少厘米？`, meters * 100 - cm, {
        unit: "厘米",
        hint: "先统一单位，都换成厘米。",
        explanation: `${meters} 米 = ${meters * 100} 厘米，${meters * 100} - ${cm} = ${meters * 100 - cm}（厘米）。`
      });
    }
    const a = ri(2, 6);
    const b = ri(15, 80);
    return numeric(topic, `${a} 米减去 ${b} 厘米，还剩多少厘米？`, a * 100 - b, {
      unit: "厘米",
      hint: "先把米换成厘米再减。",
      explanation: `${a} 米 = ${a * 100} 厘米，${a * 100} - ${b} = ${a * 100 - b}（厘米）。`
    });
  }

  function genG2Word(topic) {
    const name = pick(["小星", "乐乐", "果果", "朵朵", "小满", "阿布"]);
    const mode = ri(1, 5);
    if (mode === 1) {
      const perBox = ri(3, 9);
      const boxes = ri(3, 9);
      return numeric(topic, `每盒有 ${perBox} 支彩笔，${boxes} 盒一共有多少支？`, perBox * boxes, {
        unit: "支",
        hint: "求几个几相加，用乘法。",
        explanation: `每盒 ${perBox} 支，${boxes} 盒就是 ${boxes} 个 ${perBox}，用乘法：${perBox} × ${boxes} = ${perBox * boxes}（支）。`
      });
    }
    if (mode === 2) {
      const friends = ri(3, 8);
      const each = ri(3, 9);
      const total = friends * each;
      return numeric(topic, `有 ${total} 块饼干，平均分给 ${friends} 个小朋友，每人分到多少块？`, each, {
        unit: "块",
        hint: "平均分，用除法。",
        explanation: `把 ${total} 块平均分成 ${friends} 份，求每份是多少，用除法：${total} ÷ ${friends} = ${each}（块）。`
      });
    }
    if (mode === 3) {
      const a = ri(35, 80);
      const b = ri(12, 40);
      return numeric(topic, `书架上有 ${a} 本书，又放上 ${b} 本，现在一共有多少本？`, a + b, {
        unit: "本",
        hint: "“又放上”表示增加，用加法。",
        explanation: `原来的 ${a} 本加上又放上的 ${b} 本：${a} + ${b} = ${a + b}（本）。`
      });
    }
    if (mode === 4) {
      const a = ri(50, 100);
      const b = ri(10, a - 5);
      return numeric(topic, `${name}有 ${a} 元，买文具用了 ${b} 元，还剩多少元？`, a - b, {
        unit: "元",
        hint: "花掉了一部分，求剩下多少，用减法。",
        explanation: `用原来的钱减去花掉的钱：${a} - ${b} = ${a - b}（元）。`
      });
    }
    const boxes = ri(2, 5);
    const perBox = ri(6, 9);
    const given = ri(3, 10);
    const total = boxes * perBox;
    return numeric(topic, `${name}有 ${boxes} 盒贴纸，每盒 ${perBox} 张，送给同学 ${given} 张，还剩多少张？`, total - given, {
      unit: "张",
      hint: "先算一共有多少张，再减去送出的。",
      explanation: `先算总数：${perBox} × ${boxes} = ${total}（张）；再算剩下：${total} - ${given} = ${total - given}（张）。`
    });
  }

  /* ---------------------------------- 三年级题目 ---------------------------------- */

  function genG3AddSub(topic) {
    const useFourDigit = coin(0.55);
    if (coin(0.5)) {
      const a = useFourDigit ? ri(1200, 5200) : ri(135, 780);
      const b = useFourDigit ? ri(105, Math.min(4600, 9999 - a)) : ri(105, 999 - a);
      const sum = a + b;
      return numeric(topic, `${a} + ${b} = ?`, sum, {
        hint: "相同数位对齐，从个位加起。",
        explanation: `${verticalBlock(a, b, sum, "+")}\n\n相同数位对齐，从个位加起，满十向前一位进 1。`
      });
    }

    const a = useFourDigit ? ri(1250, 9999) : ri(235, 998);
    const b = useFourDigit ? ri(105, a - 120) : ri(105, a - 80);
    const difference = a - b;
    return numeric(topic, `${a} - ${b} = ?`, difference, {
      hint: "相同数位对齐，从个位减起，不够减就向前一位借 1。",
      explanation: `${verticalBlock(a, b, difference, "-")}\n\n相同数位对齐，从个位减起。哪一位不够减，就从前一位退 1 当 10。`
    });
  }

  function genG3Multiply(topic) {
    const mode = ri(1, 10);
    if (mode <= 5) {
      const a = ri(12, 98);
      const b = ri(2, 9);
      const aTens = Math.floor(a / 10) * 10;
      const aOnes = a % 10;
      return numeric(topic, `${a} × ${b} = ?`, a * b, {
        hint: "把两位数拆成整十数和一位数，分别相乘。",
        explanation: `${a} × ${b}\n= ${aTens} × ${b} + ${aOnes} × ${b}\n= ${aTens * b} + ${aOnes * b}\n= ${a * b}`
      });
    }
    if (mode <= 9) {
      const a = ri(12, 48);
      const b = ri(12, 29);
      const bTens = Math.floor(b / 10) * 10;
      const bOnes = b % 10;
      return numeric(topic, `${a} × ${b} = ?`, a * b, {
        hint: "把两位数拆成整十数和一位数，分别相乘再相加。",
        explanation: `${a} × ${b}\n= ${a} × ${bTens} + ${a} × ${bOnes}\n= ${a * bTens} + ${a * bOnes}\n= ${a * b}`
      });
    }
    const a = ri(105, 498);
    const b = ri(2, 9);
    const aHundreds = Math.floor(a / 100) * 100;
    const aRest = a % 100;
    return numeric(topic, `${a} × ${b} = ?`, a * b, {
      hint: "把三位数拆成整百数、整十数和一位数。",
      explanation: `${a} × ${b}\n= ${aHundreds} × ${b} + ${aRest} × ${b}\n= ${aHundreds * b} + ${aRest * b}\n= ${a * b}`
    });
  }

  function genG3Divide(topic) {
    if (coin(0.58)) {
      const divisor = ri(2, 9);
      const minQuotient = Math.ceil(100 / divisor);
      const maxQuotient = Math.floor(999 / divisor);
      const quotient = ri(minQuotient, maxQuotient);
      const dividend = divisor * quotient;
      return numeric(topic, `${dividend} ÷ ${divisor} = ?`, quotient, {
        hint: `想一想：${divisor} 乘几等于 ${dividend}？`,
        explanation: `除法是乘法的逆运算。因为 ${divisor} × ${quotient} = ${dividend}，所以 ${dividend} ÷ ${divisor} = ${quotient}。`
      });
    }

    const divisor = ri(3, 9);
    const remainder = ri(1, divisor - 1);
    const maxQuotient = Math.floor((999 - remainder) / divisor);
    const quotient = ri(12, Math.min(75, maxQuotient));
    const dividend = divisor * quotient + remainder;
    const base = divisor * quotient;
    const askRemainder = coin(0.55);
    const shared = {
      hint: `想：${divisor} 乘几最接近 ${dividend}，但不超过它。`,
      explanation: `${divisor} × ${quotient} = ${base}，${dividend} - ${base} = ${remainder}。所以 ${dividend} ÷ ${divisor} 的商是 ${quotient}，余数是 ${remainder}。`
    };
    if (askRemainder) {
      return numeric(topic, `${dividend} ÷ ${divisor} 的余数是多少？`, remainder, {
        ...shared,
        unit: ""
      });
    }
    return numeric(topic, `${dividend} ÷ ${divisor} 的商是多少？`, quotient, shared);
  }

  function genG3Mixed(topic) {
    const mode = ri(1, 6);
    if (mode === 1) {
      const a = ri(5, 40);
      const b = ri(5, 40);
      const c = ri(2, 9);
      return numeric(topic, `(${a} + ${b}) × ${c} = ?`, (a + b) * c, {
        hint: "有括号，先算括号里面的。",
        explanation: `先算括号：${a} + ${b} = ${a + b}；再算乘法：${a + b} × ${c} = ${(a + b) * c}。`
      });
    }
    if (mode === 2) {
      const a = ri(3, 12);
      const b = ri(3, 12);
      const product = a * b;
      const c = ri(2, product - 1);
      return numeric(topic, `${a} × ${b} - ${c} = ?`, product - c, {
        hint: "没有括号，先算乘法，再算减法。",
        explanation: `先算乘法：${a} × ${b} = ${product}；再算减法：${product} - ${c} = ${product - c}。`
      });
    }
    if (mode === 3) {
      const a = ri(10, 60);
      const b = ri(2, 8);
      const c = ri(2, 8);
      return numeric(topic, `${a} + ${b} × ${c} = ?`, a + b * c, {
        hint: "先算乘法，再算加法。",
        explanation: `先算乘法：${b} × ${c} = ${b * c}；再算加法：${a} + ${b * c} = ${a + b * c}。`
      });
    }
    if (mode === 4) {
      const a = ri(20, 60);
      const b = ri(3, a - 2);
      const c = ri(2, 8);
      return numeric(topic, `(${a} - ${b}) × ${c} = ?`, (a - b) * c, {
        hint: "有括号，先算括号里面的减法。",
        explanation: `先算括号：${a} - ${b} = ${a - b}；再算乘法：${a - b} × ${c} = ${(a - b) * c}。`
      });
    }
    if (mode === 5) {
      const divisor = ri(2, 9);
      const quotient = ri(3, 12);
      const dividend = divisor * quotient;
      const c = ri(5, 40);
      return numeric(topic, `${dividend} ÷ ${divisor} + ${c} = ?`, quotient + c, {
        hint: "先算除法，再算加法。",
        explanation: `先算除法：${dividend} ÷ ${divisor} = ${quotient}；再算加法：${quotient} + ${c} = ${quotient + c}。`
      });
    }
    const a = ri(3, 9);
    const b = ri(5, 30);
    const c = ri(5, 30);
    return numeric(topic, `${a} × (${b} + ${c}) = ?`, a * (b + c), {
      hint: "有括号，先算括号里面的加法。",
      explanation: `先算括号：${b} + ${c} = ${b + c}；再算乘法：${a} × ${b + c} = ${a * (b + c)}。`
    });
  }

  function genG3Fraction(topic) {
    const mode = ri(1, 3);
    if (mode === 1) {
      const d = ri(4, 10);
      const n1 = ri(1, d - 2);
      const n2 = ri(1, d - n1);
      const sum = n1 + n2;
      const result = fractionString(sum, d);
      const simplified = gcd(sum, d) > 1;
      return fractionQuestion(topic, `${n1}/${d} + ${n2}/${d} = ?`, sum, d, {
        hint: "同分母分数相加，分母不变，分子相加。",
        explanation: `同分母分数相加，分母不变，分子相加：${n1}/${d} + ${n2}/${d} = ${sum}/${d}。${simplified ? `约分后是 ${result}。` : ""}`
      });
    }
    if (mode === 2) {
      const d = ri(4, 10);
      const n1 = ri(3, d - 1);
      const n2 = ri(1, n1 - 1);
      const difference = n1 - n2;
      const result = fractionString(difference, d);
      const simplified = gcd(difference, d) > 1;
      return fractionQuestion(topic, `${n1}/${d} - ${n2}/${d} = ?`, difference, d, {
        hint: "同分母分数相减，分母不变，分子相减。",
        explanation: `同分母分数相减，分母不变，分子相减：${n1}/${d} - ${n2}/${d} = ${difference}/${d}。${simplified ? `约分后是 ${result}。` : ""}`
      });
    }
    const d = ri(4, 10);
    const n = ri(1, d - 1);
    return fractionQuestion(topic, `1 - ${n}/${d} = ?`, d - n, d, {
      hint: "把 1 看成和减数同分母的分数。",
      explanation: `把 1 看成 ${d}/${d}：${d}/${d} - ${n}/${d} = ${d - n}/${d}。${gcd(d - n, d) > 1 ? `约分后是 ${fractionString(d - n, d)}。` : ""}`
    });
  }

  function genG3Perimeter(topic) {
    const mode = ri(1, 4);
    if (mode === 1) {
      const length = ri(6, 20);
      const width = ri(3, length - 1);
      return numeric(topic, `一个长方形长 ${length} 厘米，宽 ${width} 厘米，周长是多少厘米？`, 2 * (length + width), {
        unit: "厘米",
        hint: "长方形周长 =（长 + 宽）× 2。",
        explanation: `长方形的周长 =（长 + 宽）× 2 =（${length} + ${width}）× 2 = ${2 * (length + width)}（厘米）。`
      });
    }
    if (mode === 2) {
      const side = ri(4, 15);
      return numeric(topic, `一个正方形的边长是 ${side} 厘米，周长是多少厘米？`, side * 4, {
        unit: "厘米",
        hint: "正方形周长 = 边长 × 4。",
        explanation: `正方形的周长 = 边长 × 4 = ${side} × 4 = ${side * 4}（厘米）。`
      });
    }
    if (mode === 3) {
      const length = ri(5, 18);
      const width = ri(3, length - 1);
      return numeric(topic, `一个长方形长 ${length} 米，宽 ${width} 米，面积是多少平方米？`, length * width, {
        unit: "平方米",
        hint: "长方形面积 = 长 × 宽。",
        explanation: `长方形的面积 = 长 × 宽 = ${length} × ${width} = ${length * width}（平方米）。`
      });
    }
    const side = ri(4, 12);
    return numeric(topic, `一块正方形手帕的边长是 ${side} 分米，它的面积是多少平方分米？`, side * side, {
      unit: "平方分米",
      hint: "正方形面积 = 边长 × 边长。",
      explanation: `正方形的面积 = 边长 × 边长 = ${side} × ${side} = ${side * side}（平方分米）。`
    });
  }

  function genG3Time(topic) {
    const startHour = ri(8, 19);
    const startMinute = pick([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50]);
    const duration = pick([25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90]);
    const startTotal = startHour * 60 + startMinute;
    const endTotal = startTotal + duration;
    const endHour = Math.floor(endTotal / 60);
    const endMinute = endTotal % 60;
    const toHour = 60 - startMinute;
    return numeric(
      topic,
      `从 ${timeText(startTotal)} 到 ${timeText(endTotal)}，经过了多长时间？`,
      duration,
      {
        unit: "分钟",
        hint: "可以先把两个时刻都换成分钟数，再相减。",
        explanation: startMinute === 0
          ? `${timeText(endTotal)} - ${timeText(startTotal)} = ${endHour - startHour} 小时 ${endMinute} 分钟，也就是 ${duration} 分钟。`
          : `从 ${timeText(startTotal)} 到 ${String(endHour).padStart(2, "0")}:00 是 ${toHour} 分钟，再到 ${timeText(endTotal)} 是 ${endMinute} 分钟，一共 ${toHour} + ${endMinute} = ${duration}（分钟）。`
      }
    );
  }

  function genG3Word(topic) {
    const mode = ri(1, 6);
    if (mode === 1) {
      const price = ri(12, 45);
      const count = ri(3, 6);
      return numeric(topic, `一本故事书 ${price} 元，买 ${count} 本需要多少元？`, price * count, {
        unit: "元",
        hint: "求几个相同加数的和，用乘法。",
        explanation: `总价 = 单价 × 数量 = ${price} × ${count} = ${price * count}（元）。`
      });
    }
    if (mode === 2) {
      const perClass = ri(24, 38);
      const classes = ri(3, 6);
      const total = perClass * classes;
      return numeric(topic, `三年级有 ${total} 人，平均分成 ${classes} 个班，每班有多少人？`, perClass, {
        unit: "人",
        hint: "平均分，用除法。",
        explanation: `每班人数 = 总人数 ÷ 班数 = ${total} ÷ ${classes} = ${perClass}（人）。`
      });
    }
    if (mode === 3) {
      const apples = ri(120, 350);
      const less = ri(25, 90);
      return numeric(topic, `果园里有 ${apples} 棵苹果树，梨树比苹果树少 ${less} 棵，梨树有多少棵？`, apples - less, {
        unit: "棵",
        hint: "“比……少”用减法。",
        explanation: `梨树的棵数 = 苹果树的棵数 - ${less} = ${apples} - ${less} = ${apples - less}（棵）。`
      });
    }
    if (mode === 4) {
      const speed = ri(55, 75);
      const minutes = ri(6, 12);
      return numeric(topic, `小明每分钟走 ${speed} 米，走了 ${minutes} 分钟，一共走了多少米？`, speed * minutes, {
        unit: "米",
        hint: "路程 = 速度 × 时间。",
        explanation: `路程 = 速度 × 时间 = ${speed} × ${minutes} = ${speed * minutes}（米）。`
      });
    }
    if (mode === 5) {
      const total = ri(240, 500);
      const borrowed = ri(60, 130);
      const returned = ri(20, 60);
      return numeric(topic, `学校图书角有 ${total} 本书，借出 ${borrowed} 本，又还回 ${returned} 本，现在有多少本？`, total - borrowed + returned, {
        unit: "本",
        hint: "先减去借出的，再加上还回的。",
        explanation: `现在的书 = ${total} - ${borrowed} + ${returned} = ${total - borrowed + returned}（本）。`
      });
    }
    const boxes = ri(2, 5);
    const perBox = ri(10, 16);
    const drunk = ri(3, 12);
    const total = boxes * perBox;
    return numeric(topic, `妈妈买了 ${boxes} 箱牛奶，每箱 ${perBox} 盒，喝了 ${drunk} 盒，还剩多少盒？`, total - drunk, {
      unit: "盒",
      hint: "先算一共多少盒，再减去喝掉的。",
      explanation: `一共有 ${perBox} × ${boxes} = ${total}（盒），还剩 ${total} - ${drunk} = ${total - drunk}（盒）。`
    });
  }

  /* ---------------------------------- 四年级题目 ---------------------------------- */

  function genG4BigNum(topic) {
    if (coin(0.5)) {
      const a = ri(1250, 48000);
      const b = ri(1050, Math.min(49999, 99999 - a));
      const sum = a + b;
      return numeric(topic, `${a} + ${b} = ?`, sum, {
        hint: "相同数位对齐，从个位加起，满十进一。",
        explanation: `${verticalBlock(a, b, sum, "+")}\n\n数位较多时更要相同数位对齐。从个位加起，哪一位满十就向前一位进 1。`
      });
    }
    const a = ri(12000, 99999);
    const b = ri(1250, a - 1200);
    const difference = a - b;
    return numeric(topic, `${a} - ${b} = ?`, difference, {
      hint: "相同数位对齐，从个位减起。",
      explanation: `${verticalBlock(a, b, difference, "-")}\n\n相同数位对齐，从个位减起。哪一位不够减，就向前一位借 1 当 10。`
    });
  }

  function genG4Multiply(topic) {
    const a = ri(105, 986);
    const b = ri(12, 89);
    const bTens = Math.floor(b / 10) * 10;
    const bOnes = b % 10;
    const firstPartial = a * bTens;
    const secondPartial = a * bOnes;
    return numeric(topic, `${a} × ${b} = ?`, a * b, {
      hint: "把两位数拆成整十数和一位数，分别相乘，再把积相加。",
      explanation: `${a} × ${b}\n= ${a} × ${bTens} + ${a} × ${bOnes}\n= ${firstPartial} + ${secondPartial}\n= ${a * b}`
    });
  }

  function genG4Divide(topic) {
    if (coin(0.52)) {
      const useFourDigit = coin(0.5);
      const divisor = ri(12, 89);
      const minQuotient = Math.ceil((useFourDigit ? 1000 : 100) / divisor);
      const maxQuotient = Math.min(99, Math.floor((useFourDigit ? 9999 : 999) / divisor));
      const quotient = ri(minQuotient, maxQuotient);
      const dividend = divisor * quotient;
      return numeric(topic, `${dividend} ÷ ${divisor} = ?`, quotient, {
        hint: "先看被除数的前两位，判断商是几位数。",
        explanation: `想：${divisor} 乘几等于 ${dividend}？因为 ${divisor} × ${quotient} = ${dividend}，所以 ${dividend} ÷ ${divisor} = ${quotient}。`
      });
    }

    const divisor = ri(12, 49);
    const remainder = ri(1, divisor - 1);
    const minQuotient = Math.ceil(100 / divisor);
    const maxQuotient = Math.min(80, Math.floor((999 - remainder) / divisor));
    const quotient = ri(minQuotient, maxQuotient);
    const dividend = divisor * quotient + remainder;
    const base = divisor * quotient;
    const askRemainder = coin(0.52);
    const shared = {
      hint: `想：${divisor} 乘几最接近 ${dividend}，但不超过它。`,
      explanation: `${divisor} × ${quotient} = ${base}，${dividend} - ${base} = ${remainder}。所以商是 ${quotient}，余数是 ${remainder}。`
    };
    if (askRemainder) {
      return numeric(topic, `${dividend} ÷ ${divisor} 的余数是多少？`, remainder, shared);
    }
    return numeric(topic, `${dividend} ÷ ${divisor} 的商是多少？`, quotient, shared);
  }

  function genG4Mixed(topic) {
    const mode = ri(1, 6);
    if (mode === 1) {
      const a = ri(15, 90);
      const b = ri(15, 90);
      const c = ri(2, 9);
      return numeric(topic, `(${a} + ${b}) × ${c} = ?`, (a + b) * c, {
        hint: "先算括号里的加法，再算乘法。",
        explanation: `先算括号：${a} + ${b} = ${a + b}；再算乘法：${a + b} × ${c} = ${(a + b) * c}。`
      });
    }
    if (mode === 2) {
      const a = ri(12, 40);
      const b = ri(3, 9);
      const product = a * b;
      const c = ri(2, product - 1);
      return numeric(topic, `${a} × ${b} - ${c} = ?`, product - c, {
        hint: "先算乘法，再算减法。",
        explanation: `先算乘法：${a} × ${b} = ${product}；再算减法：${product} - ${c} = ${product - c}。`
      });
    }
    if (mode === 3) {
      const a = ri(3, 12);
      const b = ri(20, 60);
      const c = ri(3, b - 2);
      return numeric(topic, `${a} × (${b} - ${c}) = ?`, a * (b - c), {
        hint: "有括号，先算括号里的减法。",
        explanation: `先算括号：${b} - ${c} = ${b - c}；再算乘法：${a} × ${b - c} = ${a * (b - c)}。`
      });
    }
    if (mode === 4) {
      const divisor = ri(3, 9);
      const quotient = ri(4, 20);
      const dividend = divisor * quotient;
      const c = ri(10, 80);
      return numeric(topic, `${dividend} ÷ ${divisor} + ${c} = ?`, quotient + c, {
        hint: "先算除法，再算加法。",
        explanation: `先算除法：${dividend} ÷ ${divisor} = ${quotient}；再算加法：${quotient} + ${c} = ${quotient + c}。`
      });
    }
    if (mode === 5) {
      const c = ri(2, 9);
      const b = ri(3, 12);
      const a = c + b + ri(10, 40);
      return numeric(topic, `${a} - ${b} × ${c} = ?`, a - b * c, {
        hint: "先算乘法，再算减法。",
        explanation: `先算乘法：${b} × ${c} = ${b * c}；再算减法：${a} - ${b * c} = ${a - b * c}。`
      });
    }
    const a = ri(3, 9);
    const b = ri(4, 12);
    const c = ri(4, 12);
    return numeric(topic, `${a} × ${b} + ${b} × ${c} = ?`, a * b + b * c, {
      hint: "两个乘法可以分别算，也可以先算加起来再乘。",
      explanation: `方法一：${a} × ${b} + ${b} × ${c} = ${a * b} + ${b * c} = ${a * b + b * c}。\n也可以提公因数：(${a} + ${c}) × ${b} = ${a + c} × ${b} = ${a * b + b * c}。`
    });
  }

  function genG4Decimal(topic) {
    const mode = ri(1, 4);
    if (mode === 1) {
      const aTenths = ri(20, 499);
      const bTenths = ri(10, 300);
      const a = aTenths / 10;
      const b = bTenths / 10;
      return numeric(topic, `${fixed(a, 1)} + ${fixed(b, 1)} = ?`, (aTenths + bTenths) / 10, {
        hint: "小数点对齐，从末位算起。",
        explanation: `把小数点对齐，也就是相同数位对齐，按整数加法计算，最后在结果里点上小数点：${fixed(a, 1)} + ${fixed(b, 1)} = ${fmt((aTenths + bTenths) / 10)}。`
      });
    }
    if (mode === 2) {
      const aTenths = ri(20, 499);
      const bHundredths = ri(105, 2999);
      const a = aTenths / 10;
      const b = bHundredths / 100;
      return numeric(topic, `${fixed(a, 1)} + ${fixed(b, 2)} = ?`, (aTenths * 10 + bHundredths) / 100, {
        hint: "位数不同时，可以在末尾补 0 再对齐。",
        explanation: `${fixed(a, 1)} 可以看成 ${fixed(a, 2)}，小数点对齐后相加：${fixed(a, 2)} + ${fixed(b, 2)} = ${fmt((aTenths * 10 + bHundredths) / 100)}。`
      });
    }
    if (mode === 3) {
      const aHundredths = ri(1500, 4999);
      const bHundredths = ri(105, 1400);
      const a = aHundredths / 100;
      const b = bHundredths / 100;
      return numeric(topic, `${fixed(a, 2)} - ${fixed(b, 2)} = ?`, (aHundredths - bHundredths) / 100, {
        hint: "小数点对齐，从末位减起。",
        explanation: `小数点对齐，按整数减法计算，最后点上小数点：${fixed(a, 2)} - ${fixed(b, 2)} = ${fmt((aHundredths - bHundredths) / 100)}。`
      });
    }
    const aTenths = ri(300, 600);
    const bTenths = ri(50, 290);
    return numeric(topic, `${fixed(aTenths / 10, 1)} - ${fixed(bTenths / 10, 1)} = ?`, (aTenths - bTenths) / 10, {
      hint: "小数点对齐，从末位减起，不够减就向前一位借 1。",
      explanation: `小数点对齐，从末位减起：${fixed(aTenths / 10, 1)} - ${fixed(bTenths / 10, 1)} = ${fmt((aTenths - bTenths) / 10)}。`
    });
  }

  function genG4Law(topic) {
    const mode = ri(1, 6);
    if (mode === 1) {
      const a = ri(3, 19);
      return numeric(topic, `简便计算：25 × ${a} × 4 = ?`, 100 * a, {
        hint: "25 和 4 是一对好朋友，先算它们。",
        explanation: `25 × ${a} × 4\n= (25 × 4) × ${a}\n= 100 × ${a}\n= ${100 * a}`
      });
    }
    if (mode === 2) {
      const a = ri(2, 9);
      return numeric(topic, `简便计算：125 × ${a} × 8 = ?`, 1000 * a, {
        hint: "125 × 8 = 1000，先把它们算出来。",
        explanation: `125 × ${a} × 8\n= (125 × 8) × ${a}\n= 1000 × ${a}\n= ${1000 * a}`
      });
    }
    if (mode === 3) {
      const a = ri(12, 48);
      return numeric(topic, `简便计算：99 × ${a} + ${a} = ?`, 100 * a, {
        hint: "99 个 a 再加 1 个 a，就是 100 个 a。",
        explanation: `99 × ${a} + ${a}\n= 99 × ${a} + 1 × ${a}\n= (99 + 1) × ${a}\n= 100 × ${a}\n= ${100 * a}`
      });
    }
    if (mode === 4) {
      const a = ri(12, 48);
      return numeric(topic, `简便计算：${a} × 102 = ?`, 102 * a, {
        hint: "把 102 拆成 100 + 2。",
        explanation: `${a} × 102\n= ${a} × (100 + 2)\n= ${a} × 100 + ${a} × 2\n= ${a * 100} + ${a * 2}\n= ${102 * a}`
      });
    }
    if (mode === 5) {
      const a = ri(3, 12) * 4;
      return numeric(topic, `简便计算：${a} × 25 = ?`, a * 25, {
        hint: "把 a 拆成 4 的倍数，4 × 25 = 100。",
        explanation: `${a} × 25\n= ${a / 4} × 4 × 25\n= ${a / 4} × (4 × 25)\n= ${a / 4} × 100\n= ${a * 25}`
      });
    }
    const a = ri(12, 48);
    return numeric(topic, `简便计算：${a} × 99 = ?`, a * 99, {
      hint: "把 99 看成 100 - 1。",
      explanation: `${a} × 99\n= ${a} × (100 - 1)\n= ${a} × 100 - ${a} × 1\n= ${a * 100} - ${a}\n= ${a * 99}`
    });
  }

  function genG4Angle(topic) {
    const mode = ri(1, 3);
    if (mode === 1) {
      const a = ri(30, 100);
      const b = ri(30, 140 - a);
      const c = 180 - a - b;
      return numeric(topic, `三角形的一个角是 ${a}°，另一个角是 ${b}°，第三个角是多少度？`, c, {
        unit: "°",
        hint: "三角形的内角和是 180°。",
        explanation: `三角形内角和是 180°：180° - ${a}° - ${b}° = ${c}°。`
      });
    }
    if (mode === 2) {
      const angle = ri(20, 160);
      return numeric(topic, `一个平角减去 ${angle}°，还剩多少度？`, 180 - angle, {
        unit: "°",
        hint: "平角是 180°。",
        explanation: `平角是 180°：180° - ${angle}° = ${180 - angle}°。`
      });
    }
    const angle = ri(10, 80);
    return numeric(topic, `一个直角减去 ${angle}°，还剩多少度？`, 90 - angle, {
      unit: "°",
      hint: "直角是 90°。",
      explanation: `直角是 90°：90° - ${angle}° = ${90 - angle}°。`
    });
  }

  function genG4Word(topic) {
    const mode = ri(1, 5);
    if (mode === 1) {
      const length = ri(12, 40);
      const width = ri(8, 25);
      return numeric(topic, `一块长方形菜地长 ${length} 米，宽 ${width} 米，面积是多少平方米？`, length * width, {
        unit: "平方米",
        hint: "长方形面积 = 长 × 宽。",
        explanation: `面积 = 长 × 宽 = ${length} × ${width} = ${length * width}（平方米）。`
      });
    }
    if (mode === 2) {
      const price = ri(45, 120);
      const count = ri(3, 6);
      const total = price * count;
      const paid = total < 300 ? 300 : total < 500 ? 500 : 1000;
      return numeric(topic, `一套运动服 ${price} 元，买 ${count} 套，付了 ${paid} 元，应找回多少元？`, paid - total, {
        unit: "元",
        hint: "先算一共花了多少元，再算找回多少元。",
        explanation: `一共花了 ${price} × ${count} = ${total}（元），应找回 ${paid} - ${total} = ${paid - total}（元）。`
      });
    }
    if (mode === 3) {
      const classes = ri(18, 36);
      const perClass = ri(35, 48);
      return numeric(topic, `学校有 ${classes} 个班，平均每班 ${perClass} 人，全校一共有多少人？`, classes * perClass, {
        unit: "人",
        hint: "求几个相同加数的和，用乘法。",
        explanation: `总人数 = 每班人数 × 班数 = ${perClass} × ${classes} = ${classes * perClass}（人）。`
      });
    }
    if (mode === 4) {
      const speed = ri(60, 90);
      const hours = ri(3, 8);
      return numeric(topic, `一辆汽车每小时行驶 ${speed} 千米，${hours} 小时行驶多少千米？`, speed * hours, {
        unit: "千米",
        hint: "路程 = 速度 × 时间。",
        explanation: `路程 = 速度 × 时间 = ${speed} × ${hours} = ${speed * hours}（千米）。`
      });
    }
    const perBox = ri(20, 35);
    return numeric(topic, `学校买了 12 箱图书，每箱 ${perBox} 本，平均分给 4 个班，每班分到多少本？`, perBox * 3, {
      unit: "本",
      hint: "先算一共有多少本，再平均分。",
      explanation: `一共有 ${perBox} × 12 = ${perBox * 12}（本），每班分到 ${perBox * 12} ÷ 4 = ${perBox * 3}（本）。`
    });
  }

  /* ---------------------------------- 五年级题目 ---------------------------------- */

  function genG5Decimal(topic) {
    const mode = ri(1, 4);
    if (mode === 1) {
      const aTenths = ri(11, 99);
      const bTenths = ri(11, 99);
      const a = aTenths / 10;
      const b = bTenths / 10;
      const product = (aTenths * bTenths) / 100;
      return numeric(topic, `${fixed(a, 1)} × ${fixed(b, 1)} = ?`, product, {
        hint: "先按整数乘法算，再看两个因数一共有几位小数。",
        explanation: `先按整数乘法算：${aTenths} × ${bTenths} = ${aTenths * bTenths}。两个因数一共有 2 位小数，所以积是 ${fmt(product)}。`
      });
    }
    if (mode === 2) {
      const aTenths = ri(12, 98);
      const b = ri(2, 9);
      const product = (aTenths * b) / 10;
      return numeric(topic, `${fixed(aTenths / 10, 1)} × ${b} = ?`, product, {
        hint: "先按整数乘法算，因数中有 1 位小数，积就有 1 位小数。",
        explanation: `先按 ${aTenths} × ${b} = ${aTenths * b} 计算，再点上 1 位小数，得到 ${fmt(product)}。`
      });
    }
    if (mode === 3) {
      const divisorTenths = ri(2, 9);
      const quotient = ri(2, 20);
      const dividendTenths = divisorTenths * quotient;
      const dividend = dividendTenths / 10;
      return numeric(topic, `${fmt(dividend)} ÷ ${fixed(divisorTenths / 10, 1)} = ?`, quotient, {
        hint: "把除数和被除数的小数点同时向右移动一位。",
        explanation: `把除数和被除数的小数点同时向右移动一位：${fmt(dividend)} ÷ ${fixed(divisorTenths / 10, 1)} = ${dividendTenths} ÷ ${divisorTenths} = ${quotient}。`
      });
    }
    const quotientTenths = ri(11, 99);
    const divisor = ri(2, 9);
    const dividendTenths = quotientTenths * divisor;
    const dividend = dividendTenths / 10;
    return numeric(topic, `${fmt(dividend)} ÷ ${divisor} = ?`, quotientTenths / 10, {
      hint: "按整数除法计算，商的小数点要和被除数的小数点对齐。",
      explanation: `${fmt(dividend)} ÷ ${divisor}：先算 ${dividendTenths} ÷ ${divisor} = ${quotientTenths}，再点上小数点，商是 ${fixed(quotientTenths / 10, 1)}。`
    });
  }

  function genG5Fraction(topic) {
    if (coin(0.52)) {
      let d1;
      let d2;
      let den;
      let n1;
      let n2;
      let numerator;
      for (let attempt = 0; attempt < 80; attempt += 1) {
        d1 = ri(2, 10);
        d2 = ri(2, 10);
        if (d1 === d2) continue;
        den = lcm(d1, d2);
        if (den > 30) continue;
        n1 = ri(1, d1 - 1);
        n2 = ri(1, d2 - 1);
        numerator = n1 * (den / d1) + n2 * (den / d2);
        if (numerator <= den) break;
      }
      const left = n1 * (den / d1);
      const right = n2 * (den / d2);
      const result = fractionString(numerator, den);
      return fractionQuestion(topic, `${n1}/${d1} + ${n2}/${d2} = ?`, numerator, den, {
        hint: "先通分，把两个分数化成分母相同的分数。",
        explanation: `${d1} 和 ${d2} 的最小公倍数是 ${den}。\n${n1}/${d1} = ${left}/${den}，${n2}/${d2} = ${right}/${den}。\n${left}/${den} + ${right}/${den} = ${numerator}/${den}${result !== `${numerator}/${den}` ? `，约分后是 ${result}` : ""}。`
      });
    }

    let d1;
    let d2;
    let den;
    let n1;
    let n2;
    let numerator;
    for (let attempt = 0; attempt < 120; attempt += 1) {
      d1 = ri(2, 10);
      d2 = ri(2, 10);
      if (d1 === d2) continue;
      den = lcm(d1, d2);
      if (den > 30) continue;
      n1 = ri(1, d1 - 1);
      n2 = ri(1, d2 - 1);
      numerator = n1 * (den / d1) - n2 * (den / d2);
      if (numerator > 0) break;
    }
    if (numerator <= 0) {
      return genG5Fraction(topic);
    }
    const left = n1 * (den / d1);
    const right = n2 * (den / d2);
    const result = fractionString(numerator, den);
    return fractionQuestion(topic, `${n1}/${d1} - ${n2}/${d2} = ?`, numerator, den, {
      hint: "先通分，再按同分母分数减法计算。",
      explanation: `${d1} 和 ${d2} 的最小公倍数是 ${den}。\n${n1}/${d1} = ${left}/${den}，${n2}/${d2} = ${right}/${den}。\n${left}/${den} - ${right}/${den} = ${numerator}/${den}${result !== `${numerator}/${den}` ? `，约分后是 ${result}` : ""}。`
    });
  }

  function genG5Equation(topic) {
    const mode = ri(1, 5);
    if (mode === 1) {
      const a = ri(5, 50);
      const x = ri(3, 60);
      const b = a + x;
      return numeric(topic, `解方程：x + ${a} = ${b}，x = ?`, x, {
        hint: "等式两边同时减去一个数，等式仍然成立。",
        explanation: `x + ${a} = ${b}\nx = ${b} - ${a}\nx = ${x}`
      });
    }
    if (mode === 2) {
      const a = ri(5, 40);
      const x = ri(a + 1, 100);
      const b = x - a;
      return numeric(topic, `解方程：x - ${a} = ${b}，x = ?`, x, {
        hint: "等式两边同时加上一个数，等式仍然成立。",
        explanation: `x - ${a} = ${b}\nx = ${b} + ${a}\nx = ${x}`
      });
    }
    if (mode === 3) {
      const a = ri(30, 90);
      const b = ri(4, a - 5);
      const x = a - b;
      return numeric(topic, `解方程：${a} - x = ${b}，x = ?`, x, {
        hint: "被减数 - 差 = 减数。",
        explanation: `${a} - x = ${b}\nx = ${a} - ${b}\nx = ${x}`
      });
    }
    if (mode === 4) {
      const a = ri(2, 9);
      const x = ri(3, 12);
      const b = a * x;
      return numeric(topic, `解方程：${a}x = ${b}，x = ?`, x, {
        hint: "等式两边同时除以相同的数。",
        explanation: `${a}x = ${b}\nx = ${b} ÷ ${a}\nx = ${x}`
      });
    }
    const a = ri(2, 9);
    const b = ri(3, 12);
    const x = a * b;
    return numeric(topic, `解方程：x ÷ ${a} = ${b}，x = ?`, x, {
      hint: "被除数 = 除数 × 商。",
      explanation: `x ÷ ${a} = ${b}\nx = ${b} × ${a}\nx = ${x}`
    });
  }

  function genG5Mixed(topic) {
    const mode = ri(1, 5);
    if (mode === 1) {
      const aTenths = ri(11, 60);
      const bTenths = ri(11, 60);
      const c = ri(2, 6);
      const a = aTenths / 10;
      const b = bTenths / 10;
      return numeric(topic, `计算：(${fixed(a, 1)} + ${fixed(b, 1)}) × ${c} = ?`, (aTenths + bTenths) * c / 10, {
        hint: "有括号，先算括号里面的。",
        explanation: `先算括号：${fixed(a, 1)} + ${fixed(b, 1)} = ${fmt((aTenths + bTenths) / 10)}；再算乘法：${fmt((aTenths + bTenths) / 10)} × ${c} = ${fmt((aTenths + bTenths) * c / 10)}。`
      });
    }
    if (mode === 2) {
      const aTenths = ri(30, 99);
      const b = ri(2, 9);
      const cTenths = ri(5, 80);
      const a = aTenths / 10;
      const c = cTenths / 10;
      return numeric(topic, `计算：${fixed(a, 1)} × ${b} - ${fixed(c, 1)} = ?`, (aTenths * b - cTenths) / 10, {
        hint: "先算乘法，再算减法。",
        explanation: `先算乘法：${fixed(a, 1)} × ${b} = ${fmt((aTenths * b) / 10)}；再算减法：${fmt((aTenths * b) / 10)} - ${fixed(c, 1)} = ${fmt((aTenths * b - cTenths) / 10)}。`
      });
    }
    if (mode === 3) {
      const quotientTenths = ri(15, 80);
      const divisor = ri(2, 8);
      const dividendTenths = quotientTenths * divisor;
      const cTenths = ri(10, 60);
      const dividend = dividendTenths / 10;
      return numeric(topic, `计算：${fmt(dividend)} ÷ ${divisor} + ${fixed(cTenths / 10, 1)} = ?`, quotientTenths / 10 + cTenths / 10, {
        hint: "先算除法，再算加法。",
        explanation: `先算除法：${fmt(dividend)} ÷ ${divisor} = ${fmt(quotientTenths / 10)}；再算加法：${fmt(quotientTenths / 10)} + ${fixed(cTenths / 10, 1)} = ${fmt(quotientTenths / 10 + cTenths / 10)}。`
      });
    }
    if (mode === 4) {
      const aTenths = ri(50, 120);
      const bTenths = ri(10, 45);
      const c = ri(2, 7);
      const a = aTenths / 10;
      const b = bTenths / 10;
      return numeric(topic, `计算：(${fixed(a, 1)} - ${fixed(b, 1)}) × ${c} = ?`, (aTenths - bTenths) * c / 10, {
        hint: "有括号，先算括号里面的减法。",
        explanation: `先算括号：${fixed(a, 1)} - ${fixed(b, 1)} = ${fmt((aTenths - bTenths) / 10)}；再算乘法：${fmt((aTenths - bTenths) / 10)} × ${c} = ${fmt((aTenths - bTenths) * c / 10)}。`
      });
    }
    const a = ri(2, 5);
    const bTenths = ri(12, 45);
    const cTenths = ri(8, 35);
    const b = bTenths / 10;
    const c = cTenths / 10;
    return numeric(topic, `计算：${a} × (${fixed(b, 1)} + ${fixed(c, 1)}) = ?`, a * (bTenths + cTenths) / 10, {
      hint: "有括号，先算括号里面的加法。",
      explanation: `先算括号：${fixed(b, 1)} + ${fixed(c, 1)} = ${fmt((bTenths + cTenths) / 10)}；再算乘法：${a} × ${fmt((bTenths + cTenths) / 10)} = ${fmt(a * (bTenths + cTenths) / 10)}。`
    });
  }

  function genG5Unit(topic) {
    const units = [
      { from: "米", to: "厘米", factor: 100 },
      { from: "千克", to: "克", factor: 1000 },
      { from: "升", to: "毫升", factor: 1000 },
      { from: "平方米", to: "平方分米", factor: 100 },
      { from: "立方分米", to: "立方厘米", factor: 1000 },
      { from: "时", to: "分", factor: 60 },
      { from: "公顷", to: "平方米", factor: 10000 },
      { from: "日", to: "时", factor: 24 }
    ];
    const unit = pick(units);
    const halves = ri(2, 19);
    const value = halves / 2;
    const answer = value * unit.factor;
    return numeric(topic, `${fmt(value)} ${unit.from}等于多少${unit.to}？`, answer, {
      unit: unit.to,
      hint: `先想 1 ${unit.from}等于多少${unit.to}。`,
      explanation: `1 ${unit.from} = ${unit.factor} ${unit.to}，所以 ${fmt(value)} ${unit.from} = ${fmt(value)} × ${unit.factor} = ${fmt(answer)} ${unit.to}。`
    });
  }

  function genG5Volume(topic) {
    const mode = ri(1, 5);
    if (mode === 1) {
      const length = ri(4, 12);
      const width = ri(3, 10);
      const height = ri(2, 8);
      return numeric(topic, `一个长方体长 ${length} 厘米，宽 ${width} 厘米，高 ${height} 厘米，体积是多少立方厘米？`, length * width * height, {
        unit: "立方厘米",
        hint: "长方体体积 = 长 × 宽 × 高。",
        explanation: `体积 = 长 × 宽 × 高 = ${length} × ${width} × ${height} = ${length * width * height}（立方厘米）。`
      });
    }
    if (mode === 2) {
      const side = ri(3, 9);
      return numeric(topic, `一个正方体的棱长是 ${side} 厘米，体积是多少立方厘米？`, side ** 3, {
        unit: "立方厘米",
        hint: "正方体体积 = 棱长 × 棱长 × 棱长。",
        explanation: `体积 = ${side} × ${side} × ${side} = ${side ** 3}（立方厘米）。`
      });
    }
    if (mode === 3) {
      const length = ri(3, 8);
      const width = ri(2, 7);
      const height = ri(2, 6);
      const area = 2 * (length * width + length * height + width * height);
      return numeric(topic, `一个长方体长 ${length} 分米，宽 ${width} 分米，高 ${height} 分米，表面积是多少平方分米？`, area, {
        unit: "平方分米",
        hint: "表面积 =（长×宽 + 长×高 + 宽×高）× 2。",
        explanation: `表面积 =（${length}×${width} + ${length}×${height} + ${width}×${height}）× 2 =（${length * width} + ${length * height} + ${width * height}）× 2 = ${area}（平方分米）。`
      });
    }
    if (mode === 4) {
      const side = ri(2, 8);
      return numeric(topic, `一个正方体的棱长是 ${side} 分米，表面积是多少平方分米？`, 6 * side * side, {
        unit: "平方分米",
        hint: "正方体有 6 个相同的面。",
        explanation: `一个面的面积是 ${side} × ${side} = ${side * side}（平方分米），6 个面就是 ${side * side} × 6 = ${6 * side * side}（平方分米）。`
      });
    }
    const length = ri(3, 8);
    const width = ri(2, 7);
    const height = ri(2, 6);
    return numeric(topic, `一个长方体水箱，从里面量长 ${length} 分米，宽 ${width} 分米，高 ${height} 分米，最多能装多少升水？`, length * width * height, {
      unit: "升",
      hint: "1 立方分米 = 1 升。",
      explanation: `容积 = ${length} × ${width} × ${height} = ${length * width * height}（立方分米）。因为 1 立方分米 = 1 升，所以能装 ${length * width * height} 升水。`
    });
  }

  function genG5Word(topic) {
    const mode = ri(1, 5);
    if (mode === 1) {
      const denominator = ri(3, 8);
      const numerator = ri(1, denominator - 1);
      const total = denominator * ri(4, 12);
      return numeric(topic, `一盒有 ${total} 块糖，小星吃了这盒糖的 ${numerator}/${denominator}，吃了多少块？`, (total / denominator) * numerator, {
        unit: "块",
        hint: "先求每份是多少，再乘吃的份数。",
        explanation: `把 ${total} 块平均分成 ${denominator} 份，每份是 ${total} ÷ ${denominator} = ${total / denominator}（块）。吃了 ${numerator} 份，就是 ${total / denominator} × ${numerator} = ${(total / denominator) * numerator}（块）。`
      });
    }
    if (mode === 2) {
      const priceTenths = ri(15, 95);
      const weightTenths = ri(12, 35);
      const total = (priceTenths * weightTenths) / 100;
      return numeric(topic, `每千克苹果 ${fixed(priceTenths / 10, 1)} 元，买 ${fixed(weightTenths / 10, 1)} 千克需要多少元？`, total, {
        unit: "元",
        hint: "总价 = 单价 × 数量。",
        explanation: `总价 = 单价 × 数量 = ${fixed(priceTenths / 10, 1)} × ${fixed(weightTenths / 10, 1)} = ${fmt(total)}（元）。`
      });
    }
    if (mode === 3) {
      const total = ri(80, 180) * 5;
      return numeric(topic, `一条路长 ${total} 米，已经修了全长的 3/5，已经修了多少米？`, (total / 5) * 3, {
        unit: "米",
        hint: "把全长平均分成 5 份，修了其中的 3 份。",
        explanation: `先求 1 份：${total} ÷ 5 = ${total / 5}（米）；再求 3 份：${total / 5} × 3 = ${(total / 5) * 3}（米）。`
      });
    }
    if (mode === 4) {
      const base = ri(85, 95);
      const scores = [base - 4, base - 2, base, base + 2, base + 4];
      return numeric(topic, `小星 5 次跳绳的成绩分别是 ${scores.join("、")} 个，平均每次跳多少个？`, base, {
        unit: "个",
        hint: "平均数 = 总数 ÷ 份数。",
        explanation: `总数 = ${scores.join(" + ")} = ${base * 5}（个），平均数 = ${base * 5} ÷ 5 = ${base}（个）。`
      });
    }
    const priceTenths = ri(65, 95);
    const weight = ri(2, 5);
    const paid = 100;
    const total = (priceTenths / 10) * weight;
    return numeric(topic, `妈妈带 ${paid} 元去买苹果，每千克 ${fixed(priceTenths / 10, 1)} 元，买了 ${weight} 千克，还剩多少元？`, paid - total, {
      unit: "元",
      hint: "先算买苹果花了多少元。",
      explanation: `买苹果花了 ${fixed(priceTenths / 10, 1)} × ${weight} = ${fmt(total)}（元），还剩 ${paid} - ${fmt(total)} = ${fmt(paid - total)}（元）。`
    });
  }

  /* ---------------------------------- 六年级题目 ---------------------------------- */

  function genG6Fraction(topic) {
    if (coin(0.55)) {
      let d1;
      let d2;
      let n1;
      let n2;
      for (let attempt = 0; attempt < 40; attempt += 1) {
        d1 = ri(2, 12);
        d2 = ri(2, 12);
        n1 = ri(1, d1 - 1);
        n2 = ri(1, d2 - 1);
        if (n1 !== n2 || d1 !== d2) break;
      }
      const numerator = n1 * n2;
      const denominator = d1 * d2;
      const result = fractionString(numerator, denominator);
      return fractionQuestion(topic, `${n1}/${d1} × ${n2}/${d2} = ?`, numerator, denominator, {
        hint: "分数乘分数，分子相乘作分子，分母相乘作分母，能约分要约分。",
        explanation: `分子相乘：${n1} × ${n2} = ${numerator}；分母相乘：${d1} × ${d2} = ${denominator}。所以结果是 ${numerator}/${denominator}${result !== `${numerator}/${denominator}` ? `，约分后是 ${result}` : ""}。`
      });
    }
    let d1;
    let d2;
    let n1;
    let n2;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      d1 = ri(2, 10);
      d2 = ri(2, 10);
      n1 = ri(1, d1 - 1);
      n2 = ri(1, d2 - 1);
      if (n1 * d2 > 0) break;
    }
    const numerator = n1 * d2;
    const denominator = d1 * n2;
    const result = fractionString(numerator, denominator);
    return fractionQuestion(topic, `${n1}/${d1} ÷ ${n2}/${d2} = ?`, numerator, denominator, {
      hint: "除以一个分数，等于乘这个分数的倒数。",
      explanation: `除以 ${n2}/${d2}，就是乘它的倒数 ${d2}/${n2}：${n1}/${d1} × ${d2}/${n2} = ${numerator}/${denominator}${result !== `${numerator}/${denominator}` ? `，约分后是 ${result}` : ""}。`
    });
  }

  function genG6Percent(topic) {
    const mode = ri(1, 6);
    if (mode === 1) {
      const denominator = pick([4, 5, 10, 20, 25, 50]);
      const numerator = ri(1, denominator - 1);
      const percent = (numerator / denominator) * 100;
      return numeric(topic, `把 ${numerator}/${denominator} 化成百分数。`, percent, {
        unit: "%",
        hint: "先把分数化成分母是 100 的分数，或者用分子除以分母。",
        explanation: `${numerator}/${denominator} = ${numerator} ÷ ${denominator} = ${fmt(numerator / denominator)} = ${fmt(percent)}%。`
      });
    }
    if (mode === 2) {
      const base = ri(2, 20) * 20;
      const percent = ri(1, 9) * 10;
      const answer = (base * percent) / 100;
      return numeric(topic, `${base} 的 ${percent}% 是多少？`, answer, {
        hint: "求一个数的百分之几，用乘法。",
        explanation: `${base} × ${percent}% = ${base} × ${percent / 100} = ${fmt(answer)}。`
      });
    }
    if (mode === 3) {
      const original = ri(4, 15) * 20;
      const discount = pick([75, 80, 85, 90]);
      const names = { 75: "七五折", 80: "八折", 85: "八五折", 90: "九折" };
      const price = (original * discount) / 100;
      return numeric(topic, `一件衣服原价 ${original} 元，打${names[discount]}出售，现价多少元？`, price, {
        unit: "元",
        hint: "打几折就是按原价的百分之几十出售。",
        explanation: `${names[discount]}就是原价的 ${discount}%：${original} × ${discount}% = ${original} × ${discount / 100} = ${fmt(price)}（元）。`
      });
    }
    if (mode === 4) {
      const total = pick([40, 50]);
      const present = ri(Math.floor(total * 0.7), total - 1);
      const rate = (present / total) * 100;
      return numeric(topic, `六（1）班有 ${total} 人，今天出勤 ${present} 人，出勤率是多少？`, rate, {
        unit: "%",
        hint: "出勤率 = 出勤人数 ÷ 总人数 × 100%。",
        explanation: `出勤率 = ${present} ÷ ${total} × 100% = ${fmt(rate)}%。`
      });
    }
    if (mode === 5) {
      const base = ri(4, 20) * 20;
      const percent = ri(1, 4) * 10;
      const answer = base * (1 + percent / 100);
      return numeric(topic, `比 ${base} 多 ${percent}% 的数是多少？`, answer, {
        hint: "先求多的部分，再加上原来的数；也可以直接乘（1 + 百分率）。",
        explanation: `${base} 的 ${percent}% 是 ${base} × ${percent}% = ${(base * percent) / 100}，所以这个数是 ${base} + ${(base * percent) / 100} = ${fmt(answer)}。`
      });
    }
    const base = ri(4, 20) * 20;
    const percent = ri(1, 4) * 10;
    const result = base * (1 + percent / 100);
    return numeric(topic, `某数增加 ${percent}% 后是 ${fmt(result)}，这个数原来是多少？`, base, {
      hint: "把原来的数看作单位“1”，增加后就是原来的（1 + 百分率）。",
      explanation: `原来的数 × (1 + ${percent}%) = ${fmt(result)}，所以原来的数是 ${fmt(result)} ÷ ${fmt(1 + percent / 100)} = ${base}。`
    });
  }

  function genG6Ratio(topic) {
    const mode = ri(1, 4);
    if (mode === 1) {
      const a = ri(2, 5);
      const b = ri(2, 5);
      const parts = a + b;
      const total = parts * ri(4, 15);
      return numeric(topic, `把 ${total} 本书按 ${a}:${b} 分给甲、乙两个班，甲班分到多少本？`, (total / parts) * a, {
        unit: "本",
        hint: "先求总份数，再求每份是多少。",
        explanation: `总份数 = ${a} + ${b} = ${parts}（份），每份是 ${total} ÷ ${parts} = ${total / parts}（本）。甲班有 ${a} 份，分到 ${total / parts} × ${a} = ${(total / parts) * a}（本）。`
      });
    }
    if (mode === 2) {
      const a = ri(2, 5);
      const b = ri(2, 6);
      const knownA = a * ri(3, 12);
      const answer = (knownA / a) * b;
      return numeric(topic, `甲:乙 = ${a}:${b}，甲是 ${knownA}，乙是多少？`, answer, {
        hint: "先求 1 份是多少。",
        explanation: `甲有 ${a} 份，是 ${knownA}，所以 1 份是 ${knownA} ÷ ${a} = ${knownA / a}。乙有 ${b} 份，是 ${knownA / a} × ${b} = ${answer}。`
      });
    }
    if (mode === 3) {
      const ratioPart = ri(2, 6);
      const sugar = ri(5, 30);
      const water = sugar * ratioPart;
      return numeric(topic, `一杯糖水中糖和水的比是 1:${ratioPart}，糖有 ${sugar} 克，水有多少克？`, water, {
        unit: "克",
        hint: `糖占 1 份，水占 ${ratioPart} 份。`,
        explanation: `糖和水的比是 1:${ratioPart}，糖有 ${sugar} 克，说明 1 份是 ${sugar} 克。水有 ${ratioPart} 份，所以是 ${sugar} × ${ratioPart} = ${water}（克）。`
      });
    }
    const a = ri(2, 4);
    const b = ri(2, 5);
    const parts = a + b;
    const total = parts * ri(5, 16);
    const larger = Math.max(a, b);
    return numeric(topic, `两个数的比是 ${a}:${b}，它们的和是 ${total}，较大的数是多少？`, (total / parts) * larger, {
      hint: "先求总份数，再判断较大的数占几份。",
      explanation: `总份数 = ${a} + ${b} = ${parts}，每份是 ${total} ÷ ${parts} = ${total / parts}。较大的数占 ${larger} 份，是 ${total / parts} × ${larger} = ${(total / parts) * larger}。`
    });
  }

  function genG6Circle(topic) {
    const mode = ri(1, 5);
    const pi = 3.14;
    if (mode === 1) {
      const radius = ri(1, 10);
      const answer = round(2 * pi * radius, 2);
      return numeric(topic, `一个圆的半径是 ${radius} 厘米，它的周长是多少厘米？`, answer, {
        unit: "厘米",
        instruction: "π 取 3.14",
        hint: "圆的周长 C = 2πr。",
        explanation: `C = 2πr = 2 × 3.14 × ${radius} = ${fmt(answer)}（厘米）。`
      });
    }
    if (mode === 2) {
      const diameter = ri(2, 20);
      const answer = round(pi * diameter, 2);
      return numeric(topic, `一个圆的直径是 ${diameter} 厘米，它的周长是多少厘米？`, answer, {
        unit: "厘米",
        instruction: "π 取 3.14",
        hint: "圆的周长 C = πd。",
        explanation: `C = πd = 3.14 × ${diameter} = ${fmt(answer)}（厘米）。`
      });
    }
    if (mode === 3) {
      const radius = ri(1, 10);
      const answer = round(pi * radius * radius, 2);
      return numeric(topic, `一个圆的半径是 ${radius} 厘米，它的面积是多少平方厘米？`, answer, {
        unit: "平方厘米",
        instruction: "π 取 3.14",
        hint: "圆的面积 S = πr²。",
        explanation: `S = πr² = 3.14 × ${radius}² = 3.14 × ${radius * radius} = ${fmt(answer)}（平方厘米）。`
      });
    }
    if (mode === 4) {
      const diameter = ri(2, 10) * 2;
      const radius = diameter / 2;
      const answer = round(pi * radius * radius, 2);
      return numeric(topic, `一个圆的直径是 ${diameter} 分米，它的面积是多少平方分米？`, answer, {
        unit: "平方分米",
        instruction: "π 取 3.14",
        hint: "先求半径，再用 S = πr²。",
        explanation: `半径 = ${diameter} ÷ 2 = ${radius}（分米）。S = πr² = 3.14 × ${radius}² = ${fmt(answer)}（平方分米）。`
      });
    }
    const radius = ri(2, 8);
    const answer = round(2 * pi * radius, 2);
    return numeric(topic, `公园里有一个圆形花坛，半径是 ${radius} 米。绕花坛走一圈是多少米？`, answer, {
      unit: "米",
      instruction: "π 取 3.14",
      hint: "走一圈就是求圆的周长。",
      explanation: `走一圈的长度就是圆的周长：C = 2πr = 2 × 3.14 × ${radius} = ${fmt(answer)}（米）。`
    });
  }

  function genG6Mixed(topic) {
    const mode = ri(1, 6);
    if (mode === 1) {
      const denominator = pick([4, 5, 10]);
      const numerator = ri(1, denominator - 1);
      const multiplier = denominator * ri(2, 8);
      const decimalTenths = ri(15, 85);
      const decimal = decimalTenths / 10;
      const answer = (numerator / denominator) * multiplier + decimal;
      return numeric(topic, `计算：${numerator}/${denominator} × ${multiplier} + ${fixed(decimal, 1)} = ?`, answer, {
        hint: "先算乘法，再把结果和后面的小数相加。",
        explanation: `${numerator}/${denominator} × ${multiplier} = ${fmt((numerator / denominator) * multiplier)}；再加上 ${fixed(decimal, 1)}，结果是 ${fmt(answer)}。`
      });
    }
    if (mode === 2) {
      return fractionQuestion(topic, "(1/2 + 1/3) ÷ 5/6 = ?", 1, 1, {
        hint: "先算括号里的加法，再算除法。",
        explanation: `先算括号：1/2 + 1/3 = 3/6 + 2/6 = 5/6；再算除法：5/6 ÷ 5/6 = 1。`
      });
    }
    if (mode === 3) {
      const base = ri(4, 20) * 20;
      const percent = ri(2, 9) * 10;
      const add = ri(5, 40);
      const answer = (base * percent) / 100 + add;
      return numeric(topic, `计算：${percent}% × ${base} + ${add} = ?`, answer, {
        hint: "百分数可以化成小数再计算。",
        explanation: `${percent}% × ${base} = ${percent / 100} × ${base} = ${(base * percent) / 100}；再加上 ${add}，结果是 ${fmt(answer)}。`
      });
    }
    if (mode === 4) {
      const denominator = pick([8, 10, 12]);
      const first = ri(2, denominator - 2);
      const second = ri(1, denominator - first - 1);
      const numerator = denominator - first - second;
      const result = fractionString(numerator, denominator);
      return fractionQuestion(topic, `1 - ${first}/${denominator} - ${second}/${denominator} = ?`, numerator, denominator, {
        hint: `把 1 看成 ${denominator}/${denominator}，再连续减。`,
        explanation: `把 1 看成 ${denominator}/${denominator}：${denominator}/${denominator} - ${first}/${denominator} - ${second}/${denominator} = ${numerator}/${denominator}${result !== `${numerator}/${denominator}` ? `，约分后是 ${result}` : ""}。`
      });
    }
    if (mode === 5) {
      const denominator = pick([2, 4, 5, 10]);
      const numerator = ri(1, denominator - 1);
      const decimal = numerator / denominator;
      return numeric(topic, `计算：${fixed(decimal, 2)} + ${numerator}/${denominator} = ?`, decimal + numerator / denominator, {
        hint: "把分数化成小数，再相加。",
        explanation: `${numerator}/${denominator} = ${fmt(numerator / denominator)}，所以 ${fixed(decimal, 2)} + ${fmt(numerator / denominator)} = ${fmt(decimal + numerator / denominator)}。`
      });
    }
    const base = ri(5, 15) * 10;
    const percent = ri(1, 4) * 10;
    const answer = base * (1 - percent / 100);
    return numeric(topic, `计算：${base} × (1 - ${percent}%) = ?`, answer, {
      hint: "先算括号里的 1 - 百分数。",
      explanation: `1 - ${percent}% = ${fmt(1 - percent / 100)}；${base} × ${fmt(1 - percent / 100)} = ${fmt(answer)}。`
    });
  }

  function genG6Word(topic) {
    const mode = ri(1, 6);
    if (mode === 1) {
      const original = ri(8, 24) * 20;
      const discount = pick([75, 80, 85, 90]);
      const names = { 75: "七五折", 80: "八折", 85: "八五折", 90: "九折" };
      return numeric(topic, `一件羽绒服原价 ${original} 元，商场打${names[discount]}促销，现价是多少元？`, (original * discount) / 100, {
        unit: "元",
        hint: "打几折就是按原价的百分之几十出售。",
        explanation: `现价 = 原价 × 折扣 = ${original} × ${discount}% = ${fmt((original * discount) / 100)}（元）。`
      });
    }
    if (mode === 2) {
      const total = ri(4, 9) * 100;
      const percent = pick([30, 35, 40, 45]);
      const left = total * (1 - percent / 100);
      return numeric(topic, `修一条 ${total} 米长的路，第一天修了全长的 ${percent}%，还剩多少米没修？`, left, {
        unit: "米",
        hint: "先求还剩全长的百分之几。",
        explanation: `还剩下全长的 ${100 - percent}%：${total} × ${100 - percent}% = ${fmt(left)}（米）。`
      });
    }
    if (mode === 3) {
      const radius = ri(2, 8);
      if (coin(0.5)) {
        return numeric(topic, `一个圆形花坛的半径是 ${radius} 米，它的周长是多少米？`, round(2 * 3.14 * radius, 2), {
          unit: "米",
          instruction: "π 取 3.14",
          hint: "C = 2πr。",
          explanation: `C = 2πr = 2 × 3.14 × ${radius} = ${fmt(round(2 * 3.14 * radius, 2))}（米）。`
        });
      }
      return numeric(topic, `一个圆形花坛的半径是 ${radius} 米，它的面积是多少平方米？`, round(3.14 * radius * radius, 2), {
        unit: "平方米",
        instruction: "π 取 3.14",
        hint: "S = πr²。",
        explanation: `S = πr² = 3.14 × ${radius}² = ${fmt(round(3.14 * radius * radius, 2))}（平方米）。`
      });
    }
    if (mode === 4) {
      const hours = ri(3, 8);
      const speed = ri(60, 110);
      const distance = hours * speed;
      return numeric(topic, `甲、乙两地相距 ${distance} 千米，一辆汽车 ${hours} 小时行完全程，平均每小时行多少千米？`, speed, {
        unit: "千米",
        hint: "速度 = 路程 ÷ 时间。",
        explanation: `速度 = 路程 ÷ 时间 = ${distance} ÷ ${hours} = ${speed}（千米/时）。`
      });
    }
    if (mode === 5) {
      return numeric(topic, "一件商品先涨价 10%，再降价 10%，现价是原价的百分之几？", 99, {
        unit: "%",
        hint: "把原价看作 100 份，分别算涨价后和降价后的价格。",
        explanation: "假设原价是 100 元。涨价 10% 后是 110 元；再降价 10%，是在 110 元的基础上降 11 元，变成 99 元。99 ÷ 100 = 99%，所以现价是原价的 99%。"
      });
    }
    const original = ri(8, 20) * 20;
    const discount = pick([80, 75, 90]);
    const price = (original * discount) / 100;
    return numeric(topic, `一件商品打${discount === 80 ? "八" : discount === 75 ? "七五" : "九"}折后是 ${fmt(price)} 元，原价是多少元？`, original, {
      unit: "元",
      hint: "现价 = 原价 × 折扣，所以原价 = 现价 ÷ 折扣。",
      explanation: `设原价为 x 元：x × ${discount}% = ${fmt(price)}，x = ${fmt(price)} ÷ ${discount}% = ${original}（元）。`
    });
  }

  /* ---------------------------------- 题库注册 ---------------------------------- */

  const GENERATORS = {
    "g1-add10": genG1Add10,
    "g1-add20": genG1Add20,
    "g1-number": genG1Number,
    "g1-compare": genG1Compare,
    "g1-money": genG1Money,
    "g1-pattern": genG1Pattern,
    "g2-add100": genG2Add100,
    "g2-multiply": genG2Multiply,
    "g2-divide": genG2Divide,
    "g2-mixed": genG2Mixed,
    "g2-measure": genG2Measure,
    "g2-word": genG2Word,
    "g3-addsub": genG3AddSub,
    "g3-multiply": genG3Multiply,
    "g3-divide": genG3Divide,
    "g3-mixed": genG3Mixed,
    "g3-fraction": genG3Fraction,
    "g3-perimeter": genG3Perimeter,
    "g3-time": genG3Time,
    "g3-word": genG3Word,
    "g4-bignum": genG4BigNum,
    "g4-multiply": genG4Multiply,
    "g4-divide": genG4Divide,
    "g4-mixed": genG4Mixed,
    "g4-decimal": genG4Decimal,
    "g4-law": genG4Law,
    "g4-angle": genG4Angle,
    "g4-word": genG4Word,
    "g5-decimal": genG5Decimal,
    "g5-fraction": genG5Fraction,
    "g5-equation": genG5Equation,
    "g5-mixed": genG5Mixed,
    "g5-unit": genG5Unit,
    "g5-volume": genG5Volume,
    "g5-word": genG5Word,
    "g6-fraction": genG6Fraction,
    "g6-percent": genG6Percent,
    "g6-ratio": genG6Ratio,
    "g6-circle": genG6Circle,
    "g6-mixed": genG6Mixed,
    "g6-word": genG6Word
  };

  function generateOne(gradeId, topicId) {
    const grade = getGrade(gradeId);
    let topic = null;
    if (topicId && topicId !== "mixed") {
      topic = getTopic(topicId);
      if (!topic || topic.grade !== grade.id) {
        topic = null;
      }
    }
    if (!topic) {
      topic = pick(grade.topics);
    }
    const generator = GENERATORS[topic.id];
    if (!generator) {
      throw new Error(`缺少题目生成器：${topic.id}`);
    }
    return generator(topic);
  }

  function generateQuestion(gradeId, topicId) {
    if (topicId === undefined && typeof gradeId === "string" && getTopic(gradeId)) {
      topicId = gradeId;
      gradeId = getTopic(topicId).grade;
    }
    return generateOne(gradeId, topicId);
  }

  function generateSet(options = {}) {
    const gradeId = Number(options.grade) || 3;
    const grade = getGrade(gradeId);
    const topicId = options.topic || "mixed";
    const count = Math.max(1, Number(options.count) || 10);
    const avoid = new Set(options.avoid || []);
    const questions = [];
    const seen = new Set(avoid);
    let attempts = 0;
    const maxAttempts = count * 90;

    while (questions.length < count && attempts < maxAttempts) {
      attempts += 1;
      let question;
      try {
        question = generateOne(grade.id, topicId);
      } catch (error) {
        throw error;
      }
      if (!question || !question.prompt || question.answer === undefined) continue;
      if (seen.has(question.signature)) continue;
      seen.add(question.signature);
      questions.push(question);
    }

    // 极端情况下（题量特别大）允许补题，保证练习可以开始。
    while (questions.length < count) {
      questions.push(generateOne(grade.id, topicId));
    }
    return questions;
  }

  /* ---------------------------------- 答案判定 ---------------------------------- */

  const FULL_WIDTH_MAP = {
    "０": "0", "１": "1", "２": "2", "３": "3", "４": "4",
    "５": "5", "６": "6", "７": "7", "８": "8", "９": "9",
    "．": ".", "／": "/", "％": "%", "－": "-", "＋": "+",
    "＞": ">", "＜": "<", "＝": "=", "，": ","
  };

  function normalizeText(raw) {
    return String(raw == null ? "" : raw)
      .replace(/[０-９．／％－＋＞＜＝，]/g, (char) => FULL_WIDTH_MAP[char] || char)
      .replace(/[−–—]/g, "-")
      .replace(/。/g, ".")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseNumericLike(raw) {
    let text = normalizeText(raw)
      .replace(/^[xX]\s*[=＝]\s*/, "")
      .replace(/,/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[°度]$/g, "")
      .replace(/[%％]$/g, "")
      .replace(/(平方厘米|平方分米|平方米|立方厘米|立方分米|立方米|千米|公里|公顷|千克|分钟|小时|厘米|毫米|分米|毫升|吨|克|升|米|天|年|月|日|时|人|本|支|块|张|盒|棵|岁|次|页|个|元|角|分)$/g, "")
      .trim();

    const mixed = text.match(/^(-?\d+)\s+(?:又\s*)?(\d+)\s*\/\s*(\d+)$/) ||
      text.match(/^(-?\d+)又(\d+)\/(\d+)$/);
    if (mixed && Number(mixed[3]) !== 0) {
      const whole = Number(mixed[1]);
      const sign = whole < 0 ? -1 : 1;
      return whole + sign * (Number(mixed[2]) / Number(mixed[3]));
    }

    text = text.replace(/\s+/g, "");
    if (/^-?\d+(\.\d+)?$/.test(text)) {
      return Number(text);
    }
    const fraction = text.match(/^(-?\d+)\/(\d+)$/);
    if (fraction && Number(fraction[2]) !== 0) {
      return Number(fraction[1]) / Number(fraction[2]);
    }
    return null;
  }

  function checkAnswer(question, rawAnswer) {
    if (!question) return false;
    const normalized = normalizeText(rawAnswer);
    if (!normalized) return false;

    if (question.kind === "choice" || question.inputMode === "choice") {
      const input = normalized
        .replace(/大于/g, ">")
        .replace(/等于/g, "=")
        .replace(/小于/g, "<")
        .replace(/\s+/g, "");
      return input === String(question.answer).trim();
    }

    const input = normalized
      .replace(/^[xX]\s*[=＝]\s*/, "")
      .replace(/[，,]/g, "");
    const compact = input.replace(/\s+/g, "");

    if (question.accept && Array.isArray(question.accept)) {
      const accepted = question.accept.some((item) => {
        const candidate = normalizeText(item);
        return candidate === input || candidate.replace(/\s+/g, "") === compact;
      });
      if (accepted) return true;
    }

    const target = parseNumericLike(question.answer);
    const value = parseNumericLike(input);
    if (question.answerType !== "text" && target !== null && value !== null) {
      return Math.abs(target - value) < 1e-6;
    }

    if (question.answerType === "text" || /[a-zA-Z\u4e00-\u9fa5]/.test(compact)) {
      return compact === String(question.answer).replace(/\s+/g, "");
    }

    return compact === String(question.answer).replace(/\s+/g, "");
  }

  function answerText(question) {
    if (!question) return "";
    return `${question.answer}${question.unit || ""}`;
  }

  function describeTopic(topicId) {
    const topic = getTopic(topicId);
    if (!topic) return "";
    return `${getGrade(topic.grade).name} · ${topic.name}`;
  }

  const api = {
    GRADES,
    TOPICS,
    getGrade,
    getTopic,
    generateQuestion,
    generateSet,
    checkAnswer,
    normalizeText,
    parseNumericLike,
    answerText,
    describeTopic,
    utils: { ri, pick, coin, shuffle, gcd, lcm, fmt, round, fractionString }
  };

  global.MathPlanetQuestions = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);