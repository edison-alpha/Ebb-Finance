import { DatabaseSync } from "node:sqlite";
import type { EbbEvent } from "@ebb/sdk";

/** Every event Ebb ever saw. The network itself forgets them after about 7 days. */
export class Store {
  private readonly db: DatabaseSync;

  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS events (book TEXT NOT NULL, id TEXT NOT NULL, tx TEXT NOT NULL, at INTEGER NOT NULL, name TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (book, id));
      CREATE INDEX IF NOT EXISTS by_tx ON events (book, tx);
      CREATE TABLE IF NOT EXISTS progress (book TEXT PRIMARY KEY, cursor TEXT NOT NULL);
    `);
  }

  cursor(book: string): string | undefined {
    return this.db.prepare("SELECT cursor FROM progress WHERE book = ?").get(book)?.cursor as string | undefined;
  }

  /** Events and the place they were read up to are saved together, so a crash never leaves a gap. */
  add(book: string, events: EbbEvent[], cursor: string) {
    const insert = this.db.prepare("INSERT OR IGNORE INTO events VALUES (?, ?, ?, ?, ?, ?)");
    this.db.exec("BEGIN");
    try {
      for (const e of events) insert.run(book, e.id, e.tx, e.at, e.name, JSON.stringify(e.data));
      this.db.prepare("INSERT INTO progress VALUES (?, ?) ON CONFLICT (book) DO UPDATE SET cursor = excluded.cursor").run(book, cursor);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  /** In the order they happened. With `account`, only transactions that account took part in. */
  events(book: string, account?: string): EbbEvent[] {
    const rows = account
      ? this.db.prepare("SELECT * FROM events WHERE book = ? AND tx IN (SELECT tx FROM events WHERE book = ? AND instr(data, ?) > 0) ORDER BY id").all(book, book, account)
      : this.db.prepare("SELECT * FROM events WHERE book = ? ORDER BY id").all(book);
    return rows.map((r) => ({ id: r.id as string, tx: r.tx as string, at: r.at as number, name: r.name as string, data: JSON.parse(r.data as string) }));
  }

  close = () => this.db.close();
}
