import type { Metadata } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AppShell, ConnectedAppShell } from "@/components/app-shell";
import { StoreProvider } from "@/lib/store";
import { ToastProvider } from "@/components/ui/toast";
import { TopBar } from "@/components/top-bar";
import { LoadingScreen } from "@/components/loading-screen";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Timetable — School Schedule Manager",
  description: "Create, generate and manage conflict-free school timetables.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <ToastProvider>
          <Suspense
            fallback={
              <AppShell>
                <LoadingScreen />
              </AppShell>
            }
          >
            <StoreProvider>
              <ConnectedAppShell>
                <TopBar />
                <main className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
              </ConnectedAppShell>
            </StoreProvider>
          </Suspense>
        </ToastProvider>
      </body>
    </html>
  );
}
