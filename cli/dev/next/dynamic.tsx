import { lazy, Suspense, type ComponentType } from "react";

// next/dynamic for a scene: React.lazy.
export default function dynamic(load: () => Promise<any>, options: { loading?: () => any } = {}) {
  const Lazy = lazy(async () => {
    const m = await load();
    return { default: (typeof m === "function" ? m : m.default) as ComponentType<any> };
  });
  return (props: any) => (
    <Suspense fallback={options.loading ? options.loading() : null}>
      <Lazy {...props} />
    </Suspense>
  );
}
