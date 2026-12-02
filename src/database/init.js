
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

    // Temporadas de campeonatos
    await query(`
        CREATE TABLE IF NOT EXISTS championship_seasons (
            id BIGSERIAL PRIMARY KEY,
            guild_id VARCHAR(20) NOT NULL,
            name VARCHAR(100) NOT NULL,
            year INTEGER NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'active',
            created_by VARCHAR(20) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            finished_at TIMESTAMP,
            UNIQUE (guild_id, name, year)
        );
    `);

    // Campeonatos solo ou em equipe
    await query(`
        CREATE TABLE IF NOT EXISTS championships (
            id BIGSERIAL PRIMARY KEY,
            season_id BIGINT NOT NULL
                REFERENCES championship_seasons(id) ON DELETE CASCADE,
            guild_id VARCHAR(20) NOT NULL,
            name VARCHAR(100) NOT NULL,
            championship_type VARCHAR(10) NOT NULL
                CHECK (championship_type IN ('solo', 'team')),
            status VARCHAR(20) NOT NULL DEFAULT 'active',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // Pilotos inscritos
    await query(`
        CREATE TABLE IF NOT EXISTS championship_drivers (
            id BIGSERIAL PRIMARY KEY,
            championship_id BIGINT NOT NULL
                REFERENCES championships(id) ON DELETE CASCADE,
            guild_id VARCHAR(20) NOT NULL,
            user_id VARCHAR(20) NOT NULL,
            display_name VARCHAR(100),
            registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (championship_id, user_id)
        );
    `);

    // Equipes dos campeonatos
    await query(`
        CREATE TABLE IF NOT EXISTS championship_teams (
            id BIGSERIAL PRIMARY KEY,
            championship_id BIGINT NOT NULL
                REFERENCES championships(id) ON DELETE CASCADE,
            name VARCHAR(100) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (championship_id, name)
        );
    `);

    // Associação entre pilotos e equipes
    await query(`
        CREATE TABLE IF NOT EXISTS championship_team_drivers (
            id BIGSERIAL PRIMARY KEY,
            team_id BIGINT NOT NULL
                REFERENCES championship_teams(id) ON DELETE CASCADE,
            driver_id BIGINT NOT NULL
                REFERENCES championship_drivers(id) ON DELETE CASCADE,
            UNIQUE (team_id, driver_id),
            UNIQUE (driver_id)
        );
    `);

    // Pontuação personalizada por posição
    await query(`
        CREATE TABLE IF NOT EXISTS championship_points (
            id BIGSERIAL PRIMARY KEY,
            championship_id BIGINT NOT NULL
                REFERENCES championships(id) ON DELETE CASCADE,
            position INTEGER NOT NULL CHECK (position > 0),
            points NUMERIC(8,2) NOT NULL DEFAULT 0,
            UNIQUE (championship_id, position)
        );
    `);

    // Etapas dos campeonatos
    await query(`
        CREATE TABLE IF NOT EXISTS championship_rounds (
            id BIGSERIAL PRIMARY KEY,
            championship_id BIGINT NOT NULL
                REFERENCES championships(id) ON DELETE CASCADE,
            round_number INTEGER NOT NULL CHECK (round_number > 0),
            name VARCHAR(100) NOT NULL,
            description TEXT,
            scheduled_at TIMESTAMP,
            status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
            created_by VARCHAR(20) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            finished_at TIMESTAMP,
            UNIQUE (championship_id, round_number)
        );
    `);

    // Resultados individuais de cada piloto em cada etapa
    await query(`
        CREATE TABLE IF NOT EXISTS championship_results (
            id BIGSERIAL PRIMARY KEY,
            round_id BIGINT NOT NULL
                REFERENCES championship_rounds(id) ON DELETE CASCADE,
            driver_id BIGINT NOT NULL
                REFERENCES championship_drivers(id) ON DELETE CASCADE,
            team_id BIGINT
                REFERENCES championship_teams(id) ON DELETE SET NULL,
            position INTEGER CHECK (position > 0),
            points NUMERIC(8,2) NOT NULL DEFAULT 0,
            present BOOLEAN NOT NULL DEFAULT FALSE,
            late BOOLEAN NOT NULL DEFAULT FALSE,
            observations TEXT,
            reward_role_id VARCHAR(20),
            reward_given BOOLEAN NOT NULL DEFAULT FALSE,
            registered_by VARCHAR(20) NOT NULL,
            registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE (round_id, driver_id)
        );
    `);

    // Eventos normais do servidor
    await query(`
        CREATE TABLE IF NOT EXISTS formula1_events (
            id BIGSERIAL PRIMARY KEY,
            guild_id VARCHAR(20) NOT NULL,
            name VARCHAR(100) NOT NULL,
            description TEXT,
            scheduled_at TIMESTAMP NOT NULL,
            channel_id VARCHAR(20),
            created_by VARCHAR(20) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    console.log('[PITLANE F1] Banco de dados preparado.');
}
