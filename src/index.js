import "dotenv/config";
import { chromium } from "playwright";

function getEnv(name, fallback = "") {
  return process.env[name] ? String(process.env[name]).trim() : fallback;
}

function parseBoolean(value) {
  return ["1", "true", "yes", "y", "on"].includes(String(value).toLowerCase());
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function msUntil(targetTime) {
  const now = Date.now();
  const target = targetTime.getTime();
  return target - now;
}

async function waitUntil(openTime) {
  let remaining = msUntil(openTime);
  while (remaining > 0) {
    const waitChunk = Math.min(remaining, 1000);
    if (remaining <= 10000) {
      process.stdout.write(`\r開賣倒數: ${(remaining / 1000).toFixed(1)} 秒 `);
    }
    await sleep(waitChunk);
    remaining = msUntil(openTime);
  }
  process.stdout.write("\n");
}

async function clickFirstVisible(page, selectors) {
  for (const raw of selectors) {
    const selector = raw.trim();
    if (!selector) continue;
    const loc = page.locator(selector).first();
    if (await loc.isVisible().catch(() => false)) {
      await loc.click({ timeout: 3000 });
      return selector;
    }
  }
  return null;
}

async function selectFirstAvailable(page, selectors, value) {
  for (const raw of selectors) {
    const selector = raw.trim();
    if (!selector) continue;
    const loc = page.locator(selector).first();
    if (!(await loc.isVisible().catch(() => false))) continue;
    const options = await loc.locator("option").allTextContents().catch(() => []);
    if (!options.length) continue;
    await loc.selectOption(String(value)).catch(async () => {
      await loc.selectOption({ index: Number(value) }).catch(() => null);
    });
    return selector;
  }
  return null;
}

async function checkFirstVisible(page, selectors) {
  for (const raw of selectors) {
    const selector = raw.trim();
    if (!selector) continue;
    const loc = page.locator(selector).first();
    if (!(await loc.isVisible().catch(() => false))) continue;
    if (!(await loc.isChecked().catch(() => false))) {
      await loc.check().catch(() => null);
    }
    return selector;
  }
  return null;
}

async function run() {
  const ticketUrl = getEnv("TICKET_URL");
  const eventName = getEnv("EVENT_NAME", "Concert");
  const openTimeRaw = getEnv("OPEN_TIME");
  const quantity = Number(getEnv("TICKET_QUANTITY", "1"));
  const dryRunArg = process.argv.includes("--dry-run");
  const dryRunEnv = parseBoolean(getEnv("DRY_RUN", "false"));
  const dryRun = dryRunArg || dryRunEnv;
  const isKktix = /kktix\.cc/.test(ticketUrl);

  if (!ticketUrl || !openTimeRaw) {
    throw new Error("請設定 TICKET_URL 與 OPEN_TIME（參考 .env.example）");
  }

  const openTime = new Date(openTimeRaw);
  if (Number.isNaN(openTime.getTime())) {
    throw new Error("OPEN_TIME 格式錯誤，請使用 ISO 時間格式（含時區）。");
  }

  const buySelectors = getEnv("BUY_BUTTON_SELECTORS").split(",").filter(Boolean);
  const selectors = buySelectors.length
    ? buySelectors
    : ['button:has-text("立即購票")', 'button:has-text("購票")', 'a:has-text("立即購票")'];

  console.log(`目標活動: ${eventName}`);
  console.log(`購票頁: ${ticketUrl}`);
  console.log(`開賣時間: ${openTime.toISOString()}`);
  console.log(`張數(目標): ${quantity}`);
  console.log(`模式: ${dryRun ? "Dry Run (不送出)" : "Assist (人工確認送出)"}`);

  const browser = await chromium.launch({
    headless: false,
    slowMo: 20
  });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    await page.goto(ticketUrl, { waitUntil: "domcontentloaded" });
    console.log("已開啟購票頁，請先完成登入/驗證（如有）。");
    await sleep(2000);

    await waitUntil(openTime);
    console.log("時間到，開始嘗試點擊購票按鈕...");

    const clicked = await clickFirstVisible(page, selectors);
    if (!clicked) {
      console.log("找不到可點擊購票按鈕，請手動操作後再重跑並調整 BUY_BUTTON_SELECTORS。");
      return;
    }
    console.log(`已點擊: ${clicked}`);

    if (isKktix) {
      console.log("偵測到 KKTIX，嘗試自動勾選條款與選擇張數...");
      await page.waitForTimeout(800);

      const agreed = await checkFirstVisible(page, [
        'input[type="checkbox"][name*="agree"]',
        'input[type="checkbox"]'
      ]);
      if (agreed) {
        console.log(`已勾選條款: ${agreed}`);
      } else {
        console.log("未找到條款 checkbox，可能需要手動勾選。");
      }

      const selected = await selectFirstAvailable(
        page,
        [
          'select[name*="ticket"]',
          'select[name*="quantity"]',
          'select'
        ],
        quantity
      );
      if (selected) {
        console.log(`已嘗試選擇張數於: ${selected} -> ${quantity}`);
      } else {
        console.log("未找到可用張數下拉選單，請手動選擇票種與張數。");
      }

      const nextClicked = await clickFirstVisible(page, [
        'button:has-text("下一步")',
        'button:has-text("立即結帳")',
        'button:has-text("確認")'
      ]);
      if (nextClicked) {
        console.log(`已點擊下一步: ${nextClicked}`);
      } else {
        console.log("未找到下一步按鈕，請手動繼續。");
      }
    } else {
      console.log("請檢查票種/張數。你可提供站點資訊來客製自動填寫。");
    }

    if (dryRun) {
      console.log("Dry Run 完成，不會進行送出。");
      return;
    }

    console.log("進入人工確認階段：請手動確認資訊後按下最終送出。");
    console.log("（不自動繞過驗證碼、排隊機制、或最終付款確認）");

    await page.waitForTimeout(180000);
  } finally {
    await context.close();
    await browser.close();
  }
}

run().catch((error) => {
  console.error("執行失敗:", error.message);
  process.exitCode = 1;
});
