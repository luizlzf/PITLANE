import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    ChannelType,
    EmbedBuilder,
    ModalBuilder,
    StringSelectMenuBuilder,
    TextInputBuilder,
    TextInputStyle
} from 'discord.js';

import { pool } from '../../database/database.js';
import { requireManager } from './auxiliares.js';

// CONFIGURAR CANAL DE SOLICITAÇÕES
export async function configurarInscricoes(interaction) {
    if (!(await requireManager(interaction))) return;

    const channel = interaction.options.getChannel('canal');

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

// PUBLICAR PAINEL DE INSCRIÇÕES
export async function publicarInscricoes(interaction) {
    if (!(await requireManager(interaction))) return;

    const channel = interaction.options.getChannel('canal');

    const embed = new EmbedBuilder()
        .setColor(0xE10600)
        .setTitle('🏁 Inscrições para campeonatos')
        .setDescription(
            'Quer participar dos campeonatos PITLANE F1?\n\n' +
            'Clique no botão abaixo para solicitar sua inscrição.\n\n' +
            'A solicitação será analisada pela Direção de Eventos. ' +
            'O envio do formulário não garante uma vaga.'
        )
        .setFooter({
            text: 'PITLANE F1 • Direção de Eventos'
        });

    const button = new ButtonBuilder()
        .setCustomId('eventos:inscricao:abrir')
        .setLabel('Solicitar inscrição')
        .setEmoji('🏎️')
        .setStyle(ButtonStyle.Primary);

    const row = new ActionRowBuilder()
        .addComponents(button);

    const message = await channel.send({
        embeds: [embed],
        components: [row]
    });

    try {
        await pool.query(
            `INSERT INTO championship_registration_config (
                guild_id,
                program_channel_id,
                message_id,
                updated_at
            )
            VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
            ON CONFLICT (guild_id)
            DO UPDATE SET
                program_channel_id = EXCLUDED.program_channel_id,
                message_id = EXCLUDED.message_id,
                updated_at = CURRENT_TIMESTAMP`,
            [interaction.guildId, channel.id, message.id]
        );
    } catch (error) {
        await message.delete().catch(() => {});
        throw error;
    }

    return interaction.reply({
        content: `✅ Painel de inscrições publicado em ${channel}.`,
        ephemeral: true
    });
}

// COMPONENTES
export async function handleComponent(interaction) {
    const customId = interaction.customId;

    // BOTÃO: ABRIR SELEÇÃO DE CAMPEONATO
    if (customId === 'eventos:inscricao:abrir') {
        const result = await pool.query(
            `SELECT id, name
             FROM championships
             WHERE guild_id = $1
               AND status = 'active'
             ORDER BY name ASC`,
            [interaction.guildId]
        );

        if (result.rows.length === 0) {
            return interaction.reply({
                content: '❌ Não há campeonatos disponíveis para inscrição no momento.',
                ephemeral: true
            });
        }

        const menu = new StringSelectMenuBuilder()
            .setCustomId('eventos:inscricao:campeonato')
            .setPlaceholder('Escolha o campeonato')
            .addOptions(
                result.rows.slice(0, 25).map(championship => ({
                    label: championship.name.slice(0, 100),
                    value: String(championship.id),
                    description: `Campeonato #${championship.id}`
                }))
            );

        const row = new ActionRowBuilder()
            .addComponents(menu);

        return interaction.reply({
            content: '🏁 **Qual campeonato você deseja participar?**',
            components: [row],
            ephemeral: true
        });
    }

    // MENU: ESCOLHER CAMPEONATO
    if (customId === 'eventos:inscricao:campeonato') {
        const championshipId = interaction.values[0];

        const result = await pool.query(
            `SELECT id, name
             FROM championships
             WHERE id = $1
               AND guild_id = $2
               AND status = 'active'`,
            [championshipId, interaction.guildId]
        );

        const championship = result.rows[0];

        if (!championship) {
            return interaction.reply({
                content: '❌ Esse campeonato não está mais disponível.',
                ephemeral: true
            });
        }

        // VERIFICAR SE JÁ ESTÁ INSCRITO
        const registered = await pool.query(
            `SELECT cd.id
             FROM championship_drivers cd
             WHERE cd.championship_id = $1
               AND cd.user_id = $2`,
            [championshipId, interaction.user.id]
        );

        if (registered.rows.length > 0) {
            return interaction.reply({
                content: '❌ Você já está inscrito nesse campeonato.',
                ephemeral: true
            });
        }

        // VERIFICAR SOLICITAÇÃO PENDENTE
        const pending = await pool.query(
            `SELECT id
             FROM championship_registration_requests
             WHERE guild_id = $1
               AND championship_id = $2
               AND user_id = $3
               AND status = 'pending'
             LIMIT 1`,
            [
                interaction.guildId,
                championshipId,
                interaction.user.id
            ]
        );

        if (pending.rows.length > 0) {
            return interaction.reply({
                content: '⚠️ Você já possui uma solicitação pendente para esse campeonato.',
                ephemeral: true
            });
        }

        // ABRIR FORMULÁRIO
        const modal = new ModalBuilder()
            .setCustomId(`eventos:inscricao:form:${championship.id}`)
            .setTitle('Solicitação de inscrição');

        const discordNick = new TextInputBuilder()
            .setCustomId('discord_nick')
            .setLabel('Nick do Discord')
            .setPlaceholder('Digite seu nick do Discord')
            .setStyle(TextInputStyle.Short)
            .setMaxLength(100)
            .setRequired(true);

        const platform = new TextInputBuilder()
            .setCustomId('platform')
            .setLabel('Plataforma')
            .setPlaceholder('Ex.: PC, PlayStation ou Xbox')
            .setStyle(TextInputStyle.Short)
            .setMaxLength(50)
            .setRequired(true);

        const gameNick = new TextInputBuilder()
            .setCustomId('game_nick')
            .setLabel('Nick do jogo')
            .setPlaceholder('Digite seu nick dentro do jogo')
            .setStyle(TextInputStyle.Short)
            .setMaxLength(100)
            .setRequired(true);

        const availability = new TextInputBuilder()
            .setCustomId('availability')
            .setLabel('Disponibilidade')
            .setPlaceholder('Dias e horários em que pode participar')
            .setStyle(TextInputStyle.Paragraph)
            .setMaxLength(1000)
            .setRequired(true);

        const observations = new TextInputBuilder()
            .setCustomId('observations')
            .setLabel('Observações')
            .setPlaceholder('Informações adicionais (opcional)')
            .setStyle(TextInputStyle.Paragraph)
            .setMaxLength(1000)
            .setRequired(false);

        modal.addComponents(
            new ActionRowBuilder().addComponents(discordNick),
            new ActionRowBuilder().addComponents(platform),
            new ActionRowBuilder().addComponents(gameNick),
            new ActionRowBuilder().addComponents(availability),
            new ActionRowBuilder().addComponents(observations)
        );

        return interaction.showModal(modal);
    }

    // ENVIO DO FORMULÁRIO
    if (customId.startsWith('eventos:inscricao:form:')) {
        const championshipId = customId.split(':').pop();

        const championshipResult = await pool.query(
            `SELECT id, name
             FROM championships
             WHERE id = $1
               AND guild_id = $2
               AND status = 'active'`,
            [championshipId, interaction.guildId]
        );

        const championship = championshipResult.rows[0];

        if (!championship) {
            return interaction.reply({
                content: '❌ Esse campeonato não está mais disponível.',
                ephemeral: true
            });
        }

        // VERIFICAR SE JÁ ESTÁ INSCRITO
        const registered = await pool.query(
            `SELECT id
             FROM championship_drivers
             WHERE championship_id = $1
               AND user_id = $2`,
            [championshipId, interaction.user.id]
        );

        if (registered.rows.length > 0) {
            return interaction.reply({
                content: '❌ Você já está inscrito nesse campeonato.',
                ephemeral: true
            });
        }

        // VERIFICAR SOLICITAÇÃO PENDENTE
        const pending = await pool.query(
            `SELECT id
             FROM championship_registration_requests
             WHERE guild_id = $1
               AND championship_id = $2
               AND user_id = $3
               AND status = 'pending'
             LIMIT 1`,
            [
                interaction.guildId,
                championshipId,
                interaction.user.id
            ]
        );

        if (pending.rows.length > 0) {
            return interaction.reply({
                content: '⚠️ Você já possui uma solicitação pendente para esse campeonato.',
                ephemeral: true
            });
        }

        // BUSCAR CANAL DE SOLICITAÇÕES
        const configResult = await pool.query(
            `SELECT requests_channel_id
             FROM championship_registration_config
             WHERE guild_id = $1`,
            [interaction.guildId]
        );

        const requestsChannelId = configResult.rows[0]?.requests_channel_id;

        if (!requestsChannelId) {
            return interaction.reply({
                content: '❌ O canal de solicitações ainda não foi configurado.',
                ephemeral: true
            });
        }

        const requestsChannel = await interaction.guild.channels
            .fetch(requestsChannelId)
            .catch(() => null);

        if (
            !requestsChannel ||
            requestsChannel.type !== ChannelType.GuildText
        ) {
            return interaction.reply({
                content: '❌ O canal de solicitações configurado não está disponível.',
                ephemeral: true
            });
        }

        // LER CAMPOS DO FORMULÁRIO
        const discordNick = interaction.fields
            .getTextInputValue('discord_nick')
            .trim();

        const platform = interaction.fields
            .getTextInputValue('platform')
            .trim();

        const gameNick = interaction.fields
            .getTextInputValue('game_nick')
            .trim();

        const availability = interaction.fields
            .getTextInputValue('availability')
            .trim();

        const observations = interaction.fields
            .getTextInputValue('observations')
            .trim() || null;

        // CRIAR SOLICITAÇÃO
        const saved = await pool.query(
            `INSERT INTO championship_registration_requests (
                guild_id,
                championship_id,
                user_id,
                discord_nick,
                platform,
                game_nick,
                availability,
                observations
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            RETURNING id`,
            [
                interaction.guildId,
                championshipId,
                interaction.user.id,
                discordNick,
                platform,
                gameNick,
                availability,
                observations
            ]
        );

        const requestId = saved.rows[0].id;

        // CRIAR EMBED DA SOLICITAÇÃO
        const embed = new EmbedBuilder()
            .setColor(0xF1C40F)
            .setTitle(`📨 Solicitação de inscrição #${requestId}`)
            .addFields(
                {
                    name: 'Campeonato',
                    value: championship.name.slice(0, 1024),
                    inline: false
                },
                {
                    name: 'Discord',
                    value: discordNick.slice(0, 1024),
                    inline: true
                },
                {
                    name: 'Plataforma',
                    value: platform.slice(0, 1024),
                    inline: true
                },
                {
                    name: 'Nick do jogo',
                    value: gameNick.slice(0, 1024),
                    inline: true
                },
                {
                    name: 'Disponibilidade',
                    value: availability.slice(0, 1024),
                    inline: false
                },
                {
                    name: 'Observações',
                    value: observations?.slice(0, 1024) || 'Nenhuma',
                    inline: false
                },
                {
                    name: 'Conta responsável',
                    value: `<@${interaction.user.id}>\nID: \`${interaction.user.id}\``,
                    inline: false
                },
                {
                    name: 'Situação',
                    value: '🟡 Pendente de análise',
                    inline: false
                }
            )
            .setFooter({
                text: 'PITLANE F1 • Solicitações de inscrição'
            })
            .setTimestamp();

        let message;

        try {
            message = await requestsChannel.send({
                embeds: [embed]
            });

            await pool.query(
                `UPDATE championship_registration_requests
                 SET review_message_id = $1
                 WHERE id = $2
                   AND guild_id = $3`,
                [
                    message.id,
                    requestId,
                    interaction.guildId
                ]
            );
        } catch (error) {
            if (message) {
                await message.delete().catch(() => {});
            }

            await pool.query(
                `DELETE FROM championship_registration_requests
                 WHERE id = $1
                   AND guild_id = $2`,
                [requestId, interaction.guildId]
            );

            throw error;
        }

        return interaction.reply({
            content: `✅ Sua solicitação #${requestId} foi enviada para análise da Direção de Eventos.`,
            ephemeral: true
        });
    }
            }
