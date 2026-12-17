type IconeProps = { className?: string };

const base = "w-[18px] h-[18px]";

export function IconeDashboard({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path d="M3 11.5 12 4l9 7.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M5.5 10v9a1 1 0 0 0 1 1H10v-6h4v6h3.5a1 1 0 0 0 1-1v-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconeClientes({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <circle cx="9" cy="8" r="3.25" />
      <path d="M3.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5" strokeLinecap="round" />
      <path d="M15.5 9a2.75 2.75 0 1 0 0-5.5" strokeLinecap="round" />
      <path d="M15 14.7c2.6.3 4.5 2.3 4.5 5.3" strokeLinecap="round" />
    </svg>
  );
}

export function IconeProcessos({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h4l1.5 2h7A1.5 1.5 0 0 1 19.5 9.5v8A1.5 1.5 0 0 1 18 19H5.5A1.5 1.5 0 0 1 4 17.5v-10Z" strokeLinejoin="round" />
    </svg>
  );
}

export function IconePrazos({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <rect x="4" y="5.5" width="16" height="14.5" rx="1.5" />
      <path d="M4 9.5h16" />
      <path d="M8 3.5v3.5M16 3.5v3.5" strokeLinecap="round" />
      <path d="M8.5 13h2.5M8.5 16h6" strokeLinecap="round" />
    </svg>
  );
}

export function IconeFinanceiro({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5v9M14.5 9.75c0-1-1-1.75-2.5-1.75s-2.5.7-2.5 1.75c0 2.4 5 1.2 5 3.5 0 1.05-1.12 1.75-2.5 1.75s-2.5-.75-2.5-1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconePublicacoes({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path d="M5 5.5A1.5 1.5 0 0 1 6.5 4h8l4.5 4.5v10a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5v-13Z" strokeLinejoin="round" />
      <path d="M14.5 4v4a1 1 0 0 0 1 1h4" strokeLinejoin="round" />
      <path d="M8 13h8M8 16h5" strokeLinecap="round" />
    </svg>
  );
}

export function IconeProcessosAdministrativos({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <rect x="5" y="3.5" width="14" height="17" rx="1.5" />
      <path d="M9 3.5v-.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v.5" strokeLinecap="round" />
      <path d="m8.5 12.5 2 2 4.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 16.5h8" strokeLinecap="round" />
    </svg>
  );
}

export function IconeConfiguracoes({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <circle cx="12" cy="12" r="2.75" />
      <path
        d="M19.4 13.5a1.5 1.5 0 0 0 .3 1.65l.05.05a1.8 1.8 0 1 1-2.55 2.55l-.05-.05a1.5 1.5 0 0 0-1.65-.3 1.5 1.5 0 0 0-.9 1.37V19a1.8 1.8 0 1 1-3.6 0v-.08a1.5 1.5 0 0 0-.98-1.37 1.5 1.5 0 0 0-1.65.3l-.05.05a1.8 1.8 0 1 1-2.55-2.55l.05-.05a1.5 1.5 0 0 0 .3-1.65 1.5 1.5 0 0 0-1.37-.9H4.5a1.8 1.8 0 1 1 0-3.6h.08a1.5 1.5 0 0 0 1.37-.98 1.5 1.5 0 0 0-.3-1.65l-.05-.05A1.8 1.8 0 1 1 8.15 5.7l.05.05a1.5 1.5 0 0 0 1.65.3h.07a1.5 1.5 0 0 0 .9-1.37V4.5a1.8 1.8 0 1 1 3.6 0v.08a1.5 1.5 0 0 0 .9 1.37h.07a1.5 1.5 0 0 0 1.65-.3l.05-.05a1.8 1.8 0 1 1 2.55 2.55l-.05.05a1.5 1.5 0 0 0-.3 1.65v.07a1.5 1.5 0 0 0 1.37.9h.08a1.8 1.8 0 1 1 0 3.6h-.08a1.5 1.5 0 0 0-1.37.9Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconeAgenda({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <rect x="4" y="5.5" width="16" height="14.5" rx="1.5" />
      <path d="M4 9.5h16M8 3.5v3.5M16 3.5v3.5" strokeLinecap="round" />
      <circle cx="12" cy="14.75" r="3.25" />
      <path d="M12 13.25v1.6l1 .75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconeSino({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15l1.5-2Z" strokeLinejoin="round" />
      <path d="M10 20.5a2 2 0 0 0 4 0" strokeLinecap="round" />
    </svg>
  );
}

export function IconeAtencao({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path d="M10.3 4.2 2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z" strokeLinejoin="round" />
      <path d="M12 9.5v4.5M12 17.2v.1" strokeLinecap="round" />
    </svg>
  );
}

export function IconeDecisoes({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path d="M12 4v16M7 20h10M5 7h14" strokeLinecap="round" />
      <path d="m5 7-3 6a3 3 0 0 0 6 0L5 7ZM19 7l-3 6a3 3 0 0 0 6 0l-3-6Z" strokeLinejoin="round" />
    </svg>
  );
}

export function IconeJurimetria({ className = base }: IconeProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" className={className}>
      <path d="M4 20h16" strokeLinecap="round" />
      <path d="M7 16v-5M12 16V7M17 16v-8" strokeLinecap="round" strokeWidth="2.5" />
    </svg>
  );
}
