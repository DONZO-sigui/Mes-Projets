import { beforeEach, describe, expect, it, vi } from "vitest";

interface PendingObject {
  id: number;
  storage_key: string;
  attempt_count: number;
  max_attempts: number;
}

const database = vi.hoisted(() => ({
  query: vi.fn(),
  connect: vi.fn(),
  transactionQuery: vi.fn(),
  release: vi.fn(),
  pending: [] as PendingObject[],
  staged: [] as PendingObject[],
  nextId: 1,
}));
const objectStorage = vi.hoisted(() => ({
  deleteStoredObjects: vi.fn(),
}));

vi.mock("../src/db/pool.js", () => ({
  pool: {
    query: database.query,
    connect: database.connect,
    end: vi.fn(),
  },
}));
vi.mock("../src/storage/object-storage.js", () => objectStorage);

const { inTransaction } = await import("../src/db/transaction.js");
const { enqueueObjectDeletions } = await import("../src/db/object-deletion-outbox.js");
const { processPendingObjectDeletions } = await import("../src/storage/object-deletion-worker.js");

describe("outbox de suppression des objets", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.pending.length = 0;
    database.staged.length = 0;
    database.nextId = 1;
    objectStorage.deleteStoredObjects.mockResolvedValue(undefined);
    database.transactionQuery.mockImplementation(async (sql: string, values: unknown[] = []) => {
      if (sql === "BEGIN") {
        database.staged.length = 0;
        return { rows: [] };
      }
      if (sql === "COMMIT") {
        database.pending.push(...database.staged);
        database.staged.length = 0;
        return { rows: [] };
      }
      if (sql === "ROLLBACK") {
        database.staged.length = 0;
        return { rows: [] };
      }
      if (sql.includes("INSERT INTO object_deletion_outbox")) {
        database.staged.push({
          id: database.nextId++,
          storage_key: String(values[0]),
          attempt_count: 0,
          max_attempts: 5,
        });
        return { rows: [] };
      }
      return { rows: [] };
    });
    database.connect.mockResolvedValue({
      query: database.transactionQuery,
      release: database.release,
    });
    database.query.mockImplementation(async (sql: string, values: unknown[] = []) => {
      if (sql.includes("WITH candidates AS")) {
        const limit = Number(values[0]);
        const jobs = database.pending.slice(0, limit);
        for (const job of jobs) {
          job.attempt_count += 1;
        }
        return { rows: jobs.map((job) => ({ ...job })) };
      }
      if (sql.startsWith("DELETE FROM object_deletion_outbox")) {
        const id = Number(values[0]);
        database.pending = database.pending.filter((job) => job.id !== id);
      }
      return { rows: [] };
    });
  });

  it("n'efface aucun objet si la transaction qui le met en attente est annulée", async () => {
    await expect(inTransaction(async (client) => {
      await enqueueObjectDeletions(client, ["listings/abc/photo.webp"]);
      throw new Error("Échec simulé avant le commit");
    })).rejects.toThrow("Échec simulé avant le commit");

    await processPendingObjectDeletions();

    expect(database.pending).toHaveLength(0);
    expect(objectStorage.deleteStoredObjects).not.toHaveBeenCalled();
  });

  it("supprime les objets après le commit de la transaction", async () => {
    await inTransaction((client) =>
      enqueueObjectDeletions(client, ["listings/abc/photo.webp", "listings/abc/card.webp"]),
    );

    await processPendingObjectDeletions();

    expect(objectStorage.deleteStoredObjects).toHaveBeenCalledTimes(2);
    expect(database.pending).toHaveLength(0);
  });

  it("réessaie une suppression S3 échouée", async () => {
    await inTransaction((client) => enqueueObjectDeletions(client, ["listings/abc/photo.webp"]));
    const logError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    objectStorage.deleteStoredObjects
      .mockRejectedValueOnce(new Error("Panne S3 simulée"))
      .mockResolvedValueOnce(undefined);

    await processPendingObjectDeletions();
    expect(database.pending[0]?.attempt_count).toBe(1);

    await processPendingObjectDeletions();

    expect(objectStorage.deleteStoredObjects).toHaveBeenCalledTimes(2);
    expect(database.pending).toHaveLength(0);
    expect(logError).toHaveBeenCalledOnce();
    logError.mockRestore();
  });
});
