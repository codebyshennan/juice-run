import postgres from "postgres";
import { readFile } from "node:fs/promises";
if (!process.env.DATABASE_URL) throw Error("DATABASE_URL required");
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false });
try {
  const schema = await readFile(
    new URL("./schema.sql", import.meta.url),
    "utf8",
  );
  await sql.begin(async (q) => {
    await q.unsafe(schema).simple();
  });
} finally {
  await sql.end();
}
