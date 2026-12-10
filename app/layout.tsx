import type { Metadata } from "next";
import { Inter, Cinzel } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";
import { resumirAvisos } from "@/lib/avisos";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const cinzel = Cinzel({
  variable: "--font-cinzel",
  weight: ["600", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pastana Mota Advocacia — Gestão de Escritório",
  description: "Gestão de clientes, processos e prazos",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const avisos = await resumirAvisos();

  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} ${cinzel.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col md:flex-row bg-fundo text-texto-principal font-sans">
        <Sidebar avisosIniciais={avisos} />
        <main className="flex-1 min-w-0 px-4 pt-5 pb-24 md:p-8">{children}</main>
      </body>
    </html>
  );
}
