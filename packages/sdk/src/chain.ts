import { Account, Address, contract, Keypair, nativeToScVal, Operation, rpc, scValToNative, SorobanDataBuilder, TransactionBuilder, type xdr } from "@stellar/stellar-sdk";
import { EbbError, explain, RefusedLate } from "./errors.ts";
import specs from "./specs.json" with { type: "json" };

/** Whoever approves a transaction: a wallet, or a key held here. */
export type Signer = {
  address: string;
  /** Takes and returns a transaction as base64 XDR. */
  sign: (tx: string) => Promise<string>;
  /** Signs without asking anybody, so a transaction that came too late can simply be made again. */
  silent?: boolean;
};

export type Network = { rpcUrl: string; passphrase: string };
export type Sent<T> = { hash: string; at: number; value: T };

const interfaces = {
  book: new contract.Spec(specs.book),
  guard: new contract.Spec(specs.guard),
  issuer: new contract.Spec(specs.issuer),
  funds: new contract.Spec(specs.funds),
  leaky: new contract.Spec(specs.leaky),
  desk: new contract.Spec(specs.desk),
  lend: new contract.Spec(specs.lend),
};
export type ContractName = keyof typeof interfaces;
export const spec = (name: ContractName) => interfaces[name];

/** An account that only has to exist on paper, for reads. */
const NOBODY = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
/** The most we offer for a place in the next ledger: 0.05 XLM. The network only takes what the others pay, usually far less. */
const PRIORITY_FEE = "500000";
const VALID_SECONDS = 90;
const TRIES = 5;

export function keySigner(secret: string, passphrase: string): Signer {
  const key = Keypair.fromSecret(secret);
  return {
    address: key.publicKey(),
    silent: true,
    sign: async (tx) => {
      const parsed = TransactionBuilder.fromXDR(tx, passphrase);
      parsed.sign(key);
      return parsed.toXDR();
    },
  };
}

/** A new test account's secret key. */
export const newSecret = () => Keypair.random().secret();

/** The public test network turns questions away when too many people ask at once. Asking again is safe. */
async function patiently<T>(ask: () => Promise<T>): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      return await ask();
    } catch (e) {
      const { code, message, response } = (e ?? {}) as { code?: unknown; message?: string; response?: { status?: number } };
      const crowded = code === -32004 || response?.status === 429 || response?.status === 503 || /queue full|retry later/i.test(message ?? "");
      if (!crowded || tries === TRIES) throw e;
      await new Promise((r) => setTimeout(r, 400 * 2 ** tries * (0.5 + Math.random() / 2)));
    }
  }
}

export class Chain {
  readonly server: rpc.Server;
  readonly network: Network;

  constructor(network: Network) {
    this.network = network;
    this.server = new rpc.Server(network.rpcUrl);
  }

  /** A call to one of our contracts. */
  call(name: ContractName, id: string, method: string, args: object = {}) {
    return Operation.invokeContractFunction({ contract: id, function: method, args: spec(name).funcArgsToScVals(method, args) });
  }

  /** A call to a token, which has no interface file of ours. */
  tokenCall(id: string, method: string, ...args: (string | bigint | boolean)[]) {
    const values = args.map((a) => (typeof a === "string" ? new Address(a).toScVal() : typeof a === "bigint" ? nativeToScVal(a, { type: "i128" }) : nativeToScVal(a)));
    return Operation.invokeContractFunction({ contract: id, function: method, args: values });
  }

  private build(source: Account, op: xdr.Operation) {
    return new TransactionBuilder(source, { fee: PRIORITY_FEE, networkPassphrase: this.network.passphrase }).addOperation(op).setTimeout(VALID_SECONDS).build();
  }

  /** Runs a call without sending it, as if `from` had. Throws an EbbError if it would be refused. */
  async simulate(op: xdr.Operation, from = NOBODY): Promise<xdr.ScVal> {
    const sim = await patiently(() => this.server.simulateTransaction(this.build(new Account(from, "0"), op)));
    if (rpc.Api.isSimulationError(sim)) throw explain(sim.error);
    if (!sim.result) throw new EbbError("The network gave no answer.", "no result");
    return sim.result.retval;
  }

  async read<T>(name: ContractName, id: string, method: string, args: object = {}, from?: string): Promise<T> {
    const value = await this.simulate(this.call(name, id, method, args), from);
    return unwrap<T>(spec(name).funcResToNative(method, value));
  }

  /** Null when the account was never set up for this token. */
  async holding(token: string, who: string): Promise<bigint | null> {
    try {
      return scValToNative(await this.simulate(this.tokenCall(token, "balance", who)));
    } catch (e) {
      if (e instanceof EbbError) return null;
      throw e;
    }
  }

  balance = async (token: string, who: string) => (await this.holding(token, who)) ?? 0n;

  allowance = async (token: string, owner: string, spender: string): Promise<bigint> => scValToNative(await this.simulate(this.tokenCall(token, "allowance", owner, spender)));

  async exists(address: string) {
    try {
      await this.server.getAccount(address);
      return true;
    } catch (e) {
      if (/not found/i.test(String(e))) return false;
      throw e;
    }
  }

  /** Checks, signs, sends, and waits until the network has settled it. */
  async send(op: xdr.Operation, signer: Signer): Promise<Sent<xdr.ScVal | undefined>> {
    for (let tries = signer.silent ? TRIES : 1; ; tries--) {
      try {
        return await this.sendOnce(op, signer);
      } catch (e) {
        // The line can change between the check and the settlement. The next check then says what is possible now.
        if (!(e instanceof RefusedLate) || tries <= 1) throw e;
      }
    }
  }

  private async sendOnce(op: xdr.Operation, signer: Signer): Promise<Sent<xdr.ScVal | undefined>> {
    const tx = this.build(await this.server.getAccount(signer.address), op);
    let ready = tx;
    if (op.body.type === "invokeHostFunction") {
      const sim = await patiently(() => this.server.simulateTransaction(tx));
      if (rpc.Api.isSimulationError(sim)) throw explain(sim.error);
      ready = rpc.assembleTransaction(tx, { ...sim, transactionData: withRoom(sim.transactionData) }).build();
    }
    const signed = await signer.sign(ready.toXDR());
    // Some wallets only know the main network. Their signature would be worthless here.
    const back = TransactionBuilder.fromXDR(signed, this.network.passphrase);
    const key = Keypair.fromPublicKey(signer.address);
    if (!back.signatures.some((s) => key.verify(back.hash(), s.signature))) {
      throw new EbbError("The wallet signed for another account or network. Switch it to the Stellar test network and try again.", "wrong signature");
    }
    return this.submit(signed);
  }

  async submit(signed: string): Promise<Sent<xdr.ScVal | undefined>> {
    const tx = TransactionBuilder.fromXDR(signed, this.network.passphrase);
    let sent = await this.server.sendTransaction(tx);
    for (let i = 0; sent.status === "TRY_AGAIN_LATER" && i < 5; i++) {
      await new Promise((r) => setTimeout(r, 2_000));
      sent = await this.server.sendTransaction(tx);
    }
    if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
      throw new EbbError("The network did not take the transaction. Nothing was moved. Try again.", JSON.stringify(sent.errorResult ?? sent.status));
    }
    const done = await this.server.pollTransaction(sent.hash, { attempts: 60, sleepStrategy: () => 1_000 });
    if (done.status === "SUCCESS") return { hash: sent.hash, at: done.createdAt * 1000, value: done.returnValue };
    if (done.status === "FAILED") throw new RefusedLate(sent.hash, done.diagnosticEventsXdr ?? []);
    throw new EbbError("The network has not answered yet. Check your activity before you try again.", sent.hash);
  }
}

/** The line can grow between the check and the settlement. The check's exact limits would then be too tight. */
function withRoom(checked: SorobanDataBuilder): SorobanDataBuilder {
  const { resources, resourceFee } = checked.build();
  return new SorobanDataBuilder(checked.build())
    .setResources(Math.ceil(resources.instructions * 1.25) + 5_000_000, resources.diskReadBytes + 4_096, resources.writeBytes + 4_096)
    .setResourceFee((resourceFee * 3n) / 2n + 100_000n);
}

/** Contract functions that can fail answer with a wrapper around the value. */
function unwrap<T>(result: unknown): T {
  return result && typeof result === "object" && "unwrap" in result ? (result as { unwrap(): T }).unwrap() : (result as T);
}
