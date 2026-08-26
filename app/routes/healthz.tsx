/**
 * Health check for Railway.
 *
 * Reports database reachability but always returns 200 while the process is
 * alive: a database blip should not make Railway kill and restart a container
 * that is otherwise serving traffic. The body carries the detail.
 */

import db from "../db.server";

export const loader = async () => {
  let database: "ok" | "unreachable" = "ok";

  try {
    await db.$queryRaw`SELECT 1`;
  } catch {
    database = "unreachable";
  }

  return Response.json(
    {
      status: "ok",
      database,
      timestamp: new Date().toISOString(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
};
