const token = process.env.ZALO_BOT_TOKEN,
  secret_token = process.env.ZALO_WEBHOOK_SECRET;
const origin = new URL(process.env.APP_ORIGIN);
if (origin.protocol !== "https:" || origin.origin !== process.env.APP_ORIGIN)
  throw Error("Use a bare HTTPS origin");
const url = origin.origin + "/api/zalo";
async function call(method, body = {}) {
  const response = await fetch(
    "https://bot-api.zaloplatforms.com/bot" + token + "/" + method,
    {
      method: "POST",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12000),
    },
  );
  const data = await response.json();
  if (
    method === "getWebhookInfo" &&
    response.ok &&
    data.ok === false &&
    data.error_code === 404 &&
    data.description === "Not Found"
  )
    return null;
  if (!response.ok || !data.ok) throw Error("Rejected " + method);
  return data.result;
}
if (!token || !secret_token || secret_token.length < 32)
  throw Error("Configure ZALO_BOT_TOKEN and ZALO_WEBHOOK_SECRET first");
try {
  const bot = await call("getMe");
  if (!bot.id) throw Error();
  console.log("Authenticated bot", bot.account_name, bot.id);
  const current = await call("getWebhookInfo");
  if (current?.url && current.url !== url) {
    console.error("Bot already has a different webhook. Left unchanged.");
    process.exit(1);
  }
  if (process.argv.includes("--register")) {
    const probe = await fetch(url, {
      method: "POST",
      redirect: "error",
      headers: {
        "X-Bot-Api-Secret-Token": secret_token,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
    if (!probe.ok) {
      console.error("Production webhook is not ready for this secret.");
      process.exit(1);
    }
    await call("setWebhook", { url, secret_token });
    if ((await call("getWebhookInfo")).url !== url) throw Error();
    console.log("Webhook registered and verified");
  } else
    console.log(
      current?.url === url
        ? "Already registered"
        : "Run with --register after deploying secrets",
    );
} catch {
  console.error(
    "Bot validation failed. Check credentials, network and webhook settings.",
  );
  process.exitCode = 1;
}
