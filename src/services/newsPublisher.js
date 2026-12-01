
import { EmbedBuilder } from 'discord.js';
import { query } from '../database/database.js';
import { getLatestNews } from './f1News.js';

export async function publishLatestNews(
    client,
    guildId,
    limit = 5,
) {
    const configResult = await query(
        `SELECT news_channel_id
         FROM formula1_guild_config
         WHERE guild_id = $1 AND enabled = TRUE`,
        [guildId],
    );

    if (!configResult.rows.length) {
        throw new Error('Servidor sem configuração ativa.');
    }

    const channelId = configResult.rows[0].news_channel_id;

    if (!channelId) {
        throw new Error('Canal de notícias não configurado.');
    }

    const guild = await client.guilds.fetch(guildId);
    const channel = await guild.channels.fetch(channelId);

    if (!channel?.isTextBased() || !channel.send) {
        throw new Error('Canal de notícias inválido.');
    }

    await query(`
        CREATE TABLE IF NOT EXISTS formula1_published_news (
            guild_id VARCHAR(20) NOT NULL,
            news_url TEXT NOT NULL,
            published_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (guild_id, news_url)
        );
    `);

    const news = await getLatestNews(limit);

    let published = 0;
    let skipped = 0;

    for (const item of news) {
        if (!item.url) {
            skipped++;
            continue;
        }

        const alreadyPublished = await query(
            `SELECT 1
             FROM formula1_published_news
             WHERE guild_id = $1 AND news_url = $2`,
            [guildId, item.url],
        );

        if (alreadyPublished.rows.length) {
            skipped++;
            continue;
        }

        const description = String(item.description || '')
            .replace(/<[^>]*>/g, '')
            .slice(0, 900);

        const embed = new EmbedBuilder()
            .setColor(0xE10600)
            .setTitle(item.title.slice(0, 256))
            .setURL(item.url)
            .setDescription(description)
            .addFields({
                name: '📰 Fonte',
                value: item.source,
                inline: true,
            })
            .setFooter({
                text: 'PITLANE F1 • Notícias',
            });

        if (item.date && !Number.isNaN(Date.parse(item.date))) {
            embed.setTimestamp(new Date(item.date));
        }

        if (item.image && /^https?:\/\//i.test(item.image)) {
            embed.setImage(item.image);
        }

        await channel.send({
            embeds: [embed],
        });

        await query(
            `INSERT INTO formula1_published_news
                (guild_id, news_url)
             VALUES ($1, $2)
             ON CONFLICT DO NOTHING`,
            [guildId, item.url],
        );

        published++;
    }

    return {
        found: news.length,
        published,
        skipped,
    };
}
