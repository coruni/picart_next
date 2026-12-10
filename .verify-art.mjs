import fs from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import os from "node:os";

const CDP = 9381;
const BASE = "http://localhost:3461";
const DEV = "verify-dev-1796893372";
const API = "https://testend.cerylab.com/api/v1";

const lr = await fetch(API + "/user/login", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Device-Id": DEV },
  body: JSON.stringify({ account: "maplene", password: "Sakura010422" }),
});
const lj = await lr.json();
const login = lj?.data;
if (!login?.token) { console.log("LOGIN FAIL"); process.exit(1); }
console.log("[API] login ok");

// 取一篇文章 id
const ar = await fetch(API + "/article?page=1&limit=1", {
  headers: { Authorization: "Bearer " + login.token, "Device-Id": DEV },
});
const aj = await ar.json();
const articleId = (aj?.data?.list || [])[0]?.id;
console.log("[API] article id:", articleId);

const profileDir = path.join(os.tmpdir(), "wb-cdp-art");
fs.rmSync(profileDir, { recursive: true, force: true });
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const p = spawn(chrome, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars",
  "--remote-debugging-port=" + CDP,
  "--user-data-dir=" + profileDir,
  "--window-size=1440,1200", "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);
const targets = await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
const consoleMsgs = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Runtime.consoleAPICalled") {
    const txt = (m.params?.args || []).map((a) => a.value || a.description || "").join(" ");
    if (/empty string|src attribute|Warning/i.test(txt)) consoleMsgs.push(txt.slice(0, 200));
  }
  if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
};
await new Promise((r) => (ws.onopen = r));
const send = (m, params = {}) =>
  new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params })); });

await send("Page.enable");
await send("Runtime.enable");
await send("Page.navigate", { url: BASE + "/en" });
await sleep(8000);

const store = { state: { user: login.user, token: login.token, refreshToken: login.refreshToken, isAuthenticated: true }, version: 0 };
await send("Runtime.evaluate", {
  expression: `(()=>{
    localStorage.setItem("user-storage", ${JSON.stringify(JSON.stringify(store))});
    document.cookie="auth-token=${login.token}; path=/";
    document.cookie="auth-refresh-token=${login.refreshToken}; path=/";
    document.cookie="device_fingerprint=${DEV}; path=/";
    return 1;})()`,
});

consoleMsgs.length = 0;
await send("Page.navigate", { url: `${BASE}/en/article/${articleId}` });
await sleep(14000);

const info = await send("Runtime.evaluate", {
  expression: `(()=>{
    const h1=document.querySelector("h1");
    const imgs=[...document.querySelectorAll("img")].filter(i=>!i.src.endsWith(".webp")||i.closest("article"));
    const emptySrc=[...document.querySelectorAll("img")].filter(i=>i.getAttribute("src")==="").length;
    return JSON.stringify({
      title: h1?h1.textContent.trim().slice(0,40):null,
      is404: /404|does not exist/i.test(document.body.innerText),
      imgTotal: document.querySelectorAll("img").length,
      emptySrcCount: emptySrc,
      bodyLen: document.body.innerText.length
    });})()`,
  returnByValue: true,
});
console.log("[ARTICLE PAGE]", info.result?.result?.value);
console.log("[CONSOLE WARNINGS]", consoleMsgs.length ? consoleMsgs.slice(0, 3) : "none");

const shot = await send("Page.captureScreenshot", { format: "png" });
const outDir = path.join(os.tmpdir(), "wb-art-shots");
fs.mkdirSync(outDir, { recursive: true });
if (shot.result?.data) {
  const f = path.join(outDir, "article.png");
  fs.writeFileSync(f, Buffer.from(shot.result.data, "base64"));
  console.log("[SHOT]", f);
}
ws.close();
p.kill();
