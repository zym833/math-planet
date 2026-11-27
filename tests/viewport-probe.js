const PORT = 9223;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const list = await fetch(`http://127.0.0.1:${PORT}/json/list`).then((response) => response.json());
  const page = list.find((item) => item.type === "page" && !item.url.startsWith("about:"));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => { ws.onopen = resolve; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message.result);
      pending.delete(message.id);
    }
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const callId = ++id;
    pending.set(callId, resolve);
    ws.send(JSON.stringify({ id: callId, method, params }));
  });
  await send("Runtime.enable");
  const result = await send("Runtime.evaluate", {
    expression: "JSON.stringify({innerWidth,innerHeight,outerWidth,outerHeight,dpr:devicePixelRatio,screenW:screen.width,screenH:screen.height,hash:location.hash,ua:navigator.userAgent,contentW:document.documentElement.clientWidth,contentH:document.documentElement.scrollHeight})",
    returnByValue: true
  });
  console.log(result.result.value);
  await sleep(100);
  ws.close();
}
main();