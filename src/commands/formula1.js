
import {
    SlashCommandBuilder,
    EmbedBuilder,
    ChannelType,
    PermissionFlagsBits,
} from 'discord.js';

import { query } from '../database/database.js';

const channelOptions = [
    { name: 'noticias', description: 'Canal de notícias', column: 'news_channel_id' },
    { name: 'calendario', description: 'Canal do calendário', column: 'calendar_channel_id' },
    { name: 'classificacao', description: 'Canal da classificação', column: 'standings_channel_id' },
    { name: 'resultados', description: 'Canal dos resultados', column: 'results_channel_id' },
    { name: 'transmissoes', description: 'Canal das transmissões', column: 'broadcasts_channel_id' },
    { name: 'autodromos', description: 'Canal dos autódromos', column: 'circuits_channel_id' },
];

export default {
    data: new SlashCommandBuilder()
        .setName('formula1')
        .setDescription('Central de informações da Fórmula 1.')

        .addSubcommand((subcommand) =>
            subcommand
                .setName('configurar')
                .setDescription('Configura os canais do PITLANE F1.')
                .addChannelOption((option) =>
                    option.setName('noticias')
                        .setDescription('Canal de notícias')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
                .addChannelOption((option) =>
                    option.setName('calendario')
                        .setDescription('Canal do calendário')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
                .addChannelOption((option) =>
                    option.setName('classificacao')
                        .setDescription('Canal da classificação')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
                .addChannelOption((option) =>
                    option.setName('resultados')
                        .setDescription('Canal dos resultados')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
                .addChannelOption((option) =>
                    option.setName('transmissoes')
                        .setDescription('Canal das transmissões')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
                .addChannelOption((option) =>
                    option.setName('autodromos')
                        .setDescription('Canal dos autódromos')
                        .addChannelTypes(ChannelType.GuildText)
                        .setRequired(true))
        )

        .addSubcommand((subcommand) =>
            subcommand
                .setName('status')
                .setDescription('Mostra os canais configurados.')
        ),

    async execute(interaction) {
        if (!interaction.inGuild()) {
            return interaction.reply({
                content: 'Esse comando só pode ser usado dentro de um servidor.',
                ephemeral: true,
            });
        }

        const subcommand = interaction.options.getSubcommand();

        if (subcommand === 'configurar') {
            if (!interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.reply({
                    content: 'Você precisa ser administrador para configurar os canais.',
                    ephemeral: true,
                });
            }

            const selectedChannels = {};

            for (const option of channelOptions) {
                selectedChannels[option.column] =
                    interaction.options.getChannel(option.name).id;
            }

            await query(
                `INSERT INTO formula1_guild_config (
                    guild_id,
                    news_channel_id,
                    calendar_channel_id,
                    standings_channel_id,
                    results_channel_id,
                    broadcasts_channel_id,
                    circuits_channel_id
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (guild_id)
                DO UPDATE SET
                    news_channel_id = EXCLUDED.news_channel_id,
                    calendar_channel_id = EXCLUDED.calendar_channel_id,
                    standings_channel_id = EXCLUDED.standings_channel_id,
                    results_channel_id = EXCLUDED.results_channel_id,
                    broadcasts_channel_id = EXCLUDED.broadcasts_channel_id,
                    circuits_channel_id = EXCLUDED.circuits_channel_id,
                    updated_at = CURRENT_TIMESTAMP`,
                [
                    interaction.guildId,
                    selectedChannels.news_channel_id,
                    selectedChannels.calendar_channel_id,
                    selectedChannels.standings_channel_id,
                    selectedChannels.results_channel_id,
                    selectedChannels.broadcasts_channel_id,
                    selectedChannels.circuits_channel_id,
                ],
            );

            const embed = new EmbedBuilder()
                .setColor(0xE10600)
                .setTitle('🏁 PITLANE F1 — Configuração concluída')
                .setDescription('Os seis canais foram salvos no banco de dados.')
                .addFields(
                    ...channelOptions.map((option) => ({
                        name: option.description,
                        value: `<#${selectedChannels[option.column]}>`,
                        inline: true,
                    })),
                )
                .setFooter({ text: 'PITLANE F1 • Sistema de configuração' });

            return interaction.reply({
                embeds: [embed],
                ephemeral: true,
            });
        }

        if (subcommand === 'status') {
            const result = await query(
                'SELECT * FROM formula1_guild_config WHERE guild_id = $1',
                [interaction.guildId],
            );

            if (result.rows.length === 0) {
                return interaction.reply({
                    content: 'Nenhum canal foi configurado ainda. Use `/formula1 configurar`.',
                    ephemeral: true,
                });
            }

            const settings = result.rows[0];

            const embed = new EmbedBuilder()
                .setColor(0xE10600)
                .setTitle('🏁 PITLANE F1 — Canais configurados')
                .addFields(
                    ...channelOptions.map((option) => ({
                        name: option.description,
                        value: settings[option.column]
                            ? `<#${settings[option.column]}>`
                            : 'Não configurado',
                        inline: true,
                    })),
                );

            return interaction.reply({
                embeds: [embed],
                ephemeral: true,
            });
        }
    },
};
