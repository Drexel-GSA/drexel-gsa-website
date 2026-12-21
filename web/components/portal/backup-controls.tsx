"use client";
import { Panel } from "./ui";

const workflow="https://github.com/Drexel-GSA/drexel-gsa-website/actions/workflows/gsa-backup.yml";
const guide="https://github.com/Drexel-GSA/drexel-gsa-website/blob/main/docs/BACKUP_AND_RECOVERY.md";
const linkClass="inline-flex min-h-11 items-center rounded-lg border border-drexel-navy px-3 py-2 text-sm font-semibold text-drexel-navy underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
export function BackupControls(){
  return <Panel title="Encrypted backups & recovery">
    <p className="text-sm text-slate-700">Backblaze B2 · private backup storage. After setup, the workflow encrypts data before uploading and verifies each downloaded ciphertext.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <h3 className="font-semibold text-drexel-navy">Sanity content and assets</h3><p className="text-sm text-slate-600">Scheduled weekly · published content, drafts, images and files.</p>
      </div>
      <div className="rounded-lg border border-slate-200 bg-white p-3">
        <h3 className="font-semibold text-drexel-navy">Cloudflare D1 database</h3><p className="text-sm text-slate-600">Scheduled daily · validated against an isolated SQLite database.</p>
      </div>
    </div>
    <p className="mt-3 text-sm text-slate-700">Backup health and pending jobs are shown in GitHub Actions. The portal does not have a GitHub token and never reports an unverified backup as successful.</p>
    <div className="mt-4 flex flex-wrap gap-3">
      <a className={linkClass+" !bg-drexel-navy !text-white"} href={workflow} target="_blank" rel="noreferrer">Run backup / view status (GitHub)</a>
      <a className={linkClass} href="https://secure.backblaze.com/b2_buckets.htm" target="_blank" rel="noreferrer">Manage B2 bucket</a>
      <a className={linkClass} href={guide} target="_blank" rel="noreferrer">Recovery guide</a>
    </div>
    <p className="mt-3 text-xs text-slate-600">GitHub authorization is required. Never import an archive into production during testing; use isolated recovery environments. D1 exports may briefly affect availability.</p>
  </Panel>;
}
