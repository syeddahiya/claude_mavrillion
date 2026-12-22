import postgres from "postgres";

export type Sql = postgres.Sql;

/**
 * One connection setup for the scripts and (from the next milestone) the server.
 * `prepare: false` is required by Supabase's transaction pooler.
 */
export function connect(url: string, options: postgres.Options<{}> = {}): Sql {
  const local = ["localhost", "127.0.0.1", "[::1]", ""].includes(new URL(url).hostname);
  return postgres(url, {
    prepare: false,
    ssl: local ? false : "require",
    onnotice: () => {},
    ...options,
  });
}
