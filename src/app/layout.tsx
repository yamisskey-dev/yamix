import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { headers } from "next/headers";
import localFont from "next/font/local";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/components/Toast";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { SerwistProvider } from "@serwist/turbopack/react";
import "./globals.css";

// 日本語サブセット済み WOFF2（元: Sarasa Gothic J Regular 24.8MB → 3.0MB）
// 再生成: https://github.com/be5invis/Sarasa-Gothic の TTF に対して
// pyftsubset --flavor=woff2 --unicodes=<Latin+かな+記号+CJK統合漢字> を実行
const sarasaGothic = localFont({
  src: [{ path: "./fonts/SarasaGothicJ-Regular.subset.woff2", weight: "400" }],
  preload: true,
  display: "swap",
  variable: "--font-sarasa-gothic",
});

function detectLanguage(acceptLanguage: string | null): string {
  if (!acceptLanguage) return "ja";
  const lang = acceptLanguage.split(",")[0].split("-")[0];
  return ["ja", "en", "ko"].includes(lang) ? lang : "ja";
}

const siteUrl = process.env.WEB_URL || "https://mix.yami.ski";

export const metadata: Metadata = {
  title: {
    default: "やみっくす",
    template: "%s | やみっくす",
  },
  description: "プライバシーファーストのAI相談プラットフォーム。悩みを匿名でAIや人間に相談できます。",
  keywords: ["AI相談", "悩み相談", "メンタルヘルス", "匿名相談", "Misskey"],
  authors: [{ name: "Yamix Team" }],
  metadataBase: new URL(siteUrl),
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "やみっくす",
  },
  openGraph: {
    type: "website",
    locale: "ja_JP",
    url: siteUrl,
    siteName: "やみっくす",
    title: "やみっくす",
    description: "プライバシーファーストのAI相談プラットフォーム。悩みを匿名でAIや人間に相談できます。",
    images: [
      {
        url: "/og-image.gif",
        width: 540,
        height: 304,
        alt: "やみっくす",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "やみっくす",
    description: "プライバシーファーストのAI相談プラットフォーム",
    images: ["/og-image.gif"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#A374FF",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const headersList = await headers();
  const lng = detectLanguage(headersList.get("accept-language"));

  return (
    <html lang={lng} data-theme="dark" suppressHydrationWarning>
      <body className={`${sarasaGothic.variable} relative min-h-screen`} suppressHydrationWarning>
        <SerwistProvider swUrl="/serwist/sw.js">
        <ThemeProvider>
          <ToastProvider>
            <ErrorBoundary>
              <Suspense
                fallback={
                  <div className="w-full h-screen flex items-center justify-center">
                    <img src="/yamix-logo.svg" alt="" className="w-10 h-10 animate-spin" style={{ animationDuration: "1.2s" }} />
                  </div>
                }
              >
                <div className="relative z-10 min-h-screen">{children}</div>
              </Suspense>
            </ErrorBoundary>
          </ToastProvider>
        </ThemeProvider>
        </SerwistProvider>
      </body>
    </html>
  );
}
