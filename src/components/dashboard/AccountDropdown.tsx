"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { FiChevronDown, FiLogOut, FiSidebar } from "react-icons/fi";
import { LuCircleUserRound } from "react-icons/lu";

type Props = { username: string; onControlPanel?: () => void; onViewProfile?: () => void };

export default function AccountDropdown(props: Props) {
  const pathname = usePathname();
  return <AccountMenu key={pathname} {...props} />;
}

function AccountMenu({ username, onControlPanel, onViewProfile }: Props) {
  const router = useRouter();
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const initialFocus = useRef<"first" | "last">("first");
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  function close(restoreFocus = false) {
    setOpen(false);
    if (restoreFocus) trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const items = menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)');
    items?.[initialFocus.current === "last" ? items.length - 1 : 0]?.focus({ preventScroll: true });
    function outside(event: Event) { if (!root.current?.contains(event.target as Node)) setOpen(false); }
    function dismiss() { setOpen(false); }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("scroll", outside, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [open]);

  return <div ref={root} className="account-dropdown">
    <button ref={trigger} id={`${id}-trigger`} type="button" className="account-button" aria-label={`Account menu for ${username}`} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? `${id}-menu` : undefined} onClick={() => { initialFocus.current = "first"; setOpen(!open); }} onKeyDown={(event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        initialFocus.current = event.key === "ArrowUp" ? "last" : "first";
        setOpen(true);
      } else if (event.key === "Escape" && open) { event.preventDefault(); close(true); }
    }}>
      <span className="console-avatar">{username.slice(0, 1).toUpperCase()}</span><span>{username}</span><FiChevronDown aria-hidden="true" />
    </button>
    {open && <div ref={menu} id={`${id}-menu`} className="account-menu" role="menu" aria-labelledby={`${id}-trigger`} onKeyDown={(event) => {
      const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []);
      if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        const current = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[next]?.focus();
      } else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(true); }
    }}>
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu-item" onClick={() => { close(); if (onControlPanel) onControlPanel(); else router.push("/dashboard"); }}><FiSidebar aria-hidden="true" /><span>Control panel</span></button>
      <button type="button" role="menuitem" tabIndex={-1} className="account-menu-item" onClick={() => { close(); if (onViewProfile) onViewProfile(); else router.push("/dashboard?panel=settings"); }}><LuCircleUserRound aria-hidden="true" /><span>View Profile</span></button>
      <form action="/api/auth/logout" method="post" onSubmit={() => setLoggingOut(true)}><button type="submit" role="menuitem" tabIndex={-1} className="account-menu-item account-menu-logout" disabled={loggingOut}><FiLogOut aria-hidden="true" /><span>{loggingOut ? "Logging out…" : "Log Out"}</span></button></form>
    </div>}
  </div>;
}
