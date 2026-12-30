// Every wallet here only tells Ebb its public address. Nothing is signed, because no contract is deployed yet.
export type Wallet = { name: string; address: string };

export type Connector = {
  name: string;
  logo: string;
  /** Where to get the extension. Without one, the wallet opens in its own window and needs no install. */
  install?: string;
  installed?: () => Promise<boolean>;
  address: () => Promise<string>;
};

// Loaded when the dialog asks for them, since they need a browser.
const varial = () => import("@stellar/varial-sdk");
const lobstr = () => import("@lobstrco/signer-extension-api");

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
  },
  {
    name: "xBull",
    logo: "/icons/wallets/xbull.png",
    address: async () => {
      const { xBullWalletConnect } = await import("@creit.tech/xbull-wallet-connect");
      const bridge = new xBullWalletConnect();
      try {
        return await bridge.connect({ canRequestPublicKey: true, canRequestSign: false });
      } finally {
        bridge.closeConnections();
      }
    },
  },
  {
    name: "Albedo",
    logo: "/icons/wallets/albedo.png",
    address: async () => {
      const albedo = (await import("@albedo-link/intent")).default;
      const { asked, popup } = catchPopup(() => albedo.publicKey({}));
      return (await Promise.race([asked, closed(popup)])).pubkey;
    },
  },
  {
    name: "LOBSTR",
    logo: "/icons/wallets/lobstr.png",
    install: "https://lobstr.co/signer-extension/",
    installed: async () => (await lobstr()).isConnected(),
    address: async () => (await lobstr()).getPublicKey(),
  },
];

/** Asks a wallet for its address, and refuses anything that is not a Stellar account. */
export async function askAddress(connector: Connector): Promise<Wallet> {
  const address = await connector.address();
  if (!/^G[A-Z2-7]{55}$/.test(address)) throw new Error("not a Stellar address");
  return { name: connector.name, address };
}

export const shortAddress = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
