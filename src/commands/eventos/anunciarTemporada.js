
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';
import { requireManager } from './auxiliares.js';

export async function anunciarTemporada(interaction) {
    if (!(await requireManager(interaction))) return;

    const temporadaId = interaction.options.getInteger('temporada');
    const jogo = interaction.options.getString('jogo');

    await interaction.deferReply();

    try {
        const temporadaResult = await pool.query(
            `SELECT id, name, year
             FROM championship_seasons
             WHERE id = $1
               AND guild_id = $2`,
            [temporadaId, interaction.guildId]
        );

        if (!temporadaResult.rows.length) {
            return interaction.editReply(
                '❌ Não encontrei essa temporada neste servidor.'
            );
        }

        const temporada = temporadaResult.rows[0];

        const campeonatosResult = await pool.query(
            `SELECT
                c.id,
                c.name,
                c.championship_type,
                cr.round_number,
                cr.name AS round_name
             FROM championships c
             LEFT JOIN championship_rounds cr
                ON cr.championship_id = c.id
             WHERE c.season_id = $1
               AND c.guild_id = $2
             ORDER BY c.id ASC, cr.round_number ASC`,
            [temporadaId, interaction.guildId]
        );

        if (!campeonatosResult.rows.length) {
            return interaction.editReply(
                '⚠️ Essa temporada ainda não possui campeonatos cadastrados. Nenhum anúncio foi publicado.'
            );
        }

        const campeonatos = new Map();

        for (const row of campeonatosResult.rows) {
            if (!campeonatos.has(row.id)) {
                campeonatos.set(row.id, {
                    name: row.name,
                    type: row.championship_type,
                    rounds: []
                });
            }

            if (row.round_name) {
                campeonatos.get(row.id).rounds.push({
                    number: row.round_number,
                    name: row.round_name
                });
            }
        }

        const totalEtapas = [...campeonatos.values()]
            .reduce((total, campeonato) => total + campeonato.rounds.length, 0);

        if (totalEtapas === 0) {
            return interaction.editReply(
                '⚠️ Os campeonatos desta temporada ainda não possuem etapas cadastradas. Nenhum anúncio foi publicado.'
            );
        }

        const formatos = new Set(
            [...campeonatos.values()].map(campeonato => campeonato.type)
        );

        let formatoGeral;

        if (formatos.size === 1) {
            formatoGeral = formatos.has('solo')
                ? 'Individual'
                : 'Por equipes';
        } else {
            formatoGeral = 'Formatos variados';
        }

        const embed = new EmbedBuilder()
            .setColor(0x00FF00)
            .setTitle(`🏁 ${temporada.name} — ${temporada.year}`)
            .setDescription(
                'Uma nova temporada da PITLANE F1 está chegando!\n\n' +
                'Confira os campeonatos e suas respectivas etapas:'
            )
            .addFields(
                {
                    name: '🎮 Jogo',
                    value: jogo,
                    inline: true
                },
                {
                    name: '🏆 Formato',
                    value: formatoGeral,
                    inline: true
                },
                {
                    name: '📋 Campeonatos',
                    value: `${campeonatos.size}`,
                    inline: true
                }
            );

        for (const campeonato of campeonatos.values()) {
            const formato = campeonato.type === 'solo'
                ? 'Individual'
                : 'Por equipes';

            const etapasTexto = campeonato.rounds.length
                ? campeonato.rounds.map(etapa =>
                    `**Etapa ${etapa.number}:** ${etapa.name}`
                ).join('\n')
                : 'Nenhuma etapa cadastrada.';

            const blocos = [];
            let blocoAtual = '';

            for (const linha of etapasTexto.split('\n')) {
                if (
                    blocoAtual.length + linha.length + 1 > 1000 &&
                    blocoAtual
                ) {
                    blocos.push(blocoAtual);
                    blocoAtual = '';
                }

                blocoAtual += `${blocoAtual ? '\n' : ''}${linha}`;
            }

            if (blocoAtual) blocos.push(blocoAtual);

            blocos.forEach((bloco, index) => {
                embed.addFields({
                    name: index === 0
                        ? `🏎️ ${campeonato.name} — ${formato}`
                        : `🏎️ ${campeonato.name} — Continuação`,
                    value: bloco
                });
            });
        }

        embed
            .setFooter({
                text: 'PITLANE F1 • Prepare-se para acelerar!'
            })
            .setTimestamp();

        return interaction.editReply({
            content: '@everyone',
            embeds: [embed],
            allowedMentions: {
                parse: ['everyone']
            }
        });

    } catch (error) {
        console.error(
            '[PITLANE F1] Erro ao anunciar temporada:',
            error
        );

        return interaction.editReply(
            '❌ Ocorreu um erro ao montar o anúncio da temporada.'
        );
    }
          }
