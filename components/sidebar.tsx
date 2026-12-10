"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  IconeDashboard,
  IconeClientes,
  IconeProcessos,
  IconePrazos,
  IconeFinanceiro,
  IconeProcessosAdministrativos,
  IconePublicacoes,
  IconeConfiguracoes,
  IconeAgenda,
} from "@/components/icones";
import { BuscaRapida } from "@/components/busca-rapida";
import { SinoAvisos } from "@/components/sino-avisos";
import type { ResumoAvisos } from "@/lib/avisos";
import { useAbertura } from "@/lib/use-abertura";

const secoes = [
  {
    titulo: "Principal",
    itens: [
      { href: "/", label: "Resumo", Icone: IconeDashboard },
      { href: "/agenda", label: "Agenda", Icone: IconeAgenda },
      { href: "/prazos", label: "Prazos", Icone: IconePrazos },
      { href: "/publicacoes", label: "Publicações", Icone: IconePublicacoes },
      { href: "/processos", label: "Processos", Icone: IconeProcessos },
      {
        href: "/processos-administrativos",
        label: "Processos Administrativos",
        Icone: IconeProcessosAdministrativos,
      },
      { href: "/clientes", label: "Clientes", Icone: IconeClientes },
    ],
  },
  {
    titulo: "Escritório",
    itens: [
      { href: "/financeiro", label: "Financeiro", Icone: IconeFinanceiro },
      { href: "/configuracoes", label: "Configurações", Icone: IconeConfiguracoes },
    ],
  },
];
const itens = secoes.flatMap((secao) => secao.itens);

type Contador = { total: number; tom: "critico" | "neutro" };

/** Números ao lado dos itens do menu: prazos de hoje/atrasados, agenda de hoje, publicações novas. */
function contadoresDe(avisos: ResumoAvisos): Record<string, Contador> {
  return {
    "/prazos": { total: avisos.prazosUrgentes, tom: "critico" },
    "/agenda": { total: avisos.agendaHoje, tom: "neutro" },
    "/publicacoes": { total: avisos.publicacoesNovas, tom: "neutro" },
  };
}

/** Atalhos da barra inferior no celular. */
const itensInferiores = [
  { href: "/", label: "Resumo", Icone: IconeDashboard },
  { href: "/agenda", label: "Agenda", Icone: IconeAgenda },
  { href: "/prazos", label: "Prazos", Icone: IconePrazos },
  { href: "/publicacoes", label: "Publicações", Icone: IconePublicacoes },
  { href: "/processos", label: "Processos", Icone: IconeProcessos },
];

function estaAtivo(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function Contador({ contador, claro = false }: { contador?: Contador; claro?: boolean }) {
  if (!contador || contador.total <= 0) return null;
  const cor =
    contador.tom === "critico"
      ? "bg-critico text-white"
      : claro
        ? "bg-accent text-white"
        : "bg-white text-base-escura";
  return (
    <span className={`inline-flex min-w-[1.25rem] items-center justify-center rounded-full px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums ${cor}`}>
      {contador.total}
    </span>
  );
}

/**
 * Lista do menu com um destaque que desliza até o item da tela atual
 * (em vez de pular de um item para outro).
 */
function ListaMenu({ pathname, contadores }: { pathname: string; contadores: Record<string, Contador> }) {
  const lista = useRef<HTMLDivElement>(null);
  const [indicador, setIndicador] = useState<{ top: number; height: number } | null>(null);
  const hrefAtivo = itens.find((item) => estaAtivo(pathname, item.href))?.href;

  useLayoutEffect(() => {
    function medir() {
      const link = lista.current?.querySelector<HTMLElement>('a[aria-current="page"]');
      const base = lista.current?.getBoundingClientRect();
      if (!link || !base) return setIndicador(null);
      const r = link.getBoundingClientRect();
      setIndicador({ top: r.top - base.top + lista.current!.scrollTop, height: r.height });
    }
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [hrefAtivo]);

  return (
    <div ref={lista} className="relative flex-1 py-3">
      {/* Destaque que desliza até o item da tela atual */}
      <span
        aria-hidden="true"
        className="indicador-menu pointer-events-none absolute inset-x-3 top-0 rounded-lg bg-white/12 shadow-[inset_3px_0_0_white] transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
        style={{
          transform: `translateY(${indicador?.top ?? 0}px)`,
          height: indicador?.height ?? 0,
          opacity: indicador ? 1 : 0,
        }}
      />
      {secoes.map((secao) => (
        <div key={secao.titulo} className="mb-2">
          <p className="px-6 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-white/40">{secao.titulo}</p>
          <ul>
            {secao.itens.map((item) => {
              const ativo = item.href === hrefAtivo;
              return (
                <li key={item.href} className="relative">
                  <Link
                    href={item.href}
                    aria-current={ativo ? "page" : undefined}
                    className={`group mx-3 mb-0.5 flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-[color,background-color] duration-200 focus-visible:outline-white ${
                      ativo ? "font-semibold text-white" : "font-medium text-white/60 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <span className={`transition-transform duration-200 ${ativo ? "" : "group-hover:translate-x-0.5 group-hover:scale-110"}`}>
                      <item.Icone />
                    </span>
                    <span className="flex-1 transition-transform duration-200 group-hover:translate-x-0.5">{item.label}</span>
                    <Contador contador={contadores[item.href]} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * Navegação do sistema. No computador: menu lateral fixo. Em telas estreitas
 * (celular ou janela dividida): barra superior com a logo e o nome do
 * escritório sempre visíveis, botão ☰ que abre o menu completo por cima do
 * conteúdo e barra inferior com os atalhos mais usados.
 */
export function Sidebar({ avisosIniciais }: { avisosIniciais: ResumoAvisos }) {
  const pathname = usePathname();
  const [avisos, setAvisos] = useState(avisosIniciais);
  const contadores = contadoresDe(avisos);

  // Relê contadores e avisos a cada troca de tela e a cada 5 minutos
  // (o menu não é redesenhado pelo servidor ao navegar).
  useEffect(() => {
    let ativo = true;
    const atualizar = () =>
      fetch("/api/avisos", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((dados: ResumoAvisos | null) => ativo && dados && setAvisos(dados))
        .catch(() => {});
    atualizar();
    const intervalo = setInterval(atualizar, 5 * 60 * 1000);
    return () => {
      ativo = false;
      clearInterval(intervalo);
    };
  }, [pathname]);
  const [menuAberto, setMenuAberto] = useState(false);
  const gaveta = useAbertura(menuAberto, 220);
  const [rotaDoMenu, setRotaDoMenu] = useState(pathname);

  // Fecha o menu do celular ao trocar de página.
  if (rotaDoMenu !== pathname) {
    setRotaDoMenu(pathname);
    setMenuAberto(false);
  }

  useEffect(() => {
    if (!menuAberto) return;
    const fechar = (e: KeyboardEvent) => e.key === "Escape" && setMenuAberto(false);
    window.addEventListener("keydown", fechar);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", fechar);
      document.body.style.overflow = "";
    };
  }, [menuAberto]);

  return (
    <>
      {/* Computador */}
      <nav className="hidden md:flex w-60 shrink-0 m-3 mr-0 rounded-2xl bg-base-escura shadow-xl shadow-base-escura/25 ring-1 ring-black/5 h-[calc(100vh-1.5rem)] sticky top-3 flex-col overflow-y-auto">
        <Link
          href="/"
          className="flex flex-col items-center gap-3 px-5 py-6 border-b border-white/10 focus-visible:outline-white"
          aria-label="Pastana Mota Advocacia — Resumo"
        >
          <Image src="/logo-pm-branca.png" alt="" width={600} height={328} priority className="h-auto w-20" />
          <Image
            src="/logo-texto-branca.png"
            alt="Pastana Mota Advocacia"
            width={800}
            height={130}
            priority
            className="h-auto w-44"
          />
        </Link>
        <div className="flex items-center gap-1.5 px-3 pt-4">
          <div className="min-w-0 flex-1">
            <BuscaRapida id="busca-menu" />
          </div>
          <SinoAvisos avisos={avisos.avisos} claro />
        </div>
        <ListaMenu pathname={pathname} contadores={contadores} />
      </nav>

      {/* Celular: barra superior com logo e nome do escritório */}
      <header className="md:hidden sticky top-0 z-40 flex items-center gap-3 bg-base-escura px-4 py-2.5 shadow-sm">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-3" aria-label="Pastana Mota Advocacia — Resumo">
          <Image src="/logo-pm-branca.png" alt="" width={600} height={328} priority className="h-auto w-11 shrink-0" />
          <Image
            src="/logo-texto-branca.png"
            alt="Pastana Mota Advocacia"
            width={800}
            height={130}
            priority
            className="h-auto w-36 min-w-0"
          />
        </Link>
        <SinoAvisos avisos={avisos.avisos} claro />
        <button
          type="button"
          onClick={() => setMenuAberto(true)}
          aria-label="Abrir menu"
          aria-expanded={menuAberto}
          aria-controls="menu-celular"
          className="relative grid h-10 w-10 shrink-0 place-items-center rounded-md text-white hover:bg-white/10 focus-visible:outline-white"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      {/* Celular: menu completo por cima do conteúdo */}
      {gaveta.montado && (
        <div className="md:hidden fixed inset-0 z-50 flex p-2">
          <button
            type="button"
            aria-label="Fechar menu"
            className={`absolute inset-0 bg-base-escura/40 backdrop-blur-[2px] ${
              gaveta.fechando ? "animar-esmaecer-sair" : "animar-esmaecer-entrar"
            }`}
            onClick={() => setMenuAberto(false)}
          />
          <nav
            id="menu-celular"
            className={`relative flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto rounded-2xl bg-base-escura shadow-2xl ${
              gaveta.fechando ? "animar-sair-esquerda" : "animar-entrar-esquerda"
            }`}
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
              <div className="flex items-center gap-3">
                <Image src="/logo-pm-branca.png" alt="" width={600} height={328} className="h-auto w-11" />
                <Image src="/logo-texto-branca.png" alt="Pastana Mota Advocacia" width={800} height={130} className="h-auto w-36" />
              </div>
              <button
                type="button"
                onClick={() => setMenuAberto(false)}
                aria-label="Fechar menu"
                className="grid h-9 w-9 place-items-center rounded-md text-white hover:bg-white/10 focus-visible:outline-white"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="px-3 pt-4">
              <BuscaRapida id="busca-celular" aoNavegar={() => setMenuAberto(false)} />
            </div>
            <ListaMenu pathname={pathname} contadores={contadores} />
          </nav>
        </div>
      )}

      {/* Celular: atalhos na barra inferior */}
      <nav
        aria-label="Atalhos"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-superficie pb-[env(safe-area-inset-bottom)]"
      >
        {itensInferiores.map((item) => {
          const ativo = estaAtivo(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={ativo ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] ${
                ativo ? "font-semibold text-accent" : "text-texto-secundario"
              }`}
            >
              <item.Icone />
              {item.label}
              {(contadores[item.href]?.total ?? 0) > 0 && (
                <span className="absolute right-[calc(50%-1.4rem)] top-1">
                  <Contador contador={contadores[item.href]} claro />
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
