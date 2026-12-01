import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getSeasonCalendar } from './f1Api.js';

const API_BASE = 'https://api.jolpi.ca/ergast/f1';
const CHECK_INTERVAL = 5 * 60 * 1000;

let checking = false;

function formatDate(dateISO) {
    if (!dateISO) return 'Horário a confirmar';

    return new Date(dateISO).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        dateStyle: 'short',
        timeStyle: 'short',
    });
}

function getAllSessions(calendar) {
    const sessions = [];

    for (const race of calendar) {
        for (const session of race.sessions || []) {
            if (!session.dateISO) continue;

            sessions.push({
                ...session,
                race,
            });
        }

        if (race.raceDateISO) {
            sessions.push({
                key: 'race',
                name: 'Corrida',
                dateISO: race.raceDateISO,
                race,
            });
        }
    }

    return sessions.sort(
        (a, b) => new Date(a.dateISO) - new Date(b.dateISO),
    );
}

async function getLatestRaceResults(race) {
    if (!race) return null;

    try {
        const url = `${API_BASE}/${race.season}/${race.round}/results.json?limit=5`;

        const response = await fetch(url, {
            headers: {
                'User-Agent': 'PITLANE-F1/1.0',
                'Accept': 'application/json',
            },
            signal: AbortSignal.timeout(15000),
        });

        if (!response.ok) return null;

        const data = await response.json();
        const results = data?.MRData?.RaceTable?.Races?.[0]?.Results;

        if (!Array.isArray(results) || !results.length) {
            return null;
        }

        return results.slice(0, 3).map((result) => ({
            position: result.position,
            driver: `${result.Driver.givenName} ${result.Driver.familyName}`,
            team: result.Constructor?.name || 'Equipe não informada',
        }));
    } catch (error) {
        console.error(
            '[PITLANE F1] Erro ao consultar resultados:',
            error.message,
        );

        return null;
    }
}

async function prepareTable() {
    await query(`
        CREATE TABLE IF NOT EXISTS formula1_transmissions_messages (
            guild_id VARCHAR(20) PRIMARY KEY,
            message_id VARCHAR(30) NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);
}

function createEmbed(nextSession, previousRace, results) {
    const embed = new EmbedBuilder()
        .setColor(0xE10600)
        .setTitle('🏎️ PITLANE F1 | Central de Transmissões')
        .setDescription(
            'Acompanhe a programação da Fórmula 1 e confira os resultados oficiais.',
        )
        .setFooter({
            text: 'PITLANE F1 • Dados de programação e resultados',
        })
        .setTimestamp();

    if (nextSession) {
        const startTime = new Date(nextSession.dateISO);
        const difference = startTime.getTime() - Date.now();

        let status = '🗓️ Programada';

        if (difference <= 60 * 60 * 1000) {
            status = '⏳ Começa em breve';
        }

        embed.addFields({
            name: '📡 Próxima sessão',
            value: [
                `**${nextSession.name}**`,
                `🏁 ${nextSession.race.name}`,
                `🏟️ ${nextSession.race.circuit}`,
                `📍 ${nextSession.race.locality}, ${nextSession.race.country}`,
                `🕒 ${formatDate(nextSession.dateISO)}`,
                `📌 ${status}`,
            ].join('\n'),
            inline: false,
        });
    } else {
        embed.addFields({
            name: '📡 Próxima sessão',
            value: 'Não há sessões futuras cadastradas no calendário.',
            inline: false,
        });
    }

    if (previousRace) {
        let resultText = [
            `🏁 **${previousRace.name}**`,
            `🏟️ ${previousRace.circuit}`,
            `📅 ${formatDate(previousRace.raceDateISO)}`,
        ].join('\n');

        if (results?.length) {
            resultText += '\n\n**Pódio oficial:**\n';

            resultText += results.map((result) => {
                return `${result.position}º — **${result.driver}** (${result.team})`;
            }).join('\n');
        } else {
            resultText += '\n\n⏳ Resultado oficial ainda não disponível na API.';
        }

        embed.addFields({
            name: '🏆 Última corrida',
            value: resultText,
            inline: false,
        });
    }

    embed.addFields({
        name: 'ℹ️ Sobre as atualizações',
        value: [
            'Este painel é atualizado automaticamente.',
            'Os horários são os previstos no calendário.',
            'Os resultados aparecem após a publicação oficial na API.',
            'Não oferece telemetria ou posições em tempo real.',
        ].join('\n'),
        inline: false,
    });

    return embed;
}

async function updateGuildPanel(client, config, embed) {
    const channel = await client.channels.fetch(
        config.broadcasts_channel_id,
    );

    if (!channel?.isTextBased() || !channel.send) {
        console.warn(
            `[PITLANE F1] Canal de transmissões inválido: ${config.broadcasts_channel_id}`,
        );
        return;
    }

    const saved = await query(
        `SELECT message_id
         FROM formula1_transmissions_messages
         WHERE guild_id = $1`,
        [config.guild_id],
    );

    let message = null;

    if (saved.rows.length) {
        try {
            message = await channel.messages.fetch(
                saved.rows[0].message_id,
            );
        } catch {
            message = null;
        }
    }

    if (message) {
        await message.edit({ embeds: [embed] });
    } else {
        message = await channel.send({ embeds: [embed] });

        await query(
            `INSERT INTO formula1_transmissions_messages
                (guild_id, message_id, updated_at)
             VALUES ($1, $2, CURRENT_TIMESTAMP)
             ON CONFLICT (guild_id)
             DO UPDATE SET
                message_id = EXCLUDED.message_id,
                updated_at = CURRENT_TIMESTAMP`,
            [config.guild_id, message.id],
        );
    }
}

export async function checkTransmissions(client) {
    if (checking) return;

    checking = true;

    try {
        await prepareTable();

        const configs = await query(
            `SELECT guild_id, broadcasts_channel_id
             FROM formula1_guild_config
             WHERE enabled = TRUE
               AND broadcasts_channel_id IS NOT NULL`,
        );

        if (!configs.rows.length) return;

        const currentYear = new Date().getFullYear();
        const calendar = await getSeasonCalendar(currentYear);
        const now = Date.now();

        const sessions = getAllSessions(calendar);

        const nextSession = sessions.find(
            (session) => new Date(session.dateISO).getTime() > now,
        );

        const previousRaces = calendar
            .filter((race) => {
                return race.raceDateISO
                    && new Date(race.raceDateISO).getTime() < now;
            })
            .sort((a, b) => {
                return new Date(b.raceDateISO) - new Date(a.raceDateISO);
            });

        const previousRace = previousRaces[0] || null;

        const results = previousRace
            ? await getLatestRaceResults(previousRace)
            : null;

        const embed = createEmbed(
            nextSession,
            previousRace,
            results,
        );

        for (const config of configs.rows) {
            try {
                await updateGuildPanel(client, config, embed);
            } catch (error) {
                console.error(
                    `[PITLANE F1] Erro no painel de ${config.guild_id}:`,
                    error,
                );
            }
        }
    } catch (error) {
        console.error(
            '[PITLANE F1] Erro no sistema de transmissões:',
            error,
        );
    } finally {
        checking = false;
    }
}

export function startTransmissionsScheduler(client) {
    console.log(
        '[PITLANE F1] Sistema gratuito de transmissões iniciado.',
    );

    checkTransmissions(client);

    setInterval(() => {
        checkTransmissions(client);
    }, CHECK_INTERVAL);
          }
