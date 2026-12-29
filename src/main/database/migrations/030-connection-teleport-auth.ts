import type { SqliteDatabase } from '../connection'
import type { Migration } from '../migrate'

/** SSO connector of a Teleport connection; NULL = found on the bastion (BUG-009). */
export const migration030ConnectionTeleportAuth: Migration = {
  version: 30,
  name: '030-connection-teleport-auth',
  up(db: SqliteDatabase): void {
    db.exec(`ALTER TABLE connections ADD COLUMN teleport_auth TEXT;`)
  }
}
