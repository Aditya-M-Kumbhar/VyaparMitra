import { existsSync } from "node:fs";
import { mongoStore, sqliteStore, tables } from "./database.mjs";

const file = process.argv[2];
if (!file || !existsSync(file) || !process.env.MONGODB_URI) {
  console.error(
    "Set MONGODB_URI, then run npm run migrate:sqlite -- <existing-sqlite-file>.",
  );
  process.exit(1);
}

const source = sqliteStore(file, { readOnly: true });
let target;
try {
  target = await mongoStore(process.env.MONGODB_URI);
  const backup = [];
  for (const table of tables) backup.push([table, await source.all(table)]);
  await target.atomic(async () => {
    for (const [table, rows] of backup) {
      if (await target.one(table, {}))
        throw Error("The destination must be empty.");
      for (const row of rows) await target.insert(table, row);
    }
  });
  for (const [table, rows] of backup) console.log(table + ": " + rows.length);
} catch (error) {
  console.error(
    error.message === "The destination must be empty."
      ? error.message
      : "Migration failed. Check the source schema and MongoDB connection.",
  );
  process.exitCode = 1;
} finally {
  source.close();
  await target?.close();
}
