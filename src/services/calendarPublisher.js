import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getSeasonCalendar } from './f1Api.js';

function createCalendarEmbeds(races, season) {
    const pages = [];
    let currentRaces = [];

    for (const race of races) {
        const sessions = race.sessions.length
            ? race.sessions.map((session) =>
                `• ${session.name}: ${session.date}`
            ).join('\n')
            : '• Horários das sessões não disponíveis';

        const raceText = [
            `**${race.round}. ${race.name}**`,
            `🏟️ ${race.circuit}`,
            `📍 ${race.locality}, ${race.country}`,
            `🏁 Corrida: ${race.raceDate}`,
            sessions,
        ].join('\n');

        const currentText = currentRaces
            .map((item) => item.text)
            .join('\n\n');

        if (
            currentRaces.length > 0 &&
            `${currentText}\n\n${raceText}`.length > 3500
        ) {
            pages.push(currentRaces);
            currentRaces = [];
        }

        currentRaces.push({
            text: raceText,
            round: race.round,
        });
    }

    if (currentRaces.length > 0) {
        pages.push(currentRaces);
    }

    return pages.map((page, index) => {
        const description = page
            .map((race) => race.text)
            .join('\n\n');

        return new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle(`🏎️ Calendário F1 ${season}`)
            .setDescription(description)
            .setFooter({
                text: `PITLANE F1 • Página ${index + 1}/${pages.length}`,
            });
    });
}

export async function publishCalendar(client, guildId) {
    const configResult = await query(
        `SELECT calendar_channel_id, calendar_message_id,
                calendar_message_ids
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

    if (!channel?.isTextBased() || !channel.messages || !channel.send) {
        throw new Error('Canal do calendário inválido.');
    }

    const season = new Date().getFullYear();
    const races = await getSeasonCalendar(season);

    if (!races.length) {
        throw new Error('Nenhuma corrida encontrada.');
    }

    const embeds = createCalendarEmbeds(races, season);

    let messageIds = config.calendar_message_ids || [];

    if (typeof messageIds === 'string') {
        messageIds = JSON.parse(messageIds);
    }

    if (!Array.isArray(messageIds)) {
        messageIds = [];
    }

    if (messageIds.length === 0 && config.calendar_message_id) {
        messageIds = [config.calendar_message_id];
    }

    const updatedIds = [];

    for (let i = 0; i < embeds.length; i++) {
        let message = null;

        if (messageIds[i]) {
            try {
                message = await channel.messages.fetch(messageIds[i]);
            } catch {
                message = null;
            }
        }

        if (message) {
            await message.edit({ embeds: [embeds[i]] });
            updatedIds.push(message.id);
        } else {
            const newMessage = await channel.send({
                embeds: [embeds[i]],
            });

            updatedIds.push(newMessage.id);
        }
    }

    for (const oldId of messageIds.slice(embeds.length)) {
        try {
            const oldMessage = await channel.messages.fetch(oldId);
            await oldMessage.delete();
        } catch {
            // A mensagem antiga já pode ter sido apagada.
        }
    }

    await query(
        `UPDATE formula1_guild_config
         SET calendar_message_ids = $1::jsonb,
             calendar_message_id = $2,
             updated_at = CURRENT_TIMESTAMP
         WHERE guild_id = $3`,
        [
            JSON.stringify(updatedIds),
            updatedIds[0] || null,
            guildId,
        ],
    );

    console.log(
        `[PITLANE F1] Calendário ${season} publicado em ${updatedIds.length} mensagens.`,
    );

    return updatedIds;
}
