import { DEFAULT_APP_SETTINGS, type AppSettings } from '@shared/types/library';
import { runInTransaction, type RewindDatabase } from '../connection';

interface RawSettingRow {
  setting_key: string;
  setting_value: string;
}

export class SettingsRepository {
  constructor(private readonly db: RewindDatabase) {}

  public getAll(): AppSettings {
    const rows = this.db
      .prepare('SELECT setting_key, setting_value FROM settings')
      .all() as unknown as RawSettingRow[];

    const result: AppSettings = { ...DEFAULT_APP_SETTINGS };
    const record = result as unknown as Record<string, unknown>;

    for (const row of rows) {
      if (!(row.setting_key in DEFAULT_APP_SETTINGS)) continue;
      try {
        record[row.setting_key] = JSON.parse(row.setting_value);
      } catch {
        // Ignore malformed setting value and keep default.
      }
    }

    return result;
  }

  public setMany(partial: Partial<AppSettings>): AppSettings {
    runInTransaction(this.db, () => {
      const stmt = this.db.prepare(
        `INSERT INTO settings (setting_key, setting_value)
         VALUES (?, ?)
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value`,
      );

      for (const [key, value] of Object.entries(partial)) {
        if (value !== undefined && key in DEFAULT_APP_SETTINGS) {
          stmt.run(key, JSON.stringify(value));
        }
      }
    });

    return this.getAll();
  }
}
