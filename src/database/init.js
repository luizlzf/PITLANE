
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

    await query(`
        CREATE TABLE IF NOT EXISTS formula1_circuit_data (
            circuit_key VARCHAR(100) NOT NULL,
            season INTEGER NOT NULL,
            circuit_name TEXT,
            length_km NUMERIC(7,3),
            corners INTEGER,
            race_laps INTEGER,
            record_time VARCHAR(30),
            record_driver VARCHAR(100),
            record_year INTEGER,
            source_url TEXT,
            fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (circuit_key, season)
        );
    `);

    console.log('[PITLANE F1] Banco de dados preparado.');
}
