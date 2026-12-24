import type { D1Database } from "../types.ts";

/** The two batch entry points (manual and scheduled) share a durable lock.
 * A crash leaves a lock for operator review, rather than blindly replaying writes. */
export async function withNotionLock<T>(db:D1Database,kind:"calendar"|"docs"|"finance",work:()=>Promise<T>):Promise<T|null>{
  const key=kind+"_batch_lock";
  const token=crypto.randomUUID();
  const claimed=await db.prepare("INSERT OR IGNORE INTO notion_sync(key,value) VALUES(?1,?2)").bind(key,token).run();
  if(!claimed.meta.changes) return null;
  try{return await work();}
  finally{await db.prepare("DELETE FROM notion_sync WHERE key=?1 AND value=?2").bind(key,token).run();}
}
