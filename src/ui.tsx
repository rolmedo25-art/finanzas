import type { ReactNode } from 'react'
import type { Cuenta } from './db'
import { colorBanco, nombreCuenta } from './cuentas'

const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
export const Icon = {
  home: () => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...P}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>,
  list: () => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...P}><path d="M4 6h16M4 12h16M4 18h10" /></svg>,
  plus: () => <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" {...P} stroke="#fff" strokeWidth={2.2}><path d="M12 5v14M5 12h14" /></svg>,
  card: () => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...P}><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M7 15h4" /></svg>,
  more: () => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...P}><circle cx="5" cy="12" r="1.5" /><circle cx="12" cy="12" r="1.5" /><circle cx="19" cy="12" r="1.5" /></svg>,
  close: () => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...P} strokeWidth={2}><path d="M6 6l12 12M18 6L6 18" /></svg>,
  cal: () => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" {...P}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18" /></svg>,
  warn: () => <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" {...P} strokeWidth={2} style={{ flex: 'none', marginTop: 1 }}><path d="M12 3l9 16H3z" /><path d="M12 10v4M12 17h.01" /></svg>,
  check: () => <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" {...P} strokeWidth={3}><path d="M5 12l5 5 9-10" /></svg>,
  swap: () => <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" {...P} strokeWidth={2}><path d="M7 7h11l-3-3M17 17H6l3 3" /></svg>,
  back: () => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...P} strokeWidth={2}><path d="M15 5l-7 7 7 7" /></svg>,
  chart: () => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" {...P}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  chev: () => <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" {...P} strokeWidth={2} style={{ color: 'var(--muted)' }}><path d="M9 5l7 7-7 7" /></svg>,
}

export function Bar({ pct, warn, thin }: { pct: number; warn?: boolean; thin?: boolean }) {
  return <div className={`bar${thin ? ' thin' : ''}${warn ? ' warn' : ''}`}><div style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>
}

export function Top({ title, sub, right, onBack }: { title: string; sub?: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <header className="top">
      <div className="row" style={{ gap: 4, justifyContent: 'flex-start' }}>
        {onBack && <button className="iconbtn plain" aria-label="Volver" onClick={onBack}><Icon.back /></button>}
        <div className="col">{sub && <span className="sub">{sub}</span>}<h1>{title}</h1></div>
      </div>
      {right}
    </header>
  )
}

export const iniciales = (s: string) => s.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·'

export const Punto = ({ banco }: { banco?: string }) => <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 5, background: colorBanco(banco), flex: 'none', display: 'inline-block' }} />
export const NombreCuenta = ({ c }: { c?: Cuenta }) => <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Punto banco={c?.banco} />{nombreCuenta(c)}</span>
