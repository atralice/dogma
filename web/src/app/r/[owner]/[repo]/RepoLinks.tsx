'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/** The production address of this repo in AppMap, for links that leave the page: in prompts (#147). Null: none known. */
const ProductionBase = createContext<string | null>(null);

export function RepoLinks({ production, children }: { production: string | null; children: ReactNode }) {
  return <ProductionBase.Provider value={production}>{children}</ProductionBase.Provider>;
}

export const useProductionBase = () => useContext(ProductionBase);

/** The page of a decision in this repo, from where the page is: `/r/<owner>/<repo>/decisions/<uid>`. */
export function useDecisionHref(uid: string, branch?: string): string {
  const base = (usePathname() ?? '').split('/').slice(0, 4).join('/');
  return `${base}/decisions/${uid}${branch ? `?branch=${encodeURIComponent(branch)}` : ''}`;
}
