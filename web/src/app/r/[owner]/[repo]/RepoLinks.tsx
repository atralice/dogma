'use client';

import { createContext, useContext, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/** The production address of this repo in AppMap, for links that leave the page: in prompts (#147). Null: none known. */
const ProductionBase = createContext<string | null>(null);
/** True for an invited person with no GitHub account: no code and no GitHub links on the page (D-172-1). */
const Plain = createContext(false);

export function RepoLinks({ production, plain = false, children }: { production: string | null; plain?: boolean; children: ReactNode }) {
  return (
    <ProductionBase.Provider value={production}>
      <Plain.Provider value={plain}>{children}</Plain.Provider>
    </ProductionBase.Provider>
  );
}

export const useProductionBase = () => useContext(ProductionBase);
export const usePlain = () => useContext(Plain);

/** The page of a decision in this repo, from where the page is: `/r/<owner>/<repo>/decisions/<uid>`. */
export function useDecisionHref(uid: string, branch?: string): string {
  const base = (usePathname() ?? '').split('/').slice(0, 4).join('/');
  return `${base}/decisions/${uid}${branch ? `?branch=${encodeURIComponent(branch)}` : ''}`;
}

/** A link to GitHub, in a new tab. For an invited person (no GitHub account) only its text: they cannot open it. */
export function GitHubLink({ href, style, onClick, children }: { href: string; style?: CSSProperties; onClick?: (e: MouseEvent) => void; children: ReactNode }) {
  if (usePlain()) return <span style={style}>{children}</span>;
  return <a href={href} target="_blank" rel="noreferrer" onClick={onClick} style={style}>{children}</a>;
}
