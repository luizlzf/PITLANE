
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';

export async function consultarStatus(interaction) {
    await interaction.deferReply();

    try {
        const guildId = interaction.guildId;

        const [
            temporadas,
            campeonatos,
            pilotos,
            equipes,
            etapas,
            campeoes
        ] = await Promise.all([
            pool.query(
                `SELECT
                    COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE status = 'active') AS ativas
                 FROM championship_seasons
                 WHERE guild_id = $1`,
                [guildId]
            ),

            pool.query(
                `SELECT
                    COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE c.status = 'active') AS ativos
                 FROM championships c
                 WHERE c.guild_id = $1`,
                [guildId]
            ),

            pool.query(
                `SELECT COUNT(*) AS total
                 FROM championship_drivers
                 WHERE guild_id = $1`,
                [guildId]
            ),

            pool.query(
                `SELECT COUNT(*) AS total
                 FROM championship_teams t
                 INNER JOIN championships c
                    ON c.id = t.championship_id
                 WHERE c.guild_id = $1`,
                [guildId]
            ),

            pool.query(
                `SELECT
                    COUNT(*) AS total,
                    COUNT(*) FILTER (WHERE r.status = 'finished') AS finalizadas
                 FROM championship_rounds r
                 INNER JOIN championships c
                    ON c.id = r.championship_id
                 WHERE c.guild_id = $1`,
                [guildId]
            ),

            pool.query(
                `SELECT COUNT(*) AS total
                 FROM championship_champions cc
                 INNER JOIN championships c
                    ON c.id = cc.championship_id
                 WHERE c.guild_id = $1`,
                [guildId]
            )
        ]);

        const temporada = temporadas.rows[0];
        const campeonato = campeonatos.rows[0];
        const etapa = etapas.rows[0];

        const totalEtapas = Number(etapa.total);
        const etapasFinalizadas = Number(etapa.finalizadas);

        const embed = new EmbedBuilder()
            .setColor('#E10600')
            .setTitle('🏁 Painel geral de eventos')
            .setDescription(
                'Resumo dos campeonatos cadastrados no servidor.'
            )
            .addFields(
                {
                    name: '🏆 Temporadas',
                    value:
                        `Total: **${temporada.total}**\n` +
                        `Ativas: **${temporada.ativas}**`,
                    inline: true
                },
                {
                    name: '🏎️ Campeonatos',
                    value:
                        `Total: **${campeonato.total}**\n` +
                        `Ativos: **${campeonato.ativos}**`,
                    inline: true
                },
                {
                    name: '🏁 Etapas',
                    value:
                        `Total: **${totalEtapas}**\n` +
                        `Finalizadas: **${etapasFinalizadas}**\n` +
                        `Pendentes: **${totalEtapas - etapasFinalizadas}**`,
                    inline: true
                },
                {
                    name: '👤 Pilotos inscritos',
                    value: `**${pilotos.rows[0].total}**`,
                    inline: true
                },
                {
                    name: '🏢 Equipes cadastradas',
                    value: `**${equipes.rows[0].total}**`,
                    inline: true
                },
                {
                    name: '🥇 Campeões declarados',
                    value: `**${campeoes.rows[0].total}**`,
                    inline: true
                }
            )
            .setFooter({
                text: 'PITLANE F1 • Painel de gerenciamento'
            })
            .setTimestamp();

        return interaction.editReply({
            embeds: [embed]
        });

    } catch (error) {
        console.error('[EVENTOS STATUS]', error);

        return interaction.editReply(
            '❌ Não foi possível consultar o status dos eventos.'
        );
    }
          }
  
