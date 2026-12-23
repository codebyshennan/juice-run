// Network-only navigation keeps balances and payment links out of offline storage.
self.addEventListener("fetch", (event) => {
  const r = event.request;
  if (
    r.method !== "GET" ||
    r.mode !== "navigate" ||
    new URL(r.url).origin !== self.location.origin
  )
    return;
  event.respondWith(
    fetch(r).catch(
      () =>
        new Response(
          `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Juice Run</title><body style="background:#143f34;color:ivory;font:18px system-ui;padding:8vw"><h1>Juice Run</h1><p>Kiểm tra kết nối mạng rồi thử lại.</p><p lang="en">You’re offline. Reconnect to see the latest orders.</p><button onclick="location.reload()">Thử lại / Retry</button></body></html>`,
          {
            status: 503,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});
