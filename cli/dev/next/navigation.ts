// next/navigation for a scene: the address and search come from the scene, and a navigation goes to the map.
const scene = () => globalThis.__scene;
export const useRouter = () => scene().router;
export const usePathname = () => scene().route.pathname;
export const useSearchParams = () => scene().searchParams;
export const useParams = () => scene().route.params ?? {};
export const useSelectedLayoutSegment = () => null;
export const useSelectedLayoutSegments = () => [];
export class ReadonlyURLSearchParams extends URLSearchParams {}
export const RedirectType = { push: "push", replace: "replace" };
export function redirect(url: string): never {
  scene().router.push(url);
  throw new Error(`redirect(${url})`);
}
export const permanentRedirect = redirect;
export function notFound(): never {
  throw new Error("notFound()");
}
