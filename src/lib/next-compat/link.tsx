import { forwardRef, type AnchorHTMLAttributes, type FocusEvent, type MouseEvent, type TouchEvent } from "react";
import { useRouter } from "@tanstack/react-router";

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | { pathname?: string; query?: Record<string, string> };
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
};

const preloadedPaths = new Set<string>();

function toHref(href: LinkProps["href"]): string {
  if (typeof href === "string") return href;
  const qs = href.query ? `?${new URLSearchParams(href.query).toString()}` : "";
  return `${href.pathname ?? ""}${qs}`;
}

/** href-based link (source-app compatibility) that navigates and preloads with TanStack Router. */
const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { href, prefetch = true, replace, scroll: _scroll, onClick, onMouseEnter, onFocus, onTouchStart, target, ...rest },
  ref,
) {
  const router = useRouter();
  const url = toHref(href);
  const isInternal = url.startsWith("/") && !url.startsWith("//");

  function triggerPreload() {
    if (!prefetch || !isInternal || target === "_blank") return;
    const basePath = url.split(/[?#]/)[0] || "/";
    if (preloadedPaths.has(basePath)) return;
    preloadedPaths.add(basePath);
    void router.preloadRoute({ to: basePath as never }).catch(() => {
      preloadedPaths.delete(basePath);
    });
  }

  function handleMouseEnter(event: MouseEvent<HTMLAnchorElement>) {
    onMouseEnter?.(event);
    triggerPreload();
  }

  function handleFocus(event: FocusEvent<HTMLAnchorElement>) {
    onFocus?.(event);
    triggerPreload();
  }

  function handleTouchStart(event: TouchEvent<HTMLAnchorElement>) {
    onTouchStart?.(event);
    triggerPreload();
  }

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || !isInternal || target === "_blank") return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (url.startsWith("#")) return;
    event.preventDefault();
    void router.navigate({ href: url, replace });
  }

  return (
    <a
      ref={ref}
      href={url}
      target={target}
      onMouseEnter={handleMouseEnter}
      onFocus={handleFocus}
      onTouchStart={handleTouchStart}
      onClick={handleClick}
      {...rest}
    />
  );
});

export default Link;
