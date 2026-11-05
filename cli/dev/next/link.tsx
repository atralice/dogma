import { forwardRef, type AnchorHTMLAttributes, type MouseEvent } from "react";

// next/link for a scene: a plain link whose click goes to the map.
type Href = string | { pathname?: string; query?: Record<string, string> };
const toUrl = (href: Href) =>
  typeof href === "string" ? href : `${href.pathname ?? ""}${href.query ? `?${new URLSearchParams(href.query)}` : ""}`;

const Link = forwardRef<HTMLAnchorElement, AnchorHTMLAttributes<HTMLAnchorElement> & { href: Href; prefetch?: unknown; replace?: boolean; scroll?: boolean }>(
  function Link({ href, prefetch: _p, replace: _r, scroll: _s, onClick, ...rest }, ref) {
    const url = toUrl(href);
    const click = (e: MouseEvent<HTMLAnchorElement>) => {
      onClick?.(e);
      if (e.defaultPrevented) return;
      e.preventDefault();
      globalThis.__scene.router.push(url);
    };
    return <a ref={ref} href={url} onClick={click} {...rest} />;
  },
);
export default Link;
