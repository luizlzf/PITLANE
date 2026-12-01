
import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getSessionResults } from './f1Results.js';

export async function publishSessionResults(
    client,
    guildId,
    season,
    round,
    session,
) {
    const configResult = await query(
        `SELECT results_channel_id
         FROM formula1_guild_config
         WHERE guild_id = $1 AND enabled = TRUE`,
        [guildId],
    );

    if (!configResult.rows.length) {
        throw new Error('Servidor sem configuração ativa.');
    }

    const channelId = configResult.rows[0].results_channel_id;

    if (!channelId) {
        throw new Error('Canal de resultados não configurado.');
    }

    const guild = await client.guilds.fetch(guildId);
    const channel = await guild.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.send) {
        throw new Error('Canal de resultados inválido.');
    }

    const data = await getSessionResults(
        season,
        round,
        session,
    );

    if (!data.available) {
        throw new Error(
            `Os resultados de ${data.session} ainda não estão disponíveis.`,
        );
    }

    const driverLines = data.results.map((driver) => {
        return [
            `**${driver.position}º — ${driver.driver}**`,
            `🏎️ ${driver.team}`,
            `⏱️ ${driver.time}`,
            `⭐ ${driver.points} pontos`,
        ].join('\n');
    });

    const embeds = [];
    let currentLines = [];
    let currentLength = 0;

    for (const line of driverLines) {
        if (currentLength + line.length > 3500) {
            embeds.push(
                new EmbedBuilder()
                    .setColor(0xE10600)
                    .setTitle(`🏁 ${data.raceName} — ${data.session}`)
                    .setDescription(currentLines.join('\n\n')),
            );

            currentLines = [];
            currentLength = 0;
        }

        currentLines.push(line);
        currentLength += line.length;
    }

    if (currentLines.length) {
        embeds.push(
            new EmbedBuilder()
                .setColor(0xE10600)
                .setTitle(`🏁 ${data.raceName} — ${data.session}`)
                .setDescription(currentLines.join('\n\n')),
        );
    }

    for (let i = 0; i < embeds.length; i++) {
        embeds[i].setFooter({
            text: `PITLANE F1 • ${season} • ${data.circuit || ''} • Página ${i + 1}/${embeds.length}`,
        });
    }

    await channel.send({ embeds });

    return {
        raceName: data.raceName,
        session: data.session,
        drivers: data.results.length,
    };
}
