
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
            discord_event_id VARCHAR(20),
            UNIQUE (championship_id, round_number)
        );
    `);

    await query(`
        ALTER TABLE championship_rounds
        ADD COLUMN IF NOT EXISTS discord_event_id VARCHAR(20);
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

    // Configuração do sistema de solicitações de inscrição
    await query(`
        CREATE TABLE IF NOT EXISTS championship_registration_config (
            guild_id VARCHAR(20) PRIMARY KEY,
            requests_channel_id VARCHAR(20),
            program_channel_id VARCHAR(20),
            message_id VARCHAR(20),
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // Solicitações de inscrição nos campeonatos
    await query(`
        CREATE TABLE IF NOT EXISTS championship_registration_requests (
            id BIGSERIAL PRIMARY KEY,
            guild_id VARCHAR(20) NOT NULL,
            championship_id BIGINT NOT NULL
                REFERENCES championships(id) ON DELETE CASCADE,
            user_id VARCHAR(20) NOT NULL,
            discord_nick VARCHAR(100) NOT NULL,
            platform VARCHAR(50) NOT NULL,
            game_nick VARCHAR(100) NOT NULL,
            availability TEXT NOT NULL,
            observations TEXT,
            status VARCHAR(20) NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'approved', 'rejected')),
            reviewed_by VARCHAR(20),
            reviewed_at TIMESTAMP,
            review_message_id VARCHAR(20),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    await query(`
        CREATE INDEX IF NOT EXISTS idx_championship_requests_guild_status
        ON championship_registration_requests (guild_id, status);
    `);

    await query(`
        CREATE INDEX IF NOT EXISTS idx_championship_requests_user
        ON championship_registration_requests (guild_id, user_id);
    `);

    // Registro oficial dos campeões
    await query(`
        CREATE TABLE IF NOT EXISTS championship_champions (
            id BIGSERIAL PRIMARY KEY,
            championship_id BIGINT NOT NULL UNIQUE
                REFERENCES championships(id) ON DELETE CASCADE,
            championship_name VARCHAR(100) NOT NULL,
            season_name VARCHAR(100) NOT NULL,
            season_year INTEGER NOT NULL,
            championship_type VARCHAR(10) NOT NULL
                CHECK (championship_type IN ('solo', 'team')),
            champion_user_id VARCHAR(20),
            champion_team_id BIGINT
                REFERENCES championship_teams(id) ON DELETE SET NULL,
            winner_name VARCHAR(100) NOT NULL,
            total_points NUMERIC(8,2) NOT NULL,
            victories INTEGER NOT NULL DEFAULT 0,
            declared_by VARCHAR(20) NOT NULL,
            declared_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // Rastreamento de convites
    await query(`
        CREATE TABLE IF NOT EXISTS invite_tracker (
            guild_id VARCHAR(20) NOT NULL,
            invite_code VARCHAR(20) NOT NULL,
            inviter_id VARCHAR(20) NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (guild_id, invite_code)
        );
    `);

    // Controle das publicações automáticas de resultados
    await query(`
        CREATE TABLE IF NOT EXISTS formula1_auto_results_published (
            id BIGSERIAL PRIMARY KEY,
            guild_id VARCHAR(20) NOT NULL,
            season INTEGER NOT NULL,
            round INTEGER NOT NULL,
            session_key VARCHAR(50) NOT NULL,
            result_type VARCHAR(30) NOT NULL,
            status VARCHAR(20) NOT NULL DEFAULT 'pending',
            message_id VARCHAR(30),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            published_at TIMESTAMP,
            UNIQUE (
                guild_id,
                season,
                round,
                session_key,
                result_type
            )
        );
    `);

    console.log('[PITLANE F1] Banco de dados preparado.');
}
