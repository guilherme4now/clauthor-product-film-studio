import { useMemo } from "react";
import { notFound as tanstackNotFound, useLocation, useRouter as useTanstackRouter } from "@tanstack/react-router";

/** Source-app compatible router API on top of TanStack Router. */
export function useRouter() {
  const router = useTanstackRouter();
  return useMemo(
    () => ({
      push: (href: string) => void router.navigate({ href }),
      replace: (href: string) => void router.navigate({ href, replace: true }),
      back: () => router.history.back(),
      forward: () => router.history.forward(),
      refresh: () => void router.invalidate(),
      prefetch: (_href: string) => undefined,
    }),
    [router],
  );
}

export function usePathname(): string {
  return useLocation({ select: (location) => location.pathname });
}

export function useSearchParams(): URLSearchParams {
  const searchStr = useLocation({ select: (location) => location.searchStr });
  return useMemo(() => new URLSearchParams(searchStr), [searchStr]);
}

export function notFound(): never {
  throw tanstackNotFound();
}
