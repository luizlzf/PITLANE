
import { query } from './database.js';

export async function initDatabase() {
    await query(`
        CREATE TABLE IF NOT EXISTS formula1_guild_config (
            guild_id VARCHAR(20) PRIMARY KEY,
            news_channel_id VARCHAR(20),
            calendar_channel_id VARCHAR(20),
            standings_channel_id VARCHAR(20),
            results_channel_id VARCHAR(20),
            broadcasts_channel_id VARCHAR(20),
            circuits_channel_id VARCHAR(20),
            calendar_message_id VARCHAR(20),
            calendar_message_ids JSONB DEFAULT '[]'::jsonb,
            enabled BOOLEAN DEFAULT TRUE,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await query(`
        ALTER TABLE formula1_guild_config
        ADD COLUMN IF NOT EXISTS calendar_message_id VARCHAR(20);
    `);

    await query(`
        ALTER TABLE formula1_guild_config
        ADD COLUMN IF NOT EXISTS calendar_message_ids JSONB DEFAULT '[]'::jsonb;
    `);

    console.log('[PITLANE F1] Banco de dados preparado.');
}
