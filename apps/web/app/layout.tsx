import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";

export const metadata: Metadata = {
  title: "CareerReach AI",
  description: "Candidate-first job discovery, hiring contacts, and evidence-led outreach.",
  icons: { icon: "/brand/careerreach-favicon.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
