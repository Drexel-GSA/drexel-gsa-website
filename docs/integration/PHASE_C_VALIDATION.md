# Phase C — mobile and backup validation (December 22, 2026)
- Public homepage: live browser widths 360, 390, 768, 1440 CSS pixels (15px scrollbar); no document overflow, one H1 and main, no missing image alt attributes.
- Portal Access Control: 390, 768, 1440 widths passed overflow check. At 360 the notification control exceeded the content edge by 12px. Updated header flex sizing to allow search truncation and keep bell target intact. Retest after deployment; no database migrations.
- Public navigation/footer retained on public site; excluded from exported portal, checked with scripts/check-portal-chrome.mjs.
- Full automated browser accessibility scans remain pending because local Chromium is unavailable. Manual keyboard/screen-reader tests and other portal screens remain pending.
- Backup workflow run #7 completed successfully on main. The isolated synthetic backup self-test passed: Sanity fixture archive, SQLite restore, authenticated decryption, tamper rejection.
- Real offline recovery remains pending: decrypt production ciphertext on authorized recovery machine, inspect archive and restore D1 into a new local database, never production. See docs/BACKUP_AND_RECOVERY.md.
- Scheduled backup execution, actual B2 retention/caps and attachment coverage remain to verify. No changes made to live infrastructure.
