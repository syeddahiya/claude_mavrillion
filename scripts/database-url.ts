/** Read DATABASE_URL and say which database is about to be written to (never the password). */
export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Put it in .env.local (see .env.example).");
    process.exit(1);
  }
  const { username, hostname, port, pathname } = new URL(url);
  console.log(`Database: ${username}@${hostname}:${port || 5432}${pathname}`);
  return url;
}
