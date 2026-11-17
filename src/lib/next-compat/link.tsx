import { forwardRef, type AnchorHTMLAttributes, type MouseEvent } from "react";
import { useRouter } from "@tanstack/react-router";

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string | { pathname?: string; query?: Record<string, string> };
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
};

function toHref(href: LinkProps["href"]): string {
  if (typeof href === "string") return href;
  const qs = href.query ? `?${new URLSearchParams(href.query).toString()}` : "";
  return `${href.pathname ?? ""}${qs}`;
}

/** href-based link (source-app compatibility) that navigates with TanStack Router. */
const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link(
  { href, prefetch: _prefetch, replace, scroll: _scroll, onClick, target, ...rest },
  ref,
) {
  const router = useRouter();
  const url = toHref(href);
  const isInternal = url.startsWith("/") && !url.startsWith("//");

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || !isInternal || target === "_blank") return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (url.startsWith("#")) return;
    event.preventDefault();
    void router.navigate({ href: url, replace });
  }

  return <a ref={ref} href={url} target={target} onClick={handleClick} {...rest} />;
});

export default Link;
