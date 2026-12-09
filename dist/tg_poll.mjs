import https from "node:https";

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
let telegramOffset = 0;

function tgReq(urlStr, method = "GET", body = null, timeoutMs = 35000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const data = body ? JSON.stringify(body) : null;
    const req = https.request({
      hostname: u.hostname,
      port: u.port || 443,
      path: u.pathname + u.search,
      method,
      family: 4,
      timeout: timeoutMs,
      headers: data ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) } : {},
    }, (res) => {
      let out = "";
      res.on("data", (c) => (out += c));
      res.on("end", () => {
        try { resolve(JSON.parse(out)); } catch { resolve({ ok: false, out }); }
      });
    });
    req.on("timeout", () => req.destroy(new Error(`Timeout after ${timeoutMs}ms`)));
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

const tgCall = (method, payload) =>
  tgReq(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`, "POST", payload, 20000);

async function askGemini(ai, promptText) {
  const res = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: `You are StudyBuddy, a helpful AI study assistant for BS IT students. Keep answers clear, structured, and concise for Telegram.\n\n${promptText}`,
  });
  return (res.text || "Sorry, I couldn't generate a response right now.").slice(0, 4000);
}

async function handleMsg(ai, msg) {
  const chatId = msg.chat?.id;
  const text = msg.text?.trim();
  if (!chatId || !text) return;

  if (text === "/start") {
    await tgCall("sendMessage", { chat_id: chatId, text: "Assalam-o-Alaikum! Welcome to StudyBuddy AI. Use /explain <topic>, /plan <subject> <days> <hours>, or send any question." });
    return;
  }
  if (text.startsWith("/explain")) {
    const topic = text.replace(/^\/explain\s*/i, "").trim();
    if (!topic) return tgCall("sendMessage", { chat_id: chatId, text: "Example: /explain Binary Search Tree" });
    await tgCall("sendChatAction", { chat_id: chatId, action: "typing" });
    return tgCall("sendMessage", { chat_id: chatId, text: await askGemini(ai, `Explain clearly with examples and summary: ${topic}`) });
  }
  if (text.startsWith("/plan")) {
    const parts = text.replace(/^\/plan\s*/i, "").trim().split(/\s+/);
    const hours = Number(parts.at(-1)), days = Number(parts.at(-2)), subject = parts.slice(0, -2).join(" ").trim();
    if (!subject || !Number.isInteger(days) || days < 1 || days > 30 || !(hours > 0)) {
      return tgCall("sendMessage", { chat_id: chatId, text: "Usage: /plan <subject> <days> <hours> (e.g., /plan DBMS 5 2)" });
    }
    await tgCall("sendChatAction", { chat_id: chatId, action: "typing" });
    return tgCall("sendMessage", { chat_id: chatId, text: await askGemini(ai, `Create a ${days}-day study plan (${hours}h/day) for BS IT on "${subject}".`) });
  }
  await tgCall("sendChatAction", { chat_id: chatId, action: "typing" });
  return tgCall("sendMessage", { chat_id: chatId, text: await askGemini(ai, text) });
}

export async function startTelegramPolling(ai) {
  if (!TELEGRAM_BOT_TOKEN) return console.log("TELEGRAM_BOT_TOKEN not set; polling disabled.");
  console.log("Telegram bot polling started...");
  while (true) {
    try {
      const data = await tgReq(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getUpdates?timeout=25&offset=${telegramOffset}`);
      if (data?.ok && Array.isArray(data.result)) {
        for (const u of data.result) {
          telegramOffset = u.update_id + 1;
          if (u.message) await handleMsg(ai, u.message);
        }
      }
    } catch (err) {
      console.error("Telegram polling error:", err.message || err);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}
