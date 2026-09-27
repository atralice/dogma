export let currentPath = '/';

export function setPath(path: string) {
  currentPath = path;
}

export function usePathname() {
  return currentPath;
}

export function useRouter() {
  return {
    push: () => {},
    replace: () => {},
    prefetch: () => {},
    back: () => {},
    forward: () => {},
    refresh: () => {},
  };
}

export function useSearchParams() {
  return new URLSearchParams();
}

export function useParams() {
  return {};
}

export function useSelectedLayoutSegment() {
  return null;
}

export function useSelectedLayoutSegments() {
  return [];
}

export function redirect(url: string): never {
  throw new Error(`redirect() called with: ${url}`);
}
