import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { ReduxProvider } from "@/store/provider";
import "./globals.css";

const geist = Geist({
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Harsh Hasthkala Dashboard",
  description: "Internal administration panel",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className={geist.className}>
        <ReduxProvider>{children}</ReduxProvider>
      </body>
    </html>
  );
}
