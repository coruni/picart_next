import fs from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";
import os from "node:os";

const CDP_PORT = 9371;
const BASE = "http://localhost:3457";
const DEV = "verify-dev-1796893372";

// 1. 直接调用新接口，确认上游数据
const loginRes = await fetch("https://testend.cerylab.com/api/v1/user/login", {
  method: "POST",
  headers: { "Content-Type": "application/json", "Device-Id": DEV },
  body: JSON.stringify({ account: "maplene", password: "Sakura010422" }),
});
const loginJson = await loginRes.json();
const login = loginJson?.data;
if (!login?.token) {
  console.log("LOGIN FAIL", JSON.stringify(loginJson).slice(0, 300));
  process.exit(1);
}
console.log("[API] login ok");

const apiRes = await fetch(
  "https://testend.cerylab.com/api/v1/user/recommend/random?limit=3",
  { headers: { Authorization: "Bearer " + login.token, "Device-Id": DEV } },
);
const apiJson = await apiRes.json();
const apiList = apiJson?.data?.list || [];
console.log(
  "[API] recommend/random limit=3 ->",
  JSON.stringify({
    code: apiJson.status_code,
    count: apiList.length,
    total: apiJson?.data?.total,
    limitField: apiJson?.data?.limit,
    users: apiList.map((u) => ({ id: u.id.slice(0, 8), name: u.nickname || u.username })),
  }),
);

// 2. 浏览器验证 sidebar 渲染 + 网络请求
const profileDir = path.join(os.tmpdir(), "wb-cdp-side");
fs.rmSync(profileDir, { recursive: true, force: true });
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const p = spawn(
  chrome,
  [
    "--headless=new", "--disable-gpu", "--hide-scrollbars",
    "--remote-debugging-port=" + CDP_PORT,
    "--user-data-dir=" + profileDir,
    "--window-size=1440,1100", "about:blank",
  ],
  { stdio: "ignore" },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
await sleep(2500);

const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
let id = 0;
const pend = new Map();
const reqs = [];
const errors = [];
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.method === "Network.requestWillBeSent") {
    const u = m.params?.request?.url || "";
    if (u.includes("recommend") || u.includes("/api/v1/user")) reqs.push(u);
  }
  if (m.method === "Runtime.exceptionThrown") {
    errors.push(m.params?.exceptionDetails?.exception?.description || m.params?.exceptionDetails?.text);
  }
  if (pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
};
await new Promise((r) => (ws.onopen = r));
const send = (m, params = {}) =>
  new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method: m, params })); });

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Page.navigate", { url: BASE + "/en" });
await sleep(9000);

const store = {
  state: { user: login.user, token: login.token, refreshToken: login.refreshToken, isAuthenticated: true },
  version: 0,
};
await send("Runtime.evaluate", {
  expression: `(()=>{
    localStorage.setItem("user-storage", ${JSON.stringify(JSON.stringify(store))});
    document.cookie="auth-token=${login.token}; path=/";
    document.cookie="auth-refresh-token=${login.refreshToken}; path=/";
    document.cookie="device_fingerprint=${DEV}; path=/";
    return 1;})()`,
});

reqs.length = 0;
await send("Page.navigate", { url: BASE + "/en" });
await sleep(11000);

const info = await send("Runtime.evaluate", {
  expression: `(()=>{
    // 找到"推荐用户"区块
    const sections=[...document.querySelectorAll("section")];
    const sec=sections.find(s=>/推荐用户|Recommend/i.test(s.textContent||"") && s.querySelectorAll("a[href*='account/']").length>0);
    if(!sec) return JSON.stringify({found:false, secCount:sections.length});
    const links=[...sec.querySelectorAll("a[href*='account/']")];
    const items=links.map(a=>{
      const name=a.querySelector("span.font-bold")?.textContent?.trim();
      const href=a.getAttribute("href");
      const hasAvatar=!!a.querySelector("img");
      const hasFollowBtn=!!a.querySelector("button");
      return {name, href, hasAvatar, hasFollowBtn};
    }).filter(x=>x.name);
    return JSON.stringify({found:true, count:items.length, items, secH:Math.round(sec.getBoundingClientRect().height)},null,0);
  })()`,
  returnByValue: true,
});
console.log("[SIDEBAR]", info.result?.result?.value);
console.log("[NETWORK] user-related requests:", JSON.stringify([...new Set(reqs)], null, 0));
console.log("[ERRORS]", errors.length ? errors.slice(0, 2) : "none");

const shot = await send("Page.captureScreenshot", { format: "png" });
const outDir = path.join(os.tmpdir(), "wb-side-shots");
fs.mkdirSync(outDir, { recursive: true });
if (shot.result?.data) {
  fs.writeFileSync(path.join(outDir, "sidebar.png"), Buffer.from(shot.result.data, "base64"));
  console.log("[SHOT]", path.join(outDir, "sidebar.png"));
}

ws.close();
p.kill();
