
import {
    EmbedBuilder,
    GuildScheduledEventEntityType,
    GuildScheduledEventPrivacyLevel
} from 'discord.js';

import { pool } from '../../database/database.js';

import {
    requireManager,
    getChampionship,
    parseScheduledDate,
    deleteDiscordEvent
} from './auxiliares.js';

export async function criarEtapa(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const nome = interaction.options.getString('nome');
    const descricao = interaction.options.getString('descricao') || '';
    const dataTexto = interaction.options.getString('data');

    const data = parseScheduledDate(dataTexto);

    if (!data || data <= new Date()) {
        return interaction.reply({
            content: '❌ Data inválida ou no passado. Use DD/MM/AAAA HH:MM.',
            ephemeral: true
        });
    }

    const campeonato = await getChampionship(
        campeonatoId,
        interaction.guildId,
        pool
    );

    if (!campeonato) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado.',
            ephemeral: true
        });
    }

    await interaction.deferReply();

    const client = await pool.connect();
    let transactionStarted = false;
    let discordEventId = null;

    try {
        await client.query(`
            ALTER TABLE championship_rounds
            ADD COLUMN IF NOT EXISTS discord_event_id TEXT
        `);

        await client.query('BEGIN');
        transactionStarted = true;

        const numberResult = await client.query(
            `SELECT COALESCE(MAX(round_number), 0) + 1 AS next_number
             FROM championship_rounds
             WHERE championship_id = $1`,
            [campeonatoId]
        );

        const roundNumber = Number(numberResult.rows[0].next_number);

        const roundResult = await client.query(
            `INSERT INTO championship_rounds
                (championship_id, round_number, name, description, scheduled_at, status, created_by)
             VALUES ($1, $2, $3, $4, $5, 'scheduled', $6)
             RETURNING *`,
            [
                campeonatoId,
                roundNumber,
                nome,
                descricao,
                data,
                interaction.user.id
            ]
        );

        const etapa = roundResult.rows[0];

        await client.query('COMMIT');
        transactionStarted = false;

        try {
            const scheduledEvent = await interaction.guild.scheduledEvents.create({
                name: `${campeonato.name} | Etapa ${roundNumber}: ${nome}`,
                description: descricao || `Etapa ${roundNumber} do campeonato ${campeonato.name}.`,
                scheduledStartTime: data,
                scheduledEndTime: new Date(data.getTime() + 3 * 60 * 60 * 1000),
                privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
                entityType: GuildScheduledEventEntityType.External,
                entityMetadata: {
                    location: 'Evento PITLANE F1'
                }
            });

            discordEventId = scheduledEvent.id;

            await pool.query(
                `UPDATE championship_rounds
                 SET discord_event_id = $1
                 WHERE id = $2`,
                [discordEventId, etapa.id]
            );

        } catch (eventError) {
            console.error(
                '[PITLANE F1] Não foi possível criar o evento do Discord:',
                eventError
            );
        }

        const embed = new EmbedBuilder()
            .setColor(0x27AE60)
            .setTitle('🏁 Etapa criada')
            .setDescription(
                `A etapa **${nome}** foi criada no campeonato **${campeonato.name}**.`
            )
            .addFields(
                {
                    name: 'Etapa',
                    value: String(roundNumber),
                    inline: true
                },
                {
                    name: 'ID',
                    value: String(etapa.id),
                    inline: true
                },
                {
                    name: 'Data',
                    value: `<t:${Math.floor(data.getTime() / 1000)}:F>`
                },
                {
                    name: 'Evento oficial do Discord',
                    value: discordEventId
                        ? '✅ Criado com sucesso.'
                        : '⚠️ Não foi possível criar. A etapa foi salva no banco.'
                }
            )
            .setTimestamp();

        return interaction.editReply({ embeds: [embed] });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK').catch(() => {});
        }

        console.error('[PITLANE F1] Erro ao criar etapa:', error);

        return interaction.editReply(
            '❌ Ocorreu um erro ao criar a etapa.'
        );

    } finally {
        client.release();
    }
}

export async function listarEtapas(interaction) {
    const campeonatoId = interaction.options.getInteger('campeonato');

    const campeonato = await getChampionship(
        campeonatoId,
        interaction.guildId,
        pool
    );

    if (!campeonato) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `SELECT *
         FROM championship_rounds
         WHERE championship_id = $1
         ORDER BY round_number ASC`,
        [campeonatoId]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '📋 Nenhuma etapa cadastrada nesse campeonato.',
            ephemeral: true
        });
    }

    const descricao = result.rows.map(etapa => {
        const timestamp = Math.floor(
            new Date(etapa.scheduled_at).getTime() / 1000
        );

        return (
            `**Etapa ${etapa.round_number} — ${etapa.name}**\n` +
            `ID: ${etapa.id}\n` +
            `Data: <t:${timestamp}:F>\n` +
            `Status: ${etapa.status}`
        );
    }).join('\n\n');

    const embed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle(`📅 Etapas — ${campeonato.name}`)
        .setDescription(descricao)
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function removerEtapa(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const etapaId = interaction.options.getInteger('etapa');

    await interaction.deferReply({ ephemeral: true });

    const client = await pool.connect();
    let transactionStarted = false;
    let discordEventId = null;

    try {
        await client.query(`
            ALTER TABLE championship_rounds
            ADD COLUMN IF NOT EXISTS discord_event_id TEXT
        `);

        await client.query('BEGIN');
        transactionStarted = true;

        const etapaResult = await client.query(
            `SELECT cr.*
             FROM championship_rounds cr
             INNER JOIN championships c
                ON c.id = cr.championship_id
             WHERE cr.id = $1
               AND cr.championship_id = $2
               AND c.guild_id = $3
             FOR UPDATE OF cr`,
            [etapaId, campeonatoId, interaction.guildId]
        );

        if (!etapaResult.rows.length) {
            await client.query('ROLLBACK');
            transactionStarted = false;

            return interaction.editReply(
                '❌ Etapa não encontrada nesse campeonato.'
            );
        }

        const etapa = etapaResult.rows[0];
        discordEventId = etapa.discord_event_id;

        await client.query(
            `DELETE FROM championship_results
             WHERE round_id = $1`,
            [etapaId]
        );

        await client.query(
            `DELETE FROM championship_rounds
             WHERE id = $1`,
            [etapaId]
        );

        await client.query('COMMIT');
        transactionStarted = false;

        const eventDeleted = await deleteDiscordEvent(
            interaction.guild,
            discordEventId
        );

        const embed = new EmbedBuilder()
            .setColor(0xE74C3C)
            .setTitle('🗑️ Etapa removida')
            .setDescription(
                `A etapa **${etapa.name}** foi removida, incluindo seus resultados.`
            )
            .addFields({
                name: 'Evento do Discord',
                value: eventDeleted
                    ? 'Evento associado removido ou inexistente.'
                    : '⚠️ Não foi possível remover o evento associado.'
            })
            .setTimestamp();

        return interaction.editReply({ embeds: [embed] });

    } catch (error) {
        if (transactionStarted) {
            await client.query('ROLLBACK').catch(() => {});
        }

        console.error('[PITLANE F1] Erro ao remover etapa:', error);

        return interaction.editReply(
            '❌ Ocorreu um erro ao remover a etapa.'
        );

    } finally {
        client.release();
    }
          }
