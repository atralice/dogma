// next/headers, next/cache and server-only for a scene: nothing runs on a server here.
export const headers = () => new Headers();
export const cookies = () => ({ get: () => undefined, getAll: () => [], has: () => false });
export const revalidatePath = () => {};
export const revalidateTag = () => {};
export const unstable_cache = <T,>(f: T) => f;
