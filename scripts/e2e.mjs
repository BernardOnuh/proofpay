// End-to-end check of ProofPay in real (headless) Chrome: a merchant browser and a customer browser.
// Needs Google Chrome, the local chain (contracts: npx hardhat node + dev-local.ts) and the web app running.
// node scripts/e2e.mjs [http://127.0.0.1:3000] [./e2e-shots]
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";

const [base = "http://127.0.0.1:3000", shots = "./shots"] = process.argv.slice(2);
// E2E_WIDTH=390 runs the whole flow at phone size.
const WIDTH = Number(process.env.E2E_WIDTH) || 1280;
const MOBILE = WIDTH < 600;
mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function browser(name) {
  const port = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(tmpdir() + "/pp-")}`, "--window-size=1280,900", "about:blank"], { stdio: "ignore" });
  let target;
  for (let i = 0; i < 60 && !target; i++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page"); } catch {} }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(r => (ws.onopen = r));
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result ?? m); pending.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description?.split("\n")[0]);
  };
  const send = (method, params = {}) => new Promise(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: MOBILE ? 844 : 900, deviceScaleFactor: MOBILE ? 2 : 1, mobile: MOBILE });
  const evalJs = async expr => (await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.value;
  const b = {
    name, errors,
    async go(path) { await send("Page.navigate", { url: base + path }); await sleep(2500); },
    text: () => evalJs("document.body.innerText"),
    async waitFor(re, ms = 30000) {
      const t0 = Date.now();
      while (Date.now() - t0 < ms) { const t = await b.text(); if (new RegExp(re, "i").test(t)) return t; await sleep(500); } // case-insensitive: some headings are styled in capitals
      throw new Error(`[${name}] timed out waiting for /${re}/. Page says:\n${(await b.text()).slice(0, 800)}`);
    },
    async click(label) {
      // Retry while the page hydrates: a button only works once React is running.
      for (let i = 0; i < 20; i++) {
        const found = await evalJs(`[...document.querySelectorAll("button, a")].some(e => e.innerText.trim().startsWith(${JSON.stringify(label)}))`);
        if (found) break;
        await sleep(500);
      }
      const ok = await evalJs(`(() => { const el = [...document.querySelectorAll("button, a")].find(e => e.innerText.trim() === ${JSON.stringify(label)} || e.innerText.trim().startsWith(${JSON.stringify(label)})); if (!el) return false; el.click(); return true; })()`);
      if (!ok) throw new Error(`[${name}] no button "${label}". Page says:\n${(await b.text()).slice(0, 600)}`);
      await sleep(700);
    },
    async fill(placeholder, value) {
      const ok = await evalJs(`(() => { const el = [...document.querySelectorAll("input, textarea")].find(e => e.placeholder === ${JSON.stringify(placeholder)}); if (!el) return false;
        const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(value)}); el.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
      if (!ok) throw new Error(`[${name}] no field "${placeholder}"`);
    },
    async shot(file) {
      const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      writeFileSync(`${shots}/${file}.png`, Buffer.from(r.data, "base64"));
    },
    close() { ws.close(); proc.kill(); },
  };
  return b;
}

async function connect(b, wallet) {
  await sleep(1500); // let the page hydrate before opening the wallet menu
  await b.click("Connect wallet");
  await b.click(wallet);
  await sleep(1500);
}

const merchant = await browser("merchant");
const customer = await browser("customer");
let viewer = null;
const log = s => console.log("✓ " + s);
try {
  // 1. Merchant creates an invoice priced in (test) QUSDC.
  await merchant.go("/merchant");
  await connect(merchant, "Dev merchant");
  await merchant.waitFor("New invoice");
  if (MOBILE) await merchant.click("New invoice"); // the form starts folded on phones
  await merchant.fill("Demo Electronics", "Demo Electronics");
  await merchant.fill("Laptop, 14-inch, 16 GB RAM", "Laptop, 14-inch, 16 GB RAM");
  await merchant.fill("100", "100");
  await merchant.fill("Ships within 2 days by courier", "Ships within 2 days by courier");
  await merchant.click("Create invoice for");
  const live = await merchant.waitFor("is live");
  const ref = live.match(/Invoice (PP-\d+) is live/)[1];
  await merchant.shot("1-merchant-created");
  log(`merchant created ${ref} on-chain`);

  // 2. Customer pays from the link (approve + pay).
  await customer.go(`/pay/${ref}`);
  await customer.waitFor("Awaiting payment");
  await customer.shot("2-checkout");
  await connect(customer, "Dev customer");
  await customer.click("Pay 100 QUSDC");
  await customer.waitFor("Paid · awaiting fulfillment", 45000);
  await customer.shot("3-paid");
  log("customer paid 100 QUSDC");

  // 3. Merchant records fulfillment.
  await merchant.go(`/merchant/${ref}`);
  await merchant.waitFor("Record fulfillment");
  await merchant.fill("Shipped via GIG Logistics, waybill GIG-55821, 22 Nov", "Shipped via GIG Logistics, waybill GIG-55821");
  await merchant.click("Submit fulfillment claim");
  await merchant.waitFor("Fulfilled · awaiting customer", 45000);
  log("merchant submitted fulfillment");

  // 4. Customer confirms delivery.
  await customer.go(`/pay/${ref}`);
  await customer.waitFor("Did you receive it");
  await customer.click("Yes, I received it");
  await customer.waitFor("Completed", 45000);
  log("customer confirmed delivery");

  // 5. Anyone verifies the receipt.
  viewer = await browser("viewer");
  await viewer.go(`/r/${ref}`);
  const receipt = await viewer.waitFor("checks passed");
  await viewer.shot("4-receipt");
  const steps = ["Invoice registered", "Payment made", "delivery claim", "confirmed delivery"].filter(s => receipt.toLowerCase().includes(s.toLowerCase()));
  log(`receipt verified with no wallet: ${steps.length}/4 steps in on-chain history`);

  // 6. A second order that ends in a dispute.
  await merchant.go("/merchant");
  await merchant.waitFor("New invoice");
  if (MOBILE) await merchant.click("New invoice");
  await merchant.fill("Laptop, 14-inch, 16 GB RAM", "Phone case, black");
  await merchant.fill("100", "5");
  await merchant.click("Create invoice for");
  const live2 = await merchant.waitFor("is live");
  const ref2 = live2.match(/Invoice (PP-\d+) is live/)[1];
  await customer.go(`/pay/${ref2}`);
  await customer.waitFor("Pay 5 QUSDC");
  await customer.click("Pay 5 QUSDC");
  await customer.waitFor("Paid · awaiting fulfillment", 45000);
  await merchant.go(`/merchant/${ref2}`);
  await merchant.waitFor("Record fulfillment");
  await merchant.fill("Shipped via GIG Logistics, waybill GIG-55821, 22 Nov", "Dispatched by bike courier");
  await merchant.click("Submit fulfillment claim");
  await merchant.waitFor("Fulfilled · awaiting customer", 45000);
  await customer.go(`/pay/${ref2}`);
  await customer.click("No, dispute");
  await customer.fill("What went wrong? e.g. The box arrived empty", "Wrong colour delivered, case was red");
  await customer.click("Submit dispute");
  await customer.waitFor("Disputed", 45000);
  await viewer.go(`/r/${ref2}`);
  await viewer.waitFor("Customer's dispute");
  const r2 = await viewer.text();
  await viewer.shot("5-disputed-receipt");
  log(`disputed order ${ref2}: receipt shows both sides (${r2.includes("checks passed") ? "all checks pass" : "CHECKS FAILED"})`);

  await merchant.go("/merchant");
  await merchant.waitFor(ref2);
  await merchant.shot("6-dashboard");
  await viewer.go("/stats");
  await viewer.waitFor("Live activity");
  await viewer.shot("7-stats");
  const stats = await viewer.text();
  log("stats: " + stats.match(/\d+\s+Invoices/)?.[0].replace(/\s+/, " ") + ", " + stats.match(/\d+\s+Confirmed deliveries/)?.[0].replace(/\s+/, " ") + ", " + stats.match(/\d+\s+Disputes/)?.[0].replace(/\s+/, " "));
  for (const b of [merchant, customer]) if (b.errors.length) console.log(`${b.name} page errors:`, b.errors);
  console.log(`\nREFS ${ref} ${ref2}`);
} catch (e) {
  console.error("✗ " + e.message);
  await merchant.shot("fail-merchant").catch(() => {});
  await customer.shot("fail-customer").catch(() => {});
  process.exitCode = 1;
} finally {
  merchant.close(); customer.close(); viewer?.close();
}
