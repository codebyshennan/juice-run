const orig = global.fetch;
global.fetch = async (url, ...rest) => {
  if (String(url).startsWith("https://img.vietqr.io/image/")) {
    const params = new URL(url).searchParams;
    if (!params.get("amount") || !params.get("addInfo")?.startsWith("JR"))
      throw Error("invalid QR");
    return new Response(
      '<svg xmlns="http://www.w3.org/2000/svg" width="540" height="640"><rect width="540" height="640" fill="white"/></svg>',
      { headers: { "Content-Type": "image/svg+xml" } },
    );
  }
  if (!String(url).includes("bot-api.zaloplatforms.com"))
    return orig(url, ...rest);
  if (String(url).endsWith("/botQAONLY/sendMessage")) {
    const b = JSON.parse(rest[0].body);
    if (
      !b.chat_id.startsWith("fixture") ||
      !b.text ||
      /JR[A-F0-9]{20}/.test(b.text)
    )
      throw Error("invalid reply");
    console.log("Test reply", b.text.split("\n")[1]);
    return Response.json({ ok: true, result: { message_id: "test-reply" } });
  }
  const b = rest[0].body,
    chat = b.get("chat_id");
  const sig = Buffer.from(await b.get("photo").arrayBuffer())
    .subarray(0, 8)
    .toString("hex");
  if (
    !String(url).endsWith("/botQAONLY/sendPhoto") ||
    !chat.startsWith("fixture") ||
    !b.get("caption").includes("#") ||
    sig !== "89504e470d0a1a0a"
  )
    throw Error("invalid test payload");
  return Response.json(
    chat === "fixtureReject"
      ? { ok: false, error_code: 422 }
      : { ok: true, result: { message_id: "qa" } },
  );
};
