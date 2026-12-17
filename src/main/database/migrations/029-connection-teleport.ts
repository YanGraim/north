import type { SqliteDatabase } from '../connection'
import type { Migration } from '../migrate'

/** Teleport proxy of an SSH connection signed in through `tsh` (IDEIA-028). */
export const migration029ConnectionTeleport: Migration = {
  version: 29,
  name: '029-connection-teleport',
  up(db: SqliteDatabase): void {
    db.exec(`ALTER TABLE connections ADD COLUMN teleport_proxy TEXT;`)
  }
}
