import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';

import {
    getDriverStandings,
    getConstructorStandings,
} from './f1Standings.js';

export async function publishStandings(
    client,
    guildId,
    season,
    round = null,
) {
    const configResult = await query(
        `SELECT standings_channel_id
         FROM formula1_guild_config
         WHERE guild_id = $1 AND enabled = TRUE`,
        [guildId],
    );

    if (!configResult.rows.length) {
        throw new Error('Servidor sem configuração ativa.');
    }

    const channelId = configResult.rows[0].standings_channel_id;

    if (!channelId) {
        throw new Error('Canal de classificação não configurado.');
    }

    const guild = await client.guilds.fetch(guildId);
    const channel = await guild.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.send) {
        throw new Error('Canal de classificação inválido.');
    }

    const [drivers, constructors] = await Promise.all([
        getDriverStandings(season, round),
        getConstructorStandings(season, round),
    ]);

    const currentRound = drivers.round || constructors.round || '—';

    const driverDescription = drivers.standings
        .map((item) => [
            `**${item.position}º — ${item.driver}**`,
            `🏎️ ${item.team}`,
            `⭐ ${item.points} pontos | 🏆 ${item.wins} vitória(s)`,
        ].join('\n'))
        .join('\n\n');

    const constructorDescription = constructors.standings
        .map((item) => [
            `**${item.position}º — ${item.team}**`,
            `⭐ ${item.points} pontos | 🏆 ${item.wins} vitória(s)`,
        ].join('\n'))
        .join('\n\n');

    const driverEmbed = new EmbedBuilder()
        .setColor(0xE10600)
        .setTitle(`🏁 Campeonato de Pilotos — ${season}`)
        .setDescription(driverDescription)
        .setFooter({
            text: `PITLANE F1 • Etapa ${currentRound}`,
        })
        .setTimestamp();

    const constructorEmbed = new EmbedBuilder()
        .setColor(0xE10600)
        .setTitle(`🏎️ Campeonato de Construtores — ${season}`)
        .setDescription(constructorDescription)
        .setFooter({
            text: `PITLANE F1 • Etapa ${currentRound}`,
        })
        .setTimestamp();

    await channel.send({
        embeds: [driverEmbed, constructorEmbed],
    });

    return {
        season,
        round: currentRound,
        drivers: drivers.standings.length,
        constructors: constructors.standings.length,
    };
}
