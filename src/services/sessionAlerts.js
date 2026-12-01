
import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getSeasonCalendar } from './f1Api.js';

const ALERT_MINUTES = 30;
const CHECK_INTERVAL = 60_000;

let checking = false;

async function prepareAlertsTable() {
    await query(`
        CREATE TABLE IF NOT EXISTS formula1_session_alerts (
            guild_id VARCHAR(20) NOT NULL,
            season INTEGER NOT NULL,
            round INTEGER NOT NULL,
            session_key VARCHAR(50) NOT NULL,
            sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (guild_id, season, round, session_key)
        );
    `);
}

async function sendSessionAlert(
    client,
    guildId,
    channelId,
    race,
    session,
) {
    const channel = await client.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.send) {
        console.warn(
            `[PITLANE F1] Canal de alertas inválido: ${channelId}`,
        );
        return false;
    }

    const startDate = new Date(session.dateISO);

    const embed = new EmbedBuilder()
        .setColor(0xE10600)
        .setTitle(`🔔 ${session.name} começa em 30 minutos!`)
        .setDescription([
            `🏁 **${race.name}**`,
            `🏟️ ${race.circuit}`,
            `📍 ${race.locality}, ${race.country}`,
            `🕒 ${startDate.toLocaleString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                dateStyle: 'short',
                timeStyle: 'short',
            })}`,
        ].join('\n'))
        .setFooter({
            text: 'PITLANE F1 • Alerta de sessão',
        })
        .setTimestamp();

    await channel.send({
        content: '🏎️ @here',
        embeds: [embed],
        allowedMentions: {
            parse: ['everyone'],
        },
    });

    return true;
}

export async function checkSessionAlerts(client) {
    if (checking) return;

    checking = true;

    try {
        await prepareAlertsTable();

        const configs = await query(
            `SELECT guild_id, broadcasts_channel_id
             FROM formula1_guild_config
             WHERE enabled = TRUE
               AND broadcasts_channel_id IS NOT NULL`,
        );

        const currentYear = new Date().getFullYear();
        const calendar = await getSeasonCalendar(currentYear);
        const now = Date.now();
        const alertWindow = ALERT_MINUTES * 60 * 1000;

        for (const config of configs.rows) {
            for (const race of calendar) {
                const sessions = [
                    ...race.sessions,
                    {
                        key: 'race',
                        name: 'Corrida',
                        dateISO: race.raceDateISO,
                    },
                ];

                for (const session of sessions) {
                    if (!session.dateISO) continue;

                    const startTime = new Date(session.dateISO).getTime();

                    if (!Number.isFinite(startTime)) continue;

                    const timeUntilStart = startTime - now;

                    if (
                        timeUntilStart <= 0
                        || timeUntilStart > alertWindow
                    ) {
                        continue;
                    }

                    const alreadySent = await query(
                        `SELECT 1
                         FROM formula1_session_alerts
                         WHERE guild_id = $1
                           AND season = $2
                           AND round = $3
                           AND session_key = $4`,
                        [
                            config.guild_id,
                            currentYear,
                            race.round,
                            session.key,
                        ],
                    );

                    if (alreadySent.rows.length) continue;

                    const sent = await sendSessionAlert(
                        client,
                        config.guild_id,
                        config.broadcasts_channel_id,
                        race,
                        session,
                    );

                    if (sent) {
                        await query(
                            `INSERT INTO formula1_session_alerts
                                (guild_id, season, round, session_key)
                             VALUES ($1, $2, $3, $4)
                             ON CONFLICT DO NOTHING`,
                            [
                                config.guild_id,
                                currentYear,
                                race.round,
                                session.key,
                            ],
                        );

                        console.log(
                            `[PITLANE F1] Alerta enviado: ${race.name} - ${session.name}`,
                        );
                    }
                }
            }
        }
    } catch (error) {
        console.error(
            '[PITLANE F1] Erro ao verificar alertas:',
            error,
        );
    } finally {
        checking = false;
    }
}

export function startSessionAlerts(client) {
    console.log('[PITLANE F1] Sistema de alertas iniciado.');

    checkSessionAlerts(client);

    setInterval(() => {
        checkSessionAlerts(client);
    }, CHECK_INTERVAL);
}
