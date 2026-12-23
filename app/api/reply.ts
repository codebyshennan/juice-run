import { after } from "next/server";

export const replies = {
  received:
    "✅ Đã nhận mã. Người tạo mã cần quay lại Juice Run và xác nhận tài khoản Zalo.\nCode received. Whoever created the code should return to Juice Run and confirm the Zalo account.",
  connected:
    "✅ Đã kết nối! Bạn có thể nhận mã QR thanh toán tại đây.\nConnected! You can now receive payment QRs here.\n\nSTOP · Ngắt kết nối / Disconnect",
  invalid:
    "Mã không hợp lệ, đã dùng hoặc hết hạn. Hãy tạo mã mới trong Juice Run.\nInvalid, used or expired code. Create a new code in Juice Run.\n\nSTATUS · Kiểm tra kết nối / Check connection",
  stopped:
    "Đã ngắt mọi kết nối Juice Run. Bạn sẽ không nhận thêm yêu cầu thanh toán.\nDisconnected from all Juice Run orders. Payment requests are off.",
  help: "🥤 Juice Run · REVL\nJOIN · Chia sẻ tên và món quen với người tổ chức REVL để nhận QR. / Share your name and usual drinks with REVL organizers to receive payment QRs.\nLEAVE · Rời danh bạ / Leave directory\nGửi riêng mã JR từ Juice Run để kết nối.\nSend your JR pairing code here to connect.\n\nIN · Điểm danh / Check in (90 min)\nOUT · Rời phòng / Check out\nWEB · Mã riêng / Website code\nSTATUS · Kiểm tra kết nối / Check connection\nSTOP · Ngắt kết nối / Disconnect",
  offline:
    "Chưa kết nối. Gửi mã mới từ Juice Run để bắt đầu.\nNot connected. Send a new pairing code from Juice Run to get started.",
};
export function reply(
  chat: string,
  kind: keyof typeof replies | { text: string },
) {
  after(async () => {
    const state = await sendText(
      chat,
      typeof kind === "string" ? replies[kind] : kind.text,
    );
    if (state !== "accepted") console.warn("Zalo reply", state);
  });
}
export async function sendText(chat_id: string, text: string) {
  try {
    const res = await fetch(
      "https://bot-api.zaloplatforms.com/bot" +
        process.env.ZALO_BOT_TOKEN +
        "/sendMessage",
      {
        method: "POST",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id, text }),
        signal: AbortSignal.timeout(7000),
      },
    );
    const data = await res.json();
    return res.ok && data.ok && data.result?.message_id
      ? "accepted"
      : data.ok === false
        ? "rejected"
        : "unknown";
  } catch {
    return "unknown";
  }
}
