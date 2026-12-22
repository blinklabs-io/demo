import { DINGO_NETWORK } from "../../lib/dingo/config";
import { HashLink } from "../explorer/HashLink";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useWalletStore } from "../../stores/walletStore";
import { nativeTicker, shortenHash } from "../../lib/format";

const VIEWPORT_MARGIN = 16;
const MENU_GAP = 8;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

function placeMenu(menu: HTMLElement, button: HTMLElement) {
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  menu.style.maxHeight = `${viewportHeight - VIEWPORT_MARGIN * 2}px`;

  const buttonRect = button.getBoundingClientRect();
  const menuWidth = menu.offsetWidth;
  const menuHeight = menu.offsetHeight;
  const lowestTop = viewportHeight - VIEWPORT_MARGIN - menuHeight;
  const topBelowButton = buttonRect.bottom + MENU_GAP;
  const topAboveButton = buttonRect.top - MENU_GAP - menuHeight;
  const fitsBelow = topBelowButton <= lowestTop;
  const fitsAbove = topAboveButton >= VIEWPORT_MARGIN;
  const preferredTop = fitsBelow || !fitsAbove ? topBelowButton : topAboveButton;
  const top = clamp(preferredTop, VIEWPORT_MARGIN, lowestTop);
  const left = clamp(
    buttonRect.left,
    VIEWPORT_MARGIN,
    viewportWidth - VIEWPORT_MARGIN - menuWidth,
  );

  menu.style.top = `${top}px`;
  menu.style.left = `${left}px`;
}

function WalletMenu({
  buttonRef,
  className,
  children,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  className: string;
  children: ReactNode;
}) {
  const menuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const menu = menuRef.current;
    const button = buttonRef.current;
    if (!menu || !button) return;
    if (typeof menu.showPopover === "function") menu.showPopover();
    const updatePlacement = () => placeMenu(menu, button);
    updatePlacement();
    window.addEventListener("resize", updatePlacement);
    window.addEventListener("scroll", updatePlacement, true);
    return () => {
      window.removeEventListener("resize", updatePlacement);
      window.removeEventListener("scroll", updatePlacement, true);
    };
  }, [buttonRef]);

  return (
    <div
      ref={menuRef}
      popover="manual"
      className={`fixed inset-auto z-50 m-0 overflow-y-auto rounded-md border border-slate-700 bg-slate-900 text-sm text-slate-100 shadow-lg ${className}`}
    >
      {children}
    </div>
  );
}

export function WalletConnectSummary() {
  const noticeId = useId();
  const mainnet =
    DINGO_NETWORK.id === "mainnet" || DINGO_NETWORK.id === "prime-mainnet";
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const status = useWalletStore((state) => state.status);
  const walletName = useWalletStore((state) => state.walletName);
  const changeAddress = useWalletStore((state) => state.changeAddress);
  const error = useWalletStore((state) => state.error);
  const listAvailableWallets = useWalletStore(
    (state) => state.listAvailableWallets,
  );
  const connect = useWalletStore((state) => state.connect);
  const disconnect = useWalletStore((state) => state.disconnect);

  useEffect(() => {
    if (!open) return;
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  if (status === "connected") {
    return (
      <div ref={containerRef} className="relative">
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((value) => !value)}
          className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 hover:border-slate-500"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          {walletName}
          <span className="text-slate-400" title={changeAddress ?? undefined}>
            {changeAddress ? shortenHash(changeAddress, 6) : "Connected"}
          </span>
        </button>
        {open && (
          <WalletMenu buttonRef={buttonRef} className="w-64 p-3">
            <p className="text-slate-400">Change address</p>
            <p className="mt-1 break-all text-slate-200">
              {changeAddress && (
                <HashLink kind="address" id={changeAddress} full />
              )}
            </p>
            <button
              type="button"
              onClick={() => {
                disconnect();
                setOpen(false);
              }}
              className="mt-3 w-full rounded-md border border-slate-700 px-2 py-1 text-left text-red-300 hover:bg-red-950"
            >
              Disconnect
            </button>
          </WalletMenu>
        )}
      </div>
    );
  }

  const availableWallets = listAvailableWallets();

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        disabled={status === "connecting"}
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 hover:border-slate-500 disabled:opacity-50"
      >
        {status === "connecting" ? "Connecting…" : "Connect wallet"}
      </button>
      {open && status !== "connecting" && (
        <WalletMenu
          buttonRef={buttonRef}
          className={`p-2 ${mainnet ? "w-80 max-w-[calc(100vw-2rem)]" : "w-56"}`}
        >
          {mainnet && (
            <div id={noticeId} role="note" className="mb-2 rounded-md border border-amber-500/50 bg-amber-950/40 p-3 text-amber-100">
              <strong className="block">Real funds on {DINGO_NETWORK.label}</strong>
              <p className="mt-1">{DINGO_NETWORK.label} uses real {nativeTicker()} and tokens. Transactions can result in loss of funds. Use at your own risk. Protocol integrations do not imply endorsement by Blink Labs or by the protocol’s developers. This demo does not provide financial advice.</p>
            </div>
          )}
          {availableWallets.length === 0 && (
            <p className="px-2 py-2 text-slate-500">
              No CIP-30 wallets detected.
            </p>
          )}
          {availableWallets.map((wallet) => (
            <button
              key={wallet.name}
              type="button"
              aria-describedby={mainnet ? noticeId : undefined}
              onClick={() => {
                void connect(wallet.name);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded px-2 py-2 text-left text-slate-100 hover:bg-slate-800"
            >
              {wallet.icon && (
                <img src={wallet.icon} alt="" className="h-4 w-4" />
              )}
              {wallet.name}
            </button>
          ))}
        </WalletMenu>
      )}
      {status === "connecting" && (
        <button
          type="button"
          aria-label="Cancel wallet connection"
          title="Cancel connection"
          className="ml-2 p-2 text-slate-400"
          onClick={() => {
            disconnect();
            setOpen(false);
          }}
        >
          ×
        </button>
      )}
      {error && (
        <div
          className="mt-2 flex max-w-sm items-start gap-2 text-xs text-red-400"
          role="alert"
        >
          <p>{error}</p>
          <button
            type="button"
            aria-label="Disconnect wallet"
            title="Dismiss wallet connection"
            className="shrink-0 rounded border border-slate-700 px-2 py-1 text-slate-300"
            onClick={() => {
              disconnect();
              setOpen(false);
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
