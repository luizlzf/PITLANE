
import { ChannelType, SlashCommandBuilder } from 'discord.js';
import { pool } from '../../database/database.js';
import { requireManager } from './auxiliares.js';

export const inscricaoConfigurarCommand = {
    name: 'configurar',

    async execute(interaction) {
        if (!(await requireManager(interaction))) return;

        const channel = interaction.options.getChannel('canal');

        if (
            !channel ||
            channel.type !== ChannelType.GuildText
        ) {
            return interaction.reply({
                content: '❌ Selecione um canal de texto válido.',
                ephemeral: true
            });
        }

        await pool.query(
            `INSERT INTO championship_registration_config (
                guild_id,
                requests_channel_id,
                updated_at
            )
            VALUES ($1, $2, CURRENT_TIMESTAMP)
            ON CONFLICT (guild_id)
            DO UPDATE SET
                requests_channel_id = EXCLUDED.requests_channel_id,
                updated_at = CURRENT_TIMESTAMP`,
            [interaction.guildId, channel.id]
        );

        return interaction.reply({
            content: `✅ Canal de solicitações configurado: ${channel}`,
            ephemeral: true
        });
    }
};

export const inscricaoConfigurarData = new SlashCommandBuilder()
    .setName('configurar')
    .setDescription('Configurar o canal de solicitações')
    .addChannelOption(option =>
        option
            .setName('canal')
            .setDescription('Canal que receberá as solicitações')
            .addChannelTypes(ChannelType.GuildText)
            .setRequired(true)
    );
