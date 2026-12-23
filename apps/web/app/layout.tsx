import type { Metadata } from "next";
import '@fontsource-variable/space-grotesk/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import { ClerkProvider } from "@clerk/nextjs";
import { Providers } from "../lib/providers/query-provider";
import { Toaster } from "../components/ui/sonner";
import "./globals.css";

export const dynamic='force-dynamic'
export const metadata: Metadata = {
  title: "SkillSphere - Intelligent Hyperlocal Freelance Ecosystem",
  description: "Connect with Clients and Freelancers in a hyperlocal environment.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider>
      <html
        lang="en"
        className={`h-full antialiased dark`}
      >
        <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
          <Providers>
            {children}
            <Toaster theme="dark" position="bottom-right" />
          </Providers>
        </body>
      </html>
    </ClerkProvider>
  );
}
