
import { EmbedBuilder } from 'discord.js';
import { pool } from '../../database/database.js';

const MANAGER_ROLE = '🎪 Diretor de Eventos';

export async function declararCampeaoTemporada(interaction) {
    const membro = interaction.member;

    const isManager = membro.roles.cache.some(
        role => role.name === MANAGER_ROLE
    );

    if (!isManager) {
        return interaction.reply({
            content: 'Você não tem permissão para declarar campeões.',
            ephemeral: true
        });
    }

    await interaction.deferReply();

    const temporadaId = interaction.options.getInteger('temporada');
    const campeonatoId = interaction.options.getInteger('campeonato');

    const client = await pool.connect();
    let transactionOpen = false;
    let committed = false;

    try {
        await client.query('BEGIN');
        transactionOpen = true;

        // Verifica o campeonato e bloqueia alterações concorrentes
        const campeonatoResult = await client.query(
            `SELECT
                c.id,
                c.name AS championship_name,
                c.championship_type,
                s.name AS season_name,
                s.year
             FROM championships c
             INNER JOIN championship_seasons s
                ON s.id = c.season_id
             WHERE c.id = $1
                AND s.id = $2
                AND c.guild_id = $3
                AND s.guild_id = $3
             FOR UPDATE OF c`,
            [campeonatoId, temporadaId, interaction.guildId]
        );

        if (campeonatoResult.rowCount === 0) {
            await client.query('ROLLBACK');
            transactionOpen = false;

            return interaction.editReply(
                'Temporada ou campeonato não encontrado neste servidor.'
            );
        }

        const campeonato = campeonatoResult.rows[0];

        // Impede uma segunda declaração
        const jaDeclarado = await client.query(
            `SELECT id, winner_name, declared_at
             FROM championship_champions
             WHERE championship_id = $1`,
            [campeonatoId]
        );

        if (jaDeclarado.rowCount > 0) {
            await client.query('ROLLBACK');
            transactionOpen = false;

            const registro = jaDeclarado.rows[0];

            return interaction.editReply(
                `Este campeonato já possui um campeão declarado: **${registro.winner_name}**.\n` +
                `Declaração realizada em: <t:${Math.floor(
                    new Date(registro.declared_at).getTime() / 1000
                )}:F>.`
            );
        }

        let vencedor;
        let pontos;
        let vitorias;
        let tipoCampeao;
        let championUserId = null;
        let championTeamId = null;

        if (campeonato.championship_type === 'solo') {
            // Classificação individual
            const result = await client.query(
                `SELECT
                    d.id,
                    d.user_id,
                    d.display_name,
                    SUM(r.points) AS total_points,
                    COUNT(r.id) FILTER (
                        WHERE r.position = 1 AND r.present = TRUE
                    ) AS victories
                 FROM championship_drivers d
                 INNER JOIN championship_results r
                    ON r.driver_id = d.id
                 INNER JOIN championship_rounds cr
                    ON cr.id = r.round_id
                 WHERE d.championship_id = $1
                    AND cr.championship_id = $1
                 GROUP BY d.id, d.user_id, d.display_name
                 ORDER BY
                    SUM(r.points) DESC,
                    COUNT(r.id) FILTER (
                        WHERE r.position = 1 AND r.present = TRUE
                    ) DESC,
                    d.display_name ASC`,
                [campeonatoId]
            );

            if (result.rowCount === 0) {
                await client.query('ROLLBACK');
                transactionOpen = false;

                return interaction.editReply(
                    'Não é possível declarar um campeão: ainda não existem resultados registrados neste campeonato.'
                );
            }

            const primeiro = result.rows[0];

            const empate = result.rows.filter(piloto =>
                Number(piloto.total_points) === Number(primeiro.total_points) &&
                Number(piloto.victories) === Number(primeiro.victories)
            );

            if (empate.length > 1) {
                await client.query('ROLLBACK');
                transactionOpen = false;

                const nomes = empate
                    .map(piloto => piloto.display_name)
                    .join(', ');

                return interaction.editReply(
                    `🏁 **Empate na liderança!**\n` +
                    `Os seguintes pilotos estão empatados: ${nomes}.\n` +
                    'Nenhum campeão foi declarado.'
                );
            }

            vencedor = `<@${primeiro.user_id}>`;
            pontos = Number(primeiro.total_points);
            vitorias = Number(primeiro.victories);
            tipoCampeao = 'Campeão de pilotos';
            championUserId = primeiro.user_id;

        } else if (campeonato.championship_type === 'team') {
            // Classificação de equipes
            const result = await client.query(
                `SELECT
                    t.id,
                    t.name,
                    SUM(r.points) AS total_points,
                    COUNT(r.id) FILTER (
                        WHERE r.position = 1 AND r.present = TRUE
                    ) AS victories
                 FROM championship_teams t
                 INNER JOIN championship_results r
                    ON r.team_id = t.id
                 INNER JOIN championship_rounds cr
                    ON cr.id = r.round_id
                 WHERE t.championship_id = $1
                    AND cr.championship_id = $1
                 GROUP BY t.id, t.name
                 ORDER BY
                    SUM(r.points) DESC,
                    COUNT(r.id) FILTER (
                        WHERE r.position = 1 AND r.present = TRUE
                    ) DESC,
                    t.name ASC`,
                [campeonatoId]
            );

            if (result.rowCount === 0) {
                await client.query('ROLLBACK');
                transactionOpen = false;

                return interaction.editReply(
                    'Não é possível declarar uma campeã: ainda não existem resultados de equipes registrados neste campeonato.'
                );
            }

            const primeira = result.rows[0];

            const empate = result.rows.filter(equipe =>
                Number(equipe.total_points) === Number(primeira.total_points) &&
                Number(equipe.victories) === Number(primeira.victories)
            );

            if (empate.length > 1) {
                await client.query('ROLLBACK');
                transactionOpen = false;

                const nomes = empate
                    .map(equipe => equipe.name)
                    .join(', ');

                return interaction.editReply(
                    `🏁 **Empate na liderança!**\n` +
                    `As seguintes equipes estão empatadas: ${nomes}.\n` +
                    'Nenhuma campeã foi declarada.'
                );
            }

            vencedor = primeira.name;
            pontos = Number(primeira.total_points);
            vitorias = Number(primeira.victories);
            tipoCampeao = 'Campeã de construtores';
            championTeamId = primeira.id;

        } else {
            await client.query('ROLLBACK');
            transactionOpen = false;

            return interaction.editReply(
                'Formato de campeonato inválido.'
            );
        }

        // Registra oficialmente o campeão no banco
        await client.query(
            `INSERT INTO championship_champions (
                championship_id,
                championship_name,
                season_name,
                season_year,
                championship_type,
                champion_user_id,
                champion_team_id,
                winner_name,
                total_points,
                victories,
                declared_by
            ) VALUES (
                $1, $2, $3, $4, $5,
                $6, $7, $8, $9, $10, $11
            )`,
            [
                campeonato.id,
                campeonato.championship_name,
                campeonato.season_name,
                campeonato.year,
                campeonato.championship_type,
                championUserId,
                championTeamId,
                campeonato.championship_type === 'solo'
                    ? vencedor
                    : vencedor,
                pontos,
                vitorias,
                interaction.user.id
            ]
        );

        await client.query('COMMIT');
        transactionOpen = false;
        committed = true;

        // Publica o anúncio oficial
        const embed = new EmbedBuilder()
            .setColor('#E10600')
            .setTitle('🏆 CAMPEÃO DECLARADO!')
            .setDescription(
                `A temporada chegou ao fim e temos um vencedor!\n\n` +
                `**Temporada:** ${campeonato.season_name} ${campeonato.year}\n` +
                `**Campeonato:** ${campeonato.championship_name}\n` +
                `**Formato:** ${campeonato.championship_type === 'solo' ? 'Individual' : 'Por equipes'}\n\n` +
                `🏆 **${tipoCampeao}**\n${vencedor}`
            )
            .addFields(
                {
                    name: 'Pontuação final',
                    value: `${pontos} pontos`,
                    inline: true
                },
                {
                    name: 'Vitórias',
                    value: `${vitorias}`,
                    inline: true
                }
            )
            .setFooter({
                text: 'PITLANE F1 • Resultado oficial'
            })
            .setTimestamp();

        return interaction.editReply({
            content: '🏁 Resultado oficial do campeonato:',
            embeds: [embed]
        });

    } catch (error) {
        if (transactionOpen) {
            await client.query('ROLLBACK').catch(() => {});
        }

        console.error('[DECLARAR CAMPEÃO]', error);

        return interaction.editReply(
            committed
                ? 'O campeão foi registrado no banco, mas ocorreu um erro ao publicar o anúncio. Não tente declarar novamente.'
                : 'Ocorreu um erro ao calcular ou registrar o campeão do campeonato.'
        );

    } finally {
        client.release();
    }
}
