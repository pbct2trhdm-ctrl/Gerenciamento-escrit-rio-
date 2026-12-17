import type { Metadata } from "next";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";
import { BarraSuperior } from "@/components/barra-superior";
import { AvisosProvider } from "@/components/avisos-contexto";
import { resumirAvisos } from "@/lib/avisos";

const inter = Inter({
  variable: "--font-inter",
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
  // Tela de login (acesso pela internet): sem menu e sem nenhum dado do escritório.
  if ((await headers()).get("x-tela-entrar")) {
    return (
      <html lang="pt-BR" className={`${inter.variable} h-full antialiased`}>
        <body className="min-h-full bg-fundo text-texto-principal font-sans">{children}</body>
      </html>
    );
  }

  const avisos = await resumirAvisos();

  return (
    <html
      lang="pt-BR"
      className={`${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col md:flex-row bg-fundo text-texto-principal font-sans">
        <AvisosProvider inicial={avisos}>
          <Sidebar />
          <div className="flex min-w-0 flex-1 flex-col">
            <BarraSuperior />
            <main className="flex-1 min-w-0 px-4 pt-5 pb-24 md:px-8 md:pb-10 md:pt-4">{children}</main>
          </div>
        </AvisosProvider>
      </body>
    </html>
  );
}
