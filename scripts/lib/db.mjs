// Connecting to the Supabase Postgres database for the scripts in this folder: shows what is
// about to happen, asks for confirmation, then prompts for the database password (hidden).
// Same connection settings as apply-schema.mjs. Needs: npm install pg
import readline from "node:readline/promises";
import pg from "pg";

// Not secret (see apply-schema.mjs). Keep in sync with that file if the project changes.
export const PROJECT_REF = "djmphalanxapojkiuigf";
const DB_HOST = "aws-0-us-east-2.pooler.supabase.com";
const DB_USER = `postgres.${PROJECT_REF}`;

function promptHidden(question) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    stdout.write(question);
    stdin.setRawMode(true); // keeps the typed characters from being echoed
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";

    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.off("data", onData);
      stdout.write("\n");
    };

    const onData = (chunk) => {
      for (const c of chunk) {
        if (c === "\r" || c === "\n") {
          cleanup();
          return resolve(value);
        }
        if (c === "\u0003") {
          cleanup();
          return reject(new Error("Cancelled"));
        }
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };

    stdin.on("data", onData);
  });
}

// `action` finishes the sentence "This will ... the database". Returns a connected pg client;
// the caller must call client.end().
export async function connect(action) {
  if (!process.stdin.isTTY) {
    throw new Error("Run this from an interactive terminal so it can ask for confirmation and the password.");
  }

  console.log(`This will ${action} the database of Supabase project ${PROJECT_REF}.`);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question("Continue? (y/N) ")).trim().toLowerCase();
  rl.close();
  if (answer !== "y" && answer !== "yes") throw new Error("Cancelled");

  const password = await promptHidden("Database password (input hidden): ");
  if (!password) throw new Error("Empty password.");

  const client = new pg.Client({
    host: DB_HOST,
    port: 5432,
    user: DB_USER,
    password,
    database: "postgres",
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}
