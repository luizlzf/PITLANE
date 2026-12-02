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

// BOTÕES DE ANÁLISE DA DIREÇÃO
async function analisarSolicitacao(interaction, requestId, decision) {
    if (!(await requireManager(interaction))) return;

    const connection = await pool.connect();

    let request;

    try {
        await connection.query('BEGIN');

        const result = await connection.query(
            `SELECT
                r.*,
                c.name AS championship_name
             FROM championship_registration_requests r
             INNER JOIN championships c
                ON c.id = r.championship_id
             WHERE r.id = $1
               AND r.guild_id = $2
             FOR UPDATE OF r`,
            [requestId, interaction.guildId]
        );

        request = result.rows[0];

        if (!request) {
            await connection.query('ROLLBACK');

            return interaction.reply({
                content: '❌ Solicitação não encontrada.',
                ephemeral: true
            });
        }

        if (request.status !== 'pending') {
            await connection.query('ROLLBACK');

            return interaction.reply({
                content: '⚠️ Essa solicitação já foi analisada.',
                ephemeral: true
            });
        }

        if (decision === 'aprovar') {
            // CONFERIR SE O PILOTO JÁ ESTÁ INSCRITO
            const existing = await connection.query(
                `SELECT id
                 FROM championship_drivers
                 WHERE championship_id = $1
                   AND user_id = $2`,
                [request.championship_id, request.user_id]
            );

            if (existing.rows.length > 0) {
                await connection.query('ROLLBACK');

                return interaction.reply({
                    content: '⚠️ Esse membro já está inscrito no campeonato. A solicitação continua pendente.',
                    ephemeral: true
                });
            }

            // CADASTRAR PILOTO AUTOMATICAMENTE
            await connection.query(
                `INSERT INTO championship_drivers (
                    championship_id,
                    guild_id,
                    user_id,
                    display_name
                )
                VALUES ($1, $2, $3, $4)`,
                [
                    request.championship_id,
                    interaction.guildId,
                    request.user_id,
                    request.game_nick
                ]
            );

            await connection.query(
                `UPDATE championship_registration_requests
                 SET status = 'approved',
                     reviewed_by = $1,
                     reviewed_at = CURRENT_TIMESTAMP
                 WHERE id = $2`,
                [interaction.user.id, requestId]
            );
        } else {
            // REGISTRAR RECUSA
            await connection.query(
                `UPDATE championship_registration_requests
                 SET status = 'rejected',
                     reviewed_by = $1,
                     reviewed_at = CURRENT_TIMESTAMP
                 WHERE id = $2`,
                [interaction.user.id, requestId]
            );
        }

        await connection.query('COMMIT');
    } catch (error) {
        await connection.query('ROLLBACK').catch(() => {});
        throw error;
    } finally {
        connection.release();
    }

    // ATUALIZAR EMBED DA SOLICITAÇÃO
    const embed = EmbedBuilder.from(interaction.message.embeds[0]);

    const fields = embed.data.fields ?? [];

    const updatedFields = fields.map(field => {
        if (field.name === 'Situação') {
            return {
                ...field,
                value: decision === 'aprovar'
                    ? `🟢 Aprovada por <@${interaction.user.id}>`
                    : `🔴 Recusada por <@${interaction.user.id}>`
            };
        }

        return field;
    });

    embed
        .setColor(decision === 'aprovar' ? 0x27AE60 : 0xE74C3C)
        .setFields(updatedFields);

    const disabledButtons = new ActionRowBuilder()
        .addComponents(
            new ButtonBuilder()
                .setCustomId(`eventos:inscricao:aprovar:${requestId}`)
                .setLabel('Aprovar')
                .setEmoji('✅')
                .setStyle(ButtonStyle.Success)
                .setDisabled(true),

            new ButtonBuilder()
                .setCustomId(`eventos:inscricao:recusar:${requestId}`)
                .setLabel('Recusar')
                .setEmoji('❌')
                .setStyle(ButtonStyle.Danger)
                .setDisabled(true)
        );

    await interaction.update({
        embeds: [embed],
        components: [disabledButtons]
    });

    // AVISAR O MEMBRO NO CANAL DE SOLICITAÇÕES
    const resultText = decision === 'aprovar'
        ? `✅ <@${request.user_id}>, sua inscrição no campeonato **${request.championship_name}** foi aprovada!`
        : `❌ <@${request.user_id}>, sua solicitação para o campeonato **${request.championship_name}** foi recusada.`;

    await interaction.followUp({
        content: resultText,
        allowedMentions: {
            users: [request.user_id]
        }
    }).catch(() => {});
}

// COMPONENTES: BOTÕES, MENU E FORMULÁRIO
export async function handleComponent(interaction) {
    const customId = interaction.customId;

    // BOTÃO APROVAR
    if (customId.startsWith('eventos:inscricao:aprovar:')) {
        const requestId = customId.split(':').pop();

        return analisarSolicitacao(
            interaction,
            requestId,
            'aprovar'
        );
    }

    // BOTÃO RECUSAR
    if (customId.startsWith('eventos:inscricao:recusar:')) {
        const requestId = customId.split(':').pop();

        return analisarSolicitacao(
            interaction,
            requestId,
            'recusar'
        );
    }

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

        // LER FORMULÁRIO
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

        // SALVAR SOLICITAÇÃO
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

        const buttons = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId(`eventos:inscricao:aprovar:${requestId}`)
                    .setLabel('Aprovar')
                    .setEmoji('✅')
                    .setStyle(ButtonStyle.Success),

                new ButtonBuilder()
                    .setCustomId(`eventos:inscricao:recusar:${requestId}`)
                    .setLabel('Recusar')
                    .setEmoji('❌')
                    .setStyle(ButtonStyle.Danger)
            );

        let message;

        try {
            message = await requestsChannel.send({
                embeds: [embed],
                components: [buttons]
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
