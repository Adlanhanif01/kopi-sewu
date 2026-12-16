import { EventEmitter } from "node:events";
import { test } from "node:test";
import assert from "node:assert/strict";
import { setPool, withTransaction } from "../src/db/pool.js";

test("a checked-out PostgreSQL connection reset is handled and discarded", async () => {
  const reset = Object.assign(new Error("read ECONNRESET"), {
    code: "ECONNRESET",
  });
  class Client extends EventEmitter {
    async query(statement) {
      if (statement === "BEGIN") {
        this.emit("error", reset);
        throw reset;
      }
      return { rows: [] };
    }

    release(error) {
      this.releaseError = error;
    }
  }
  const client = new Client();
  const pool = new EventEmitter();
  pool.connect = async () => client;
  setPool(pool);
  pool.emit("connect", client);

  await assert.rejects(withTransaction(async () => {}), {
    code: "ECONNRESET",
  });
  assert.equal(client.releaseError, reset);
});
