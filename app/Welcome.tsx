import { useEffect, useState } from "react";
import { Sheet } from "./Mobile";
type InstallEvent = Event & { prompt: () => Promise<unknown> };
type Translate = (vi: string, en: string) => string;
export function useInstall() {
  const [prompt, setPrompt] = useState<InstallEvent>();
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    const ready = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallEvent);
    };
    const done = () => {
      setInstalled(true);
      setPrompt(undefined);
    };
    if (
      matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone
    )
      done();
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => {
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  return { installed, prompt, clear: () => setPrompt(undefined) };
}
export default function Welcome({
  t,
  registration,
  enabled,
  send,
  install,
  member,
}: {
  t: Translate;
  registration?: { code?: string; label?: string; confirmed: boolean };
  enabled: boolean;
  send: (a: string) => Promise<boolean>;
  install: ReturnType<typeof useInstall>;
  member: boolean;
}) {
  const [view, show] = useState("");
  const [status, setStatus] = useState("");
  const connected = registration?.confirmed;
  const command = registration?.code ? "JOIN " + registration.code : "";
  async function sync() {
    show("sync");
    setStatus("");
    if (!registration && !(await send("sync"))) setStatus("failed");
  }
  async function openBot() {
    try {
      await navigator.clipboard.writeText(command);
      setStatus("copied");
      window.location.assign(process.env.NEXT_PUBLIC_ZALO_BOT_URL!);
    } catch {
      setStatus("manual");
    }
  }
  const title =
    view === "guide"
      ? t("Hướng dẫn nhanh", "Quick guide")
      : view === "install"
        ? t("Cài Juice Run", "Install Juice Run")
        : connected
          ? t("Đã kết nối Zalo", "Zalo connected")
          : t("Kết nối Zalo", "Connect Zalo");
  return (
    <>
      <div className="welcomeActions">
        {enabled && (
          <button className="syncButton" onClick={sync}>
            {connected
              ? t("✓ Đã kết nối Zalo", "✓ Zalo connected")
              : t("Kết nối Zalo", "Connect Zalo")}
          </button>
        )}
        <button onClick={() => show("guide")}>
          {t("Hướng dẫn", "How it works")}
        </button>
        {!install.installed && (
          <button onClick={() => show("install")}>
            {t("Cài đặt app", "Install")}
          </button>
        )}
      </div>
      {view && (
        <Sheet title={title} label={t("Đóng", "Close")} close={() => show("")}>
          <div className="welcomeGuide">
            {view === "guide" ? (
              <>
                <h3>{t("Bạn đặt cho nhóm", "Ordering for the group")}</h3>
                <ol>
                  <li>
                    {t(
                      "Chọn quán và nhập tên bạn. Lần sau ứng dụng sẽ nhớ.",
                      "Choose a shop and enter your name. This device remembers it.",
                    )}
                  </li>
                  <li>
                    {t(
                      "Chọn thành viên hoặc nhập tên và món của từng người. Dùng Phần của tôi cho món của bạn.",
                      "Pick members or type each name and add their drinks. Use My share for your own drinks.",
                    )}
                  </li>
                  <li>
                    {t(
                      "Kiểm tra và gửi đơn cho quán. Sau khi trả tiền, kiểm tra tài khoản, số tiền và người nhận QR trước khi xác nhận.",
                      "Review and send the order to the shop. After paying, check the bank account, amounts and QR recipients before confirming.",
                    )}
                  </li>
                  <li>
                    {t(
                      "Kiểm tra tiền vào tài khoản rồi xác nhận từng khoản trong Đơn hàng.",
                      "Check your bank before marking payments received in Activity.",
                    )}
                  </li>
                </ol>
                <p>
                  {member
                    ? t(
                        "Dùng Mời thành viên để chia sẻ danh bạ với thành viên REVL tin cậy.",
                        "Use Invite members only with trusted REVL members. It gives access to the directory.",
                      )
                    : t(
                        "Để xem danh bạ REVL, mở liên kết Mời thành viên từ người trong nhóm.",
                        "To use the REVL directory, open an Invite members link from a teammate.",
                      )}
                </p>
                <h3>{t("Bạn chỉ đặt đồ uống", "Just getting a drink?")}</h3>
                <p>
                  {t(
                    "Nói món bạn muốn với người đặt. Nhắn JOIN cho Bot Juice Run để nhận QR riêng. Không cần cài app hay điểm danh.",
                    "Tell the organizer your drink. Message JOIN privately to Bot Juice Run for personal QRs. No installation or check-in required.",
                  )}
                </p>
                {enabled && !connected && (
                  <button className="cta" onClick={sync}>
                    {t("Kết nối Zalo", "Connect Zalo")}
                  </button>
                )}
              </>
            ) : view === "install" ? (
              <>
                <p>
                  {t(
                    "Mở Juice Run bằng trình duyệt điện thoại, ngoài Zalo. Cài trước khi kết nối nếu bạn định dùng app.",
                    "Open Juice Run in your phone’s browser outside Zalo. Install first if you plan to use the home-screen app.",
                  )}
                </p>
                {install.prompt && (
                  <button
                    className="cta"
                    onClick={async () => {
                      try {
                        await install.prompt?.prompt();
                      } finally {
                        install.clear();
                      }
                    }}
                  >
                    {t("Cài ngay", "Install now")}
                  </button>
                )}
                <h3>iPhone · Safari</h3>
                <p>
                  {t(
                    "Chọn Chia sẻ → Thêm vào Màn hình chính → Thêm. Bật Mở dưới dạng ứng dụng web nếu có.",
                    "Tap Share → Add to Home Screen → Add. Enable Open as Web App if shown.",
                  )}
                </p>
                <h3>Android · Chrome</h3>
                <p>
                  {t(
                    "Chọn ⋮ → Thêm vào màn hình chính → Cài đặt.",
                    "Tap ⋮ → Add to Home screen → Install.",
                  )}
                </p>
                <small>
                  {t(
                    "Cần Internet để đặt món. Dùng mã khôi phục riêng để lấy lại đơn trên thiết bị khác.",
                    "Orders need internet. Use your private recovery key to restore organizer history on a different device.",
                  )}
                </small>
              </>
            ) : connected ? (
              <div className="pairPhase" role="status">
                <strong>✓ {registration.label}</strong>
                <p>
                  {t(
                    "Bạn đã có trong danh bạ REVL. Khi đặt, báo tên và mã bên trên cho người đặt để nhận đúng QR.",
                    "You’re in the REVL directory. Tell the organizer the name and short ID above to receive your QR.",
                  )}
                </p>
                <p>
                  {t(
                    "Nhắn LEAVE cho bot để rời danh bạ. Ngắt thiết bị không xóa tên khỏi danh bạ.",
                    "Message LEAVE to the bot to leave the directory. Disconnecting this device keeps your listing.",
                  )}
                </p>
                <button
                  onClick={async () => {
                    if (await send("unsync")) show("");
                  }}
                >
                  {t("Ngắt thiết bị", "Disconnect device")}
                </button>
              </div>
            ) : (
              <>
                <p>
                  {t(
                    "Khi gửi tin, bạn cho phép người tổ chức REVL xem tên, món quen và gửi QR riêng.",
                    "Sending the message shares your name and usual drinks with REVL organizers so they can send you private payment QRs.",
                  )}
                </p>
                <ol>
                  <li>
                    {t(
                      "Bấm nút bên dưới để chép tin nhắn và mở Zalo.",
                      "Use the button below to copy your message and open Zalo.",
                    )}
                  </li>
                  <li>
                    {t(
                      "Dán và gửi riêng cho Bot Juice Run. Nếu không mở được, tìm tên bot trong Zalo.",
                      "Paste and send it privately to Bot Juice Run. If the chat doesn’t open, search Zalo for that name.",
                    )}
                  </li>
                  <li>
                    {t(
                      "Quay lại đây. Bạn sẽ thấy tên và mã REVL.",
                      "Return here to see your REVL name and ID.",
                    )}
                  </li>
                </ol>
                {command ? (
                  <>
                    <button className="cta" onClick={openBot}>
                      {t("Sao chép và mở Zalo", "Copy & open Zalo")}
                    </button>
                    <p role="status">
                      {status === "manual"
                        ? t(
                            "Chép tin bên dưới rồi gửi riêng.",
                            "Copy the message below and send privately.",
                          )
                        : status === "copied"
                          ? t(
                              "Đã chép. Đang chờ Zalo…",
                              "Copied. Waiting for Zalo…",
                            )
                          : t(
                              "Tin nhắn riêng có hiệu lực 15 phút.",
                              "Your private message expires in 15 minutes.",
                            )}
                    </p>
                    <details open={status === "manual"}>
                      <summary>{t("Chép thủ công", "Copy manually")}</summary>
                      <code>{command}</code>
                    </details>
                  </>
                ) : (
                  <button onClick={sync}>
                    {status === "failed"
                      ? t("Thử lại", "Retry")
                      : t("Tạo tin nhắn mới", "Prepare new message")}
                  </button>
                )}
              </>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
