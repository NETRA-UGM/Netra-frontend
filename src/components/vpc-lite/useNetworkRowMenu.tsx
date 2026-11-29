"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { FiMoreHorizontal } from "react-icons/fi";
import { networkConfigurationHref } from "@/lib/vpc-details";
import { canDeleteNetworkResource, canRenameNetworkResource, networkRowActions, type DeletableNetworkResource, type NetworkRowAction, type NetworkRowResource, type RenamableNetworkResource } from "@/lib/network-actions";

type RowEvent = MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>;
type MenuPosition = { resource: NetworkRowResource; x: number; y: number; trigger: HTMLElement };

export function useNetworkRowMenu({ disabled, onRename, onDelete, onConnection }: {
  disabled: boolean;
  onRename: (resource: RenamableNetworkResource) => void;
  onDelete: (resource: DeletableNetworkResource) => void;
  onConnection: (kind: "attach" | "detach", resource: NetworkRowResource) => void;
}) {
  const router = useRouter();
  const [menu, setMenu] = useState<MenuPosition | null>(null);
  const closeMenu = useCallback((restoreFocus = false) => {
    if (restoreFocus) menu?.trigger.focus();
    setMenu(null);
  }, [menu]);

  function openMenu(event: RowEvent, resource: NetworkRowResource) {
    event.preventDefault();
    event.stopPropagation();
    if (disabled) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const atPointer = "clientX" in event && event.type === "contextmenu" && (event.clientX || event.clientY);
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>("button,input,a[href]") : null;
    setMenu({ resource, x: atPointer && "clientX" in event ? event.clientX : bounds.right - 175, y: atPointer && "clientY" in event ? event.clientY : bounds.bottom + 4, trigger: target ?? event.currentTarget });
  }

  function onRowKeyDown(event: KeyboardEvent<HTMLElement>, resource: NetworkRowResource) {
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) openMenu(event, resource);
  }

  function action(kind: NetworkRowAction, resource: NetworkRowResource) {
    if (disabled) return;
    if (networkRowActions(resource).find((item) => item.kind === kind)?.reason) return;
    if (kind === "configure" && resource.vpcId && (resource.collection === "route-tables" || resource.collection === "nacls")) {
      closeMenu();
      router.push(networkConfigurationHref(resource.vpcId, resource.collection, resource.id));
    }
    if (kind === "attach" || kind === "detach") { closeMenu(); onConnection(kind, resource); }
    if (kind === "rename" && canRenameNetworkResource(resource)) { closeMenu(); onRename(resource); }
    if (kind === "delete" && canDeleteNetworkResource(resource)) { closeMenu(); onDelete(resource); }
  }

  return {
    openMenu,
    onRowKeyDown,
    isOpen: (resource: NetworkRowResource) => !disabled && menu?.resource.collection === resource.collection && menu.resource.id === resource.id,
    button: (resource: NetworkRowResource) => <button type="button" className="icon-button network-row-menu-trigger" aria-label={`Actions for ${resource.name}`} aria-haspopup="menu" aria-expanded={!disabled && menu?.resource.collection === resource.collection && menu.resource.id === resource.id} disabled={disabled} onClick={(event) => openMenu(event, resource)}><FiMoreHorizontal aria-hidden="true" /></button>,
    menu: menu && !disabled ? createPortal(<NetworkContextMenu key={`${menu.resource.collection}:${menu.resource.id}:${menu.x}:${menu.y}`} menu={menu} onClose={closeMenu} onAction={(kind) => action(kind, menu.resource)} />, document.body) : null,
  };
}

export type NetworkRowMenu = ReturnType<typeof useNetworkRowMenu>;

function NetworkContextMenu({ menu, onClose, onAction }: { menu: MenuPosition; onClose: (restoreFocus?: boolean) => void; onAction: (action: NetworkRowAction) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const actions = networkRowActions(menu.resource);
  const helpId = `network-menu-help-${menu.resource.collection}-${menu.resource.id}`;
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const bounds = node.getBoundingClientRect();
    node.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - bounds.width - 8))}px`;
    node.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - bounds.height - 8))}px`;
  }, [menu]);
  useEffect(() => {
    const node = ref.current;
    (node?.querySelector<HTMLButtonElement>("button:not(:disabled)") ?? node)?.focus();
    function outside(event: PointerEvent) { if (!node?.contains(event.target as Node)) onClose(); }
    function scroll(event: Event) { if (!node?.contains(event.target as Node)) onClose(); }
    function dismiss() { onClose(); }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", dismiss);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", dismiss);
    };
  }, [onClose]);
  return <div ref={ref} className="network-row-menu" role="menu" tabIndex={-1} aria-label={`Actions for ${menu.resource.name}`} aria-describedby={helpId} style={{ left: menu.x, top: menu.y }} onContextMenu={(event) => event.preventDefault()} onKeyDown={(event) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (current + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    } else if (event.key === "Escape" || event.key === "Tab") { event.preventDefault(); onClose(true); }
  }}>
    {actions.map(({ kind, label, reason }) => <button key={kind} type="button" role="menuitem" disabled={!!reason} title={reason} aria-describedby={reason ? helpId : undefined} onClick={() => onAction(kind)}>{label}</button>)}
    <p id={helpId} className="sr-only">Attach/detach workload ke subnet terkait. {[...new Set(actions.flatMap((item) => item.reason ? [item.reason] : []))].join(" ")}</p>
  </div>;
}
