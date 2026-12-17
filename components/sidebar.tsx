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
  IconeAtencao,
  IconeDecisoes,
  IconeJurimetria,
} from "@/components/icones";
import { BuscaRapida } from "@/components/busca-rapida";
import { SinoAvisos } from "@/components/sino-avisos";
import type { ResumoAvisos } from "@/lib/avisos";
import { useAvisos } from "@/components/avisos-contexto";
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
    titulo: "Análises",
    itens: [
      { href: "/atencao", label: "O que pede atenção", Icone: IconeAtencao },
      { href: "/decisoes", label: "Acervo de decisões", Icone: IconeDecisoes },
      { href: "/jurimetria", label: "Jurimetria", Icone: IconeJurimetria },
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
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function Contador({ contador, ativo = false }: { contador?: Contador; ativo?: boolean }) {
  if (!contador || contador.total <= 0) return null;
  const cor = ativo
    ? "bg-white/15 text-white"
    : contador.tom === "critico"
      ? "bg-coral/20 text-critico"
      : "bg-slate-100 text-texto-principal";
  return (
    <span className={`inline-flex min-w-[1.4rem] items-center justify-center rounded-full px-1.5 py-0.5 text-center text-xs font-semibold tabular-nums ${cor}`}>
      {contador.total}
    </span>
  );
}

/**
 * Lista do menu com uma pílula escura que desliza até o item da tela atual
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
      <span
        aria-hidden="true"
        className="indicador-menu pointer-events-none absolute inset-x-3 top-0 rounded-full bg-base-escura shadow-md shadow-base-escura/20 transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
        style={{
          transform: `translateY(${indicador?.top ?? 0}px)`,
          height: indicador?.height ?? 0,
          opacity: indicador ? 1 : 0,
        }}
      />
      {secoes.map((secao) => (
        <div key={secao.titulo} className="mb-3">
          <p className="px-6 pb-1.5 pt-2 text-xs text-texto-secundario/80">{secao.titulo}</p>
          <ul>
            {secao.itens.map((item) => {
              const ativo = item.href === hrefAtivo;
              return (
                <li key={item.href} className="relative">
                  <Link
                    href={item.href}
                    aria-current={ativo ? "page" : undefined}
                    className={`group mx-3 mb-0.5 flex items-center gap-3 rounded-full px-4 py-2.5 text-sm transition-[color,background-color] duration-200 ${
                      ativo ? "font-semibold text-white" : "font-medium text-texto-principal/75 hover:bg-slate-100 hover:text-texto-principal"
                    }`}
                  >
                    <span className={`transition-transform duration-200 ${ativo ? "" : "group-hover:scale-110"}`}>
                      <item.Icone />
                    </span>
                    <span className="flex-1 transition-transform duration-200 group-hover:translate-x-0.5">{item.label}</span>
                    <Contador contador={contadores[item.href]} ativo={ativo} />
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

function Logo({ className }: { className: string }) {
  return <Image src="/logo.png" alt="Pastana Mota Advocacia" width={1200} height={166} priority className={className} />;
}

/**
 * Navegação do sistema. No computador: menu lateral claro (a busca e o sino
 * ficam na barra superior). Em telas estreitas (celular ou janela dividida):
 * barra superior com a logo e o nome do escritório sempre visíveis, sino,
 * botão ☰ que abre o menu completo por cima do conteúdo e barra inferior
 * com os atalhos mais usados.
 */
export function Sidebar() {
  const pathname = usePathname();
  const avisos: ResumoAvisos = useAvisos();
  const contadores = contadoresDe(avisos);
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
      <nav className="sticky top-3 m-3 mr-0 hidden h-[calc(100vh-1.5rem)] w-64 shrink-0 flex-col overflow-y-auto rounded-3xl border border-borda-suave bg-superficie shadow-sm md:flex">
        <Link href="/" className="block px-6 pb-4 pt-6" aria-label="Pastana Mota Advocacia — Resumo">
          <Logo className="h-auto w-full max-w-[13rem]" />
        </Link>
        <ListaMenu pathname={pathname} contadores={contadores} />
      </nav>

      {/* Celular: barra superior com logo e nome do escritório */}
      <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-borda-suave bg-superficie/95 px-4 py-2.5 backdrop-blur md:hidden">
        <Link href="/" className="min-w-0 flex-1" aria-label="Pastana Mota Advocacia — Resumo">
          <Logo className="h-auto w-48 max-w-full" />
        </Link>
        <SinoAvisos avisos={avisos.avisos} />
        <button
          type="button"
          onClick={() => setMenuAberto(true)}
          aria-label="Abrir menu"
          aria-expanded={menuAberto}
          aria-controls="menu-celular"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-texto-principal hover:bg-slate-100"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-6 w-6" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      {/* Celular: menu completo por cima do conteúdo */}
      {gaveta.montado && (
        <div className="fixed inset-0 z-50 flex p-2 md:hidden">
          <button
            type="button"
            aria-label="Fechar menu"
            className={`absolute inset-0 bg-base-escura/30 backdrop-blur-[2px] ${
              gaveta.fechando ? "animar-esmaecer-sair" : "animar-esmaecer-entrar"
            }`}
            onClick={() => setMenuAberto(false)}
          />
          <nav
            id="menu-celular"
            className={`relative flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto rounded-3xl bg-superficie shadow-2xl ${
              gaveta.fechando ? "animar-sair-esquerda" : "animar-entrar-esquerda"
            }`}
          >
            <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-5">
              <Logo className="h-auto w-44" />
              <button
                type="button"
                onClick={() => setMenuAberto(false)}
                aria-label="Fechar menu"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-texto-principal hover:bg-slate-100"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5" aria-hidden="true">
                  <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="px-4 pt-2">
              <BuscaRapida id="busca-celular" aoNavegar={() => setMenuAberto(false)} />
            </div>
            <ListaMenu pathname={pathname} contadores={contadores} />
          </nav>
        </div>
      )}

      {/* Celular: atalhos na barra inferior */}
      <nav
        aria-label="Atalhos"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-borda-suave bg-superficie pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {itensInferiores.map((item) => {
          const ativo = estaAtivo(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={ativo ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] ${
                ativo ? "font-semibold text-base-escura" : "text-texto-secundario"
              }`}
            >
              <item.Icone />
              {item.label}
              {(contadores[item.href]?.total ?? 0) > 0 && (
                <span className="absolute right-[calc(50%-1.4rem)] top-1">
                  <Contador contador={contadores[item.href]} />
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
