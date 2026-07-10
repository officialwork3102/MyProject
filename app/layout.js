import "./globals.css";

export const metadata = {
  title: "Bill Scanner",
  description: "Scan bills and receipts, verify, and save to your sheet.",
  manifest: "/manifest.json",
};

export const viewport = {
  themeColor: "#1f6f5c",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="apple-touch-icon" href="/icon-192.png" />
      </head>
      <body>{children}</body>
    </html>
  );
}
