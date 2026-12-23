export const viewport = {
  themeColor: "#143f34",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};
import "./style.css";
export const metadata = {
  title: "Juice Run · REVL Gym",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/juice-180.png", icon: "/juice-192.png" },
  appleWebApp: { capable: true, title: "Juice Run" },
  description: "Chọn món, chia phí giao hàng và thanh toán qua VietQR.",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{const mode=localStorage.getItem('jr-theme');if(mode==='light'||mode==='dark')document.documentElement.dataset.theme=mode}catch{}",
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
