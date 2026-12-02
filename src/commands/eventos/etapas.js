
import {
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

    const championshipId = interaction.options.getInteger('campeonato');
    const roundNumber = interaction.options.getInteger('numero');
    const name = interaction.options.getString('nome');
    const dateText = interaction.options.getString('data');
    const description = interaction.options.getString('descricao') || '';

    const championship = await getChampionship(
        championshipId,
        interaction.guildId,
        pool
    );

    if (!championship) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado neste servidor.',
            ephemeral: true
        });
    }

    const scheduledAt = parseScheduledDate(dateText);

    if (!scheduledAt || scheduledAt <= new Date()) {
        return interaction.reply({
            content: '❌ Data inválida ou no passado. Use DD/MM/AAAA HH:MM.',
            ephemeral: true
        });
    }

    const existingRound = await pool.query(
        `SELECT id
         FROM championship_rounds
         WHERE championship_id = $1
           AND round_number = $2`,
        [championshipId, roundNumber]
    );

    if (existingRound.rows.length > 0) {
        return interaction.reply({
            content: `❌ A etapa ${roundNumber} já existe neste campeonato.`,
            ephemeral: true
        });
    }

    await pool.query(
        `ALTER TABLE championship_rounds
         ADD COLUMN IF NOT EXISTS discord_event_id TEXT`
    );

    await interaction.deferReply({ ephemeral: true });

    let round;

    try {
        const result = await pool.query(
            `INSERT INTO championship_rounds (
                championship_id,
                round_number,
                name,
                description,
                scheduled_at,
                status,
                created_by
            )
            VALUES ($1, $2, $3, $4, $5, 'scheduled', $6)
            RETURNING *`,
            [
                championshipId,
                roundNumber,
                name,
                description,
                scheduledAt,
                interaction.user.id
            ]
        );

        round = result.rows[0];

        const discordEvent = await interaction.guild.scheduledEvents.create({
            name: `${championship.name} | Etapa ${roundNumber}: ${name}`,
            description: description || `Etapa ${roundNumber} do campeonato ${championship.name}.`,
            scheduledStartTime: scheduledAt,
            scheduledEndTime: new Date(
                scheduledAt.getTime() + 3 * 60 * 60 * 1000
            ),
            privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
            entityType: GuildScheduledEventEntityType.External,
            entityMetadata: {
                location: 'Evento PITLANE F1'
            }
        });

        await pool.query(
            `UPDATE championship_rounds
             SET discord_event_id = $1
             WHERE id = $2`,
            [discordEvent.id, round.id]
        );

        return interaction.editReply({
            content:
                `✅ Etapa criada com sucesso!\n\n` +
                `**Campeonato:** ${championship.name}\n` +
                `**Etapa:** ${roundNumber} — ${name}\n` +
                `**Data:** <t:${Math.floor(scheduledAt.getTime() / 1000)}:F>\n` +
                `**Evento oficial do Discord:** criado.`
        });
    } catch (error) {
        console.error('[PITLANE F1] Erro ao criar etapa:', error);

        if (round) {
            await pool.query(
                `DELETE FROM championship_rounds WHERE id = $1`,
                [round.id]
            ).catch(() => {});
        }

        return interaction.editReply({
            content: '❌ Não foi possível criar a etapa ou seu evento no Discord. Verifique os logs.'
        });
    }
}

export async function listarEtapas(interaction) {
    const championshipId = interaction.options.getInteger('campeonato');

    const championship = await getChampionship(
        championshipId,
        interaction.guildId,
        pool
    );

    if (!championship) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado neste servidor.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `SELECT id, round_number, name, scheduled_at, status
         FROM championship_rounds
         WHERE championship_id = $1
         ORDER BY round_number ASC`,
        [championshipId]
    );

    if (result.rows.length === 0) {
        return interaction.reply({
            content: '📋 Este campeonato ainda não possui etapas.',
            ephemeral: true
        });
    }

    const lines = result.rows.map(round => {
        const timestamp = Math.floor(
            new Date(round.scheduled_at).getTime() / 1000
        );

        return (
            `**Etapa ${round.round_number}: ${round.name}**\n` +
            `ID: \`${round.id}\` • <t:${timestamp}:F>\n` +
            `Status: \`${round.status}\``
        );
    });

    return interaction.reply({
        content:
            `🏁 **Etapas — ${championship.name}**\n\n` +
            lines.join('\n\n'),
        ephemeral: true
    });
}

export async function removerEtapa(interaction) {
    if (!(await requireManager(interaction))) return;

    const championshipId = interaction.options.getInteger('campeonato');
    const roundId = interaction.options.getInteger('etapa');

    const championship = await getChampionship(
        championshipId,
        interaction.guildId,
        pool
    );

    if (!championship) {
        return interaction.reply({
            content: '❌ Campeonato não encontrado neste servidor.',
            ephemeral: true
        });
    }

    const result = await pool.query(
        `SELECT *
         FROM championship_rounds
         WHERE id = $1
           AND championship_id = $2`,
        [roundId, championshipId]
    );

    const round = result.rows[0];

    if (!round) {
        return interaction.reply({
            content: '❌ Etapa não encontrada neste campeonato.',
            ephemeral: true
        });
    }

    await interaction.deferReply({ ephemeral: true });

    const clientEventDeleted = await deleteDiscordEvent(
        interaction.guild,
        round.discord_event_id
    );

    if (!clientEventDeleted) {
        return interaction.editReply({
            content: '❌ Não consegui excluir o evento do Discord. A etapa foi mantida no banco de dados.'
        });
    }

    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        await client.query(
            `DELETE FROM championship_results
             WHERE round_id = $1`,
            [roundId]
        );

        await client.query(
            `DELETE FROM championship_rounds
             WHERE id = $1
               AND championship_id = $2`,
            [roundId, championshipId]
        );

        await client.query('COMMIT');

        return interaction.editReply({
            content:
                `✅ Etapa **${round.round_number}: ${round.name}** removida.\n` +
                'Os resultados associados também foram excluídos.'
        });
    } catch (error) {
        await client.query('ROLLBACK');

        console.error('[PITLANE F1] Erro ao remover etapa:', error);

        return interaction.editReply({
            content: '❌ Ocorreu um erro ao remover a etapa.'
        });
    } finally {
        client.release();
    }
}
