import { chromium } from "@playwright/test";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome" });
const base = "http://localhost:3300";
async function player(nick, vp) {
  const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 }); const p = await ctx.newPage();
  await p.goto(base + "/signin"); await p.getByLabel("Nickname").fill(nick);
  await p.getByRole("button", { name: "Start playing" }).click(); await p.waitForURL(/dashboard/); return p;
}
const a = await player("Mugdha", { width: 390, height: 844 }); const c = await player("Priya", { width: 1280, height: 800 });
await a.screenshot({ path: "/tmp/m-dash.png", fullPage: true });
for (const [game, settings, file] of [["quiz", { questions: 3 }, "m-quiz"], ["rps", {}, "m-rps"]]) {
  const { code } = await (await a.request.post(base + "/api/rooms", { data: { gameType: game, bestOf: 1, settings } })).json();
  await c.request.post(base + "/api/rooms/join", { data: { code } });
  for (const p of [a, c]) await p.request.post(`${base}/api/rooms/${code}/ready`, { data: { ready: true } });
  await a.request.post(`${base}/api/rooms/${code}/start`);
  const st = await (await c.request.get(`${base}/api/rooms/${code}/state`)).json();
  await c.request.post(`${base}/api/rounds/${st.session.rounds[0].id}/answer`, { data: { answer: game === "rps" ? "rock" : "1" } });
  await a.goto(`${base}/room/${code}`); await a.waitForTimeout(1200);
  await a.screenshot({ path: `/tmp/${file}.png`, fullPage: true });
}
await b.close();
