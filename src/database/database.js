import pg from 'pg';

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    throw new Error('DATABASE_URL não foi configurada.');
}

export const pool = new Pool({
    connectionString,
    ssl: process.env.NODE_ENV === 'production'
        ? { rejectUnauthorized: false }
        : false,
});

pool.on('error', (error) => {
    console.error('[PITLANE F1] Erro no PostgreSQL:', error);
});

export async function query(text, params = []) {
    return pool.query(text, params);
}

export async function testDatabaseConnection() {
    const result = await query('SELECT NOW() AS current_time');

    console.log(
        '[PITLANE F1] PostgreSQL conectado:',
        result.rows[0].current_time,
    );

    return true;
}
