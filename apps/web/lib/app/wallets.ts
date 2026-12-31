import { EbbError, type Signer } from "@ebb/sdk";

export type Wallet = { name: string; address: string };

export type Connector = {
  name: string;
  logo: string;
  /** Where to get the extension. Without one, the wallet opens in its own window and needs no install. */
  install?: string;
  installed?: () => Promise<boolean>;
  address: () => Promise<string>;
  /** Shows a transaction to the owner and gives it back signed. */
  sign: (tx: string, address: string, passphrase: string) => Promise<string>;
  /** Takes back the access this site was given. The wallets that open their own window ask again every time, so they have none to take back. */
  forget?: () => Promise<unknown>;
};

// Loaded when the dialog asks for them, since they need a browser.
const varial = () => import("@stellar/varial-sdk");
const lobstr = () => import("@lobstrco/signer-extension-api");

async function withXbull<T>(ask: (bridge: import("@creit.tech/xbull-wallet-connect").xBullWalletConnect) => Promise<T>) {
  const { xBullWalletConnect } = await import("@creit.tech/xbull-wallet-connect");
  const bridge = new xBullWalletConnect();
  try {
    return await ask(bridge);
  } finally {
    bridge.closeConnections();
  }
}

// Albedo never answers when its window is blocked or closed, and it keeps that window to itself.
// It opens the window synchronously, so window.open is only swapped for the length of the call.
function catchPopup<T>(ask: () => T) {
  const open = window.open;
  let popup: Window | null = null;
  window.open = (...args) => (popup = open.apply(window, args));
  try {
    const asked = ask();
    return { asked, popup: popup as Window | null };
  } finally {
    window.open = open;
  }
}

function closed(popup: Window | null) {
  return new Promise<never>((_, reject) => {
    if (!popup) return reject(new Error("window blocked"));
    const timer = setInterval(() => {
      if (!popup.closed) return;
      clearInterval(timer);
      // An answer sent just before closing still gets to arrive first.
      setTimeout(() => reject(new Error("window closed")), 300);
    }, 400);
  });
}

export const connectors: Connector[] = [
  {
    name: "Varial",
    logo: "/icons/wallets/varial.png",
    install: "https://varialwallet.com/",
    installed: async () => !!(await (await varial()).isConnected()).isConnected,
    address: async () => {
      const { address, error } = await (await varial()).requestAccess();
      if (error) throw error;
      return address;
    },
    sign: async (tx, address, networkPassphrase) => {
      const { signedTxXdr, error } = await (await varial()).signTransaction(tx, { networkPassphrase, address });
      if (error) throw error;
      return signedTxXdr;
    },
    forget: async () => (await varial()).disconnect(),
  },
  {
    name: "xBull",
    logo: "/icons/wallets/xbull.png",
    address: () => withXbull((bridge) => bridge.connect({ canRequestPublicKey: true, canRequestSign: true })),
    sign: (xdr, publicKey, network) => withXbull((bridge) => bridge.sign({ xdr, publicKey, network })),
  },
  {
    name: "Albedo",
    logo: "/icons/wallets/albedo.png",
    address: async () => {
      const albedo = (await import("@albedo-link/intent")).default;
      const { asked, popup } = catchPopup(() => albedo.publicKey({}));
      return (await Promise.race([asked, closed(popup)])).pubkey;
    },
    sign: async (xdr, pubkey) => {
      const albedo = (await import("@albedo-link/intent")).default;
      const { asked, popup } = catchPopup(() => albedo.tx({ xdr, pubkey, network: "testnet" }));
      return (await Promise.race([asked, closed(popup)])).signed_envelope_xdr;
    },
  },
  {
    name: "LOBSTR",
    logo: "/icons/wallets/lobstr.png",
    install: "https://lobstr.co/signer-extension/",
    installed: async () => (await lobstr()).isConnected(),
    address: async () => (await lobstr()).getPublicKey(),
    sign: async (tx) => (await lobstr()).signTransaction(tx),
    // LOBSTR has no call for this. What it leaves in the page is this reference, and it cannot sign without it.
    forget: async () => sessionStorage.removeItem("LOBSTR_WALLET_REF"),
  },
];

/** Asks a wallet for its address, and refuses anything that is not a Stellar account. */
export async function askAddress(connector: Connector): Promise<Wallet> {
  const address = await connector.address();
  if (!/^G[A-Z2-7]{55}$/.test(address)) throw new Error("not a Stellar address");
  return { name: connector.name, address };
}

/** Ends the connection on the wallet's side too. The page lets go of it either way. */
export const letGo = (wallet: Wallet) => void connectors.find((c) => c.name === wallet.name)?.forget?.().catch(() => {});

export const walletSigner = (wallet: Wallet, passphrase: string): Signer => ({
  address: wallet.address,
  sign: async (tx) => {
    try {
      return await connectors.find((c) => c.name === wallet.name)!.sign(tx, wallet.address, passphrase);
    } catch (e) {
      throw new EbbError(`${wallet.name} did not sign, so nothing was moved. If no window opened, allow pop-ups for this page and try again.`, String(e));
    }
  },
});

export const shortAddress = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
