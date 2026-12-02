
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';
import {
    requireManager,
    getChampionship
} from './auxiliares.js';

export async function inscreverPiloto(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const usuario = interaction.options.getUser('membro');
    const nome = interaction.options.getString('nome') || usuario.username;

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
        `INSERT INTO championship_drivers
            (championship_id, guild_id, user_id, display_name)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (championship_id, user_id) DO NOTHING
         RETURNING *`,
        [
            campeonatoId,
            interaction.guildId,
            usuario.id,
            nome
        ]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '⚠️ Esse piloto já está inscrito no campeonato.',
            ephemeral: true
        });
    }

    const embed = new EmbedBuilder()
        .setColor(0x27AE60)
        .setTitle('🏎️ Piloto inscrito')
        .setDescription(
            `${usuario} foi inscrito no campeonato **${campeonato.name}**.`
        )
        .addFields({
            name: 'Nick registrado',
            value: nome
        })
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function listarPilotos(interaction) {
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
        `SELECT user_id, display_name
         FROM championship_drivers
         WHERE championship_id = $1
         ORDER BY display_name ASC`,
        [campeonatoId]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '📋 Nenhum piloto inscrito nesse campeonato.',
            ephemeral: true
        });
    }

    const descricao = result.rows.map((piloto, index) =>
        `${index + 1}. **${piloto.display_name}** — <@${piloto.user_id}>`
    ).join('\n');

    const embed = new EmbedBuilder()
        .setColor(0x3498DB)
        .setTitle(`🏎️ Pilotos — ${campeonato.name}`)
        .setDescription(descricao)
        .setFooter({
            text: `Total de pilotos: ${result.rows.length}`
        })
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}

export async function removerPiloto(interaction) {
    if (!(await requireManager(interaction))) return;

    const campeonatoId = interaction.options.getInteger('campeonato');
    const usuario = interaction.options.getUser('membro');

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
        `DELETE FROM championship_drivers
         WHERE championship_id = $1
           AND guild_id = $2
           AND user_id = $3
         RETURNING *`,
        [
            campeonatoId,
            interaction.guildId,
            usuario.id
        ]
    );

    if (!result.rows.length) {
        return interaction.reply({
            content: '❌ Esse piloto não está inscrito no campeonato.',
            ephemeral: true
        });
    }

    const embed = new EmbedBuilder()
        .setColor(0xE74C3C)
        .setTitle('🗑️ Piloto removido')
        .setDescription(
            `${usuario} foi removido do campeonato **${campeonato.name}**.`
        )
        .setTimestamp();

    return interaction.reply({ embeds: [embed] });
}
