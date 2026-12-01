import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getSeasonCalendar } from './f1Api.js';

export async function publishCalendar(client, guildId) {
    const configResult = await query(
        `SELECT calendar_channel_id, calendar_message_id
         FROM formula1_guild_config
         WHERE guild_id = $1 AND enabled = TRUE`,
        [guildId],
    );

    if (!configResult.rows.length) {
        throw new Error('Servidor sem configuração ativa.');
    }

    const config = configResult.rows[0];

    if (!config.calendar_channel_id) {
        throw new Error('Canal do calendário não configurado.');
    }

    const guild = await client.guilds.fetch(guildId);
    const channel = await guild.channels.fetch(
        config.calendar_channel_id,
    );

    if (!channel?.isTextBased() || !channel.send) {
        throw new Error('Canal do calendário inválido.');
    }

    const season = new Date().getFullYear();
    const races = await getSeasonCalendar(season);

    if (!races.length) {
        throw new Error('Nenhuma corrida encontrada para esta temporada.');
    }

    const embeds = [];

    for (let i = 0; i < races.length; i += 8) {
        const group = races.slice(i, i + 8);

        const description = group.map((race) => {
            const sessions = race.sessions.length
                ? race.sessions.map((session) =>
                    `  • ${session.name}: ${session.date}`
                ).join('\n')
                : '  • Horários das sessões não disponíveis';

            return [
                `**${race.round}. ${race.name}**`,
                `🏟️ ${race.circuit}`,
                `📍 ${race.locality}, ${race.country}`,
                `🏁 Corrida: ${race.raceDate}`,
                sessions,
            ].join('\n');
        }).join('\n\n');

        embeds.push(
            new EmbedBuilder()
                .setColor(0xE10600)
                .setTitle(`🏎️ Calendário F1 ${season}`)
                .setDescription(description)
                .setFooter({
                    text: `PITLANE F1 • Etapa ${group[0].round} a ${group[group.length - 1].round}`,
                }),
        );
    }

    let message = null;

    if (config.calendar_message_id) {
        try {
            message = await channel.messages.fetch(
                config.calendar_message_id,
            );
        } catch {
            message = null;
        }
    }

    if (message) {
        await message.edit({ embeds });
    } else {
        message = await channel.send({ embeds });

        await query(
            `UPDATE formula1_guild_config
             SET calendar_message_id = $1,
                 updated_at = CURRENT_TIMESTAMP
             WHERE guild_id = $2`,
            [message.id, guildId],
        );
    }

    console.log(
        `[PITLANE F1] Calendário ${season} publicado em ${guild.name}.`,
    );

    return message;
          }
