import {
    SlashCommandBuilder,
    EmbedBuilder,
    GuildScheduledEventEntityType,
    GuildScheduledEventPrivacyLevel
} from 'discord.js';

import { pool } from '../database/database.js';

const MANAGER_ROLE = '🎪 Diretor de Eventos';

function isManager(member) {
    return member.roles.cache.some(
        role => role.name === MANAGER_ROLE
    );
}

async function requireManager(interaction) {
    if (isManager(interaction.member)) return true;

    await interaction.reply({
        content: `Você precisa do cargo **${MANAGER_ROLE}** para realizar essa ação.`,
        ephemeral: true
    });

    return false;
}

async function getChampionship(championshipId, guildId) {
    const result = await pool.query(
        `SELECT *
         FROM championships
         WHERE id = $1 AND guild_id = $2`,
        [championshipId, guildId]
    );

    return result.rows[0] || null;
}

function parseScheduledDate(value) {
    const match = value.match(
        /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/
    );

    if (!match) return null;

    const [, day, month, year, hour, minute] = match;

    const date = new Date(
        Number(year),
        Number(month) - 1,
        Number(day),
        Number(hour),
        Number(minute)
    );

    if (
        date.getFullYear() !== Number(year) ||
        date.getMonth() !== Number(month) - 1 ||
        date.getDate() !== Number(day) ||
        date.getHours() !== Number(hour) ||
        date.getMinutes() !== Number(minute)
    ) {
        return null;
    }

    return date;
}

// Exclui o evento oficial do Discord, se existir.
async function deleteDiscordEvent(guild, eventId) {
    if (!eventId) return;

    try {
        const event = await guild.scheduledEvents.fetch(eventId);

        if (event) {
            await event.delete();
        }
    } catch (error) {
        if (error.code === 10070) return;
        throw error;
    }
}

export default {
    data: new SlashCommandBuilder()
        .setName('eventos')
        .setDescription('Gerenciamento de eventos e campeonatos')

        // TEMPORADA
        .addSubcommandGroup(group =>
            group
                .setName('temporada')
                .setDescription('Gerenciar temporadas')

                .addSubcommand(command =>
                    command
                        .setName('criar')
                        .setDescription('Criar uma temporada')
                        .addStringOption(option =>
                            option
                                .setName('nome')
                                .setDescription('Nome da temporada')
                                .setRequired(true)
                        )
                        .addIntegerOption(option =>
                            option
                                .setName('ano')
                                .setDescription('Ano da temporada')
                                .setRequired(true)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('remover')
                        .setDescription('Remover uma temporada e seus dados')
                        .addIntegerOption(option =>
                            option
                                .setName('temporada')
                                .setDescription('ID da temporada')
                                .setRequired(true)
                        )
                )
        )

        // CAMPEONATO
        .addSubcommandGroup(group =>
            group
                .setName('campeonato')
                .setDescription('Gerenciar campeonatos')

                .addSubcommand(command =>
                    command
                        .setName('criar')
                        .setDescription('Criar um campeonato')
                        .addStringOption(option =>
                            option
                                .setName('nome')
                                .setDescription('Nome do campeonato')
                                .setRequired(true)
                        )
                        .addIntegerOption(option =>
                            option
                                .setName('temporada')
                                .setDescription('ID da temporada')
                                .setRequired(true)
                        )
                        .addStringOption(option =>
                            option
                                .setName('tipo')
                                .setDescription('Formato do campeonato')
                                .setRequired(true)
                                .addChoices(
                                    { name: 'Individual', value: 'solo' },
                                    { name: 'Por equipes', value: 'team' }
                                )
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('listar')
                        .setDescription('Listar campeonatos')
                )

                .addSubcommand(command =>
                    command
                        .setName('remover')
                        .setDescription('Remover um campeonato e seus dados')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                )
        )
        
        // PILOTO
        .addSubcommandGroup(group =>
            group
                .setName('piloto')
                .setDescription('Gerenciar pilotos')

                .addSubcommand(command =>
                    command
                        .setName('inscrever')
                        .setDescription('Inscrever um piloto')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                        .addUserOption(option =>
                            option
                                .setName('membro')
                                .setDescription('Piloto')
                                .setRequired(true)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('listar')
                        .setDescription('Listar pilotos inscritos')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('remover')
                        .setDescription('Remover um piloto')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                        .addUserOption(option =>
                            option
                                .setName('membro')
                                .setDescription('Piloto')
                                .setRequired(true)
                        )
                )
        )

        // EQUIPE
        .addSubcommandGroup(group =>
            group
                .setName('equipe')
                .setDescription('Gerenciar equipes')

                .addSubcommand(command =>
                    command
                        .setName('criar')
                        .setDescription('Criar uma equipe')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                        .addStringOption(option =>
                            option
                                .setName('nome')
                                .setDescription('Nome da equipe')
                                .setRequired(true)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('listar')
                        .setDescription('Listar equipes')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('vincular')
                        .setDescription('Vincular piloto a uma equipe')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                        .addIntegerOption(option =>
                            option
                                .setName('equipe')
                                .setDescription('ID da equipe')
                                .setRequired(true)
                        )
                        .addUserOption(option =>
                            option
                                .setName('membro')
                                .setDescription('Piloto')
                                .setRequired(true)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('desvincular')
                        .setDescription('Desvincular piloto de uma equipe')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                        .addUserOption(option =>
                            option
                                .setName('membro')
                                .setDescription('Piloto')
                                .setRequired(true)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('remover')
                        .setDescription('Remover uma equipe')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                        .addIntegerOption(option =>
                            option
                                .setName('equipe')
                                .setDescription('ID da equipe')
                                .setRequired(true)
                        )
                )
        )
                               
        // ETAPA
        .addSubcommandGroup(group =>
            group
                .setName('etapa')
                .setDescription('Gerenciar etapas dos campeonatos')

                .addSubcommand(command =>
                    command
                        .setName('criar')
                        .setDescription('Criar uma etapa')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                        .addIntegerOption(option =>
                            option
                                .setName('numero')
                                .setDescription('Número da etapa')
                                .setRequired(true)
                        )
                        .addStringOption(option =>
                            option
                                .setName('nome')
                                .setDescription('Nome da etapa')
                                .setRequired(true)
                        )
                        .addStringOption(option =>
                            option
                                .setName('data')
                                .setDescription('Data: DD/MM/AAAA HH:MM')
                                .setRequired(true)
                        )
                        .addStringOption(option =>
                            option
                                .setName('descricao')
                                .setDescription('Descrição da etapa')
                                .setRequired(false)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('listar')
                        .setDescription('Listar etapas de um campeonato')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                )

                .addSubcommand(command =>
                    command
                        .setName('remover')
                        .setDescription('Remover uma etapa')
                        .addIntegerOption(option =>
                            option
                                .setName('campeonato')
                                .setDescription('ID do campeonato')
                                .setRequired(true)
                        )
                        .addIntegerOption(option =>
                            option
                                .setName('etapa')
                                .setDescription('ID da etapa')
                                .setRequired(true)
                        )
                )
        ),

    async execute(interaction) {
        const group = interaction.options.getSubcommandGroup();
        const subcommand = interaction.options.getSubcommand();

        try {
            // REMOVER TEMPORADA
            if (group === 'temporada' && subcommand === 'remover') {
                if (!(await requireManager(interaction))) return;

                const seasonId = interaction.options.getInteger('temporada');
                const client = await pool.connect();

                try {
                    await client.query('BEGIN');

                    const season = await client.query(
                        `SELECT id, name, year
                         FROM championship_seasons
                         WHERE id = $1 AND guild_id = $2`,
                        [seasonId, interaction.guildId]
                    );

                    if (!season.rows.length) {
                        await client.query('ROLLBACK');

                        return interaction.reply({
                            content: 'Temporada não encontrada.',
                            ephemeral: true
                        });
                    }

                    const championships = await client.query(
                        `SELECT id
                         FROM championships
                         WHERE season_id = $1 AND guild_id = $2`,
                        [seasonId, interaction.guildId]
                    );

                    const ids = championships.rows.map(row => row.id);

                    if (ids.length) {
                        const rounds = await client.query(
                            `SELECT id, discord_event_id
                             FROM championship_rounds
                             WHERE championship_id = ANY($1)`,
                            [ids]
                        );

                        for (const round of rounds.rows) {
                            await deleteDiscordEvent(
                                interaction.guild,
                                round.discord_event_id
                            );
                        }

                        await client.query(
                            `DELETE FROM championship_results
                             WHERE round_id IN (
                                SELECT id
                                FROM championship_rounds
                                WHERE championship_id = ANY($1)
                             )`,
                            [ids]
                        );

                        await client.query(
                            `DELETE FROM championship_team_drivers
                             WHERE team_id IN (
                                SELECT id
                                FROM championship_teams
                                WHERE championship_id = ANY($1)
                             )`,
                            [ids]
                        );

                        await client.query(
                            `DELETE FROM championship_teams
                             WHERE championship_id = ANY($1)`,
                            [ids]
                        );

                        await client.query(
                            `DELETE FROM championship_drivers
                             WHERE championship_id = ANY($1)`,
                            [ids]
                        );

                        await client.query(
                            `DELETE FROM championship_points
                             WHERE championship_id = ANY($1)`,
                            [ids]
                        );

                        await client.query(
                            `DELETE FROM championship_rounds
                             WHERE championship_id = ANY($1)`,
                            [ids]
                        );

                        await client.query(
                            `DELETE FROM championships
                             WHERE id = ANY($1)`,
                            [ids]
                        );
                    }

                    await client.query(
                        `DELETE FROM championship_seasons
                         WHERE id = $1 AND guild_id = $2`,
                        [seasonId, interaction.guildId]
                    );

                    await client.query('COMMIT');

                    return interaction.reply({
                        content:
                            `Temporada **${season.rows[0].name} (${season.rows[0].year})** ` +
                            `e seus campeonatos foram removidos.`
                    });
                } catch (error) {
                    await client.query('ROLLBACK');
                    throw error;
                } finally {
                    client.release();
                }
                            }
                                        
           
            // REMOVER CAMPEONATO
            if (group === 'campeonato' && subcommand === 'remover') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const client = await pool.connect();

                try {
                    await client.query('BEGIN');

                    const championship = await client.query(
                        `SELECT id, name
                         FROM championships
                         WHERE id = $1 AND guild_id = $2`,
                        [championshipId, interaction.guildId]
                    );

                    if (!championship.rows.length) {
                        await client.query('ROLLBACK');

                        return interaction.reply({
                            content: 'Campeonato não encontrado.',
                            ephemeral: true
                        });
                    }

                    const rounds = await client.query(
                        `SELECT id, discord_event_id
                         FROM championship_rounds
                         WHERE championship_id = $1`,
                        [championshipId]
                    );

                    for (const round of rounds.rows) {
                        await deleteDiscordEvent(
                            interaction.guild,
                            round.discord_event_id
                        );
                    }

                    await client.query(
                        `DELETE FROM championship_results
                         WHERE round_id IN (
                            SELECT id
                            FROM championship_rounds
                            WHERE championship_id = $1
                         )`,
                        [championshipId]
                    );

                    await client.query(
                        `DELETE FROM championship_team_drivers
                         WHERE team_id IN (
                            SELECT id
                            FROM championship_teams
                            WHERE championship_id = $1
                         )`,
                        [championshipId]
                    );

                    await client.query(
                        `DELETE FROM championship_teams
                         WHERE championship_id = $1`,
                        [championshipId]
                    );

                    await client.query(
                        `DELETE FROM championship_drivers
                         WHERE championship_id = $1`,
                        [championshipId]
                    );

                    await client.query(
                        `DELETE FROM championship_points
                         WHERE championship_id = $1`,
                        [championshipId]
                    );

                    await client.query(
                        `DELETE FROM championship_rounds
                         WHERE championship_id = $1`,
                        [championshipId]
                    );

                    await client.query(
                        `DELETE FROM championships
                         WHERE id = $1 AND guild_id = $2`,
                        [championshipId, interaction.guildId]
                    );

                    await client.query('COMMIT');

                    return interaction.reply({
                        content:
                            `Campeonato **${championship.rows[0].name}** ` +
                            `removido com seus dados e eventos agendados.`
                    });
                } catch (error) {
                    await client.query('ROLLBACK');
                    throw error;
                } finally {
                    client.release();
                }
            }

            // REMOVER EQUIPE
            if (group === 'equipe' && subcommand === 'remover') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const teamId = interaction.options.getInteger('equipe');

                const team = await pool.query(
                    `SELECT t.id, t.name
                     FROM championship_teams t
                     JOIN championships c ON c.id = t.championship_id
                     WHERE t.id = $1
                     AND t.championship_id = $2
                     AND c.guild_id = $3`,
                    [teamId, championshipId, interaction.guildId]
                );

                if (!team.rows.length) {
                    return interaction.reply({
                        content: 'Equipe não encontrada nesse campeonato.',
                        ephemeral: true
                    });
                }

                const client = await pool.connect();

                try {
                    await client.query('BEGIN');

                    await client.query(
                        `UPDATE championship_results
                         SET team_id = NULL
                         WHERE team_id = $1`,
                        [teamId]
                    );

                    await client.query(
                        `DELETE FROM championship_team_drivers
                         WHERE team_id = $1`,
                        [teamId]
                    );

                    await client.query(
                        `DELETE FROM championship_teams
                         WHERE id = $1`,
                        [teamId]
                    );

                    await client.query('COMMIT');

                    return interaction.reply({
                        content:
                            `Equipe **${team.rows[0].name}** removida. ` +
                            `Os pilotos continuam inscritos no campeonato.`
                    });
                } catch (error) {
                    await client.query('ROLLBACK');
                    throw error;
                } finally {
                    client.release();
                }
            }
            
            // REMOVER ETAPA
            if (group === 'etapa' && subcommand === 'remover') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const roundId = interaction.options.getInteger('etapa');

                const round = await pool.query(
                    `SELECT r.id, r.name, r.discord_event_id
                     FROM championship_rounds r
                     JOIN championships c ON c.id = r.championship_id
                     WHERE r.id = $1
                     AND r.championship_id = $2
                     AND c.guild_id = $3`,
                    [roundId, championshipId, interaction.guildId]
                );

                if (!round.rows.length) {
                    return interaction.reply({
                        content: 'Etapa não encontrada nesse campeonato.',
                        ephemeral: true
                    });
                }

                await deleteDiscordEvent(
                    interaction.guild,
                    round.rows[0].discord_event_id
                );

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
                         WHERE id = $1`,
                        [roundId]
                    );

                    await client.query('COMMIT');

                    return interaction.reply({
                        content:
                            `Etapa **${round.rows[0].name}** ` +
                            `e seus resultados foram removidos.`
                    });
                } catch (error) {
                    await client.query('ROLLBACK');
                    throw error;
                } finally {
                    client.release();
                }
            }

            // CRIAR TEMPORADA
            if (group === 'temporada' && subcommand === 'criar') {
                if (!(await requireManager(interaction))) return;

                const nome = interaction.options.getString('nome');
                const ano = interaction.options.getInteger('ano');

                const result = await pool.query(
                    `INSERT INTO championship_seasons
                     (guild_id, name, year, status, created_by)
                     VALUES ($1, $2, $3, 'active', $4)
                     RETURNING id`,
                    [
                        interaction.guildId,
                        nome,
                        ano,
                        interaction.user.id
                    ]
                );

                return interaction.reply({
                    content:
                        `Temporada **${nome} (${ano})** criada!\n` +
                        `ID: **${result.rows[0].id}**`
                });
            }
            
            // CRIAR CAMPEONATO
            if (group === 'campeonato' && subcommand === 'criar') {
                if (!(await requireManager(interaction))) return;

                const nome = interaction.options.getString('nome');
                const seasonId = interaction.options.getInteger('temporada');
                const tipo = interaction.options.getString('tipo');

                const season = await pool.query(
                    `SELECT *
                     FROM championship_seasons
                     WHERE id = $1 AND guild_id = $2`,
                    [seasonId, interaction.guildId]
                );

                if (!season.rows.length) {
                    return interaction.reply({
                        content: 'Temporada não encontrada.',
                        ephemeral: true
                    });
                }

                const result = await pool.query(
                    `INSERT INTO championships
                     (season_id, guild_id, name, championship_type, status)
                     VALUES ($1, $2, $3, $4, 'active')
                     RETURNING id`,
                    [seasonId, interaction.guildId, nome, tipo]
                );

                return interaction.reply({
                    content:
                        `Campeonato **${nome}** criado!\n` +
                        `ID: **${result.rows[0].id}**\n` +
                        `Formato: **${tipo === 'solo' ? 'Individual' : 'Por equipes'}**`
                });
            }

            // LISTAR CAMPEONATOS
            if (group === 'campeonato' && subcommand === 'listar') {
                const result = await pool.query(
                    `SELECT c.*, s.name AS season_name, s.year
                     FROM championships c
                     JOIN championship_seasons s ON s.id = c.season_id
                     WHERE c.guild_id = $1
                     ORDER BY c.id DESC`,
                    [interaction.guildId]
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: 'Nenhum campeonato cadastrado.',
                        ephemeral: true
                    });
                }

                const description = result.rows.map(c =>
                    `**ID ${c.id} — ${c.name}**\n` +
                    `Temporada: ${c.season_name} (${c.year})\n` +
                    `Formato: ${c.championship_type === 'solo' ? 'Individual' : 'Por equipes'}\n` +
                    `Status: ${c.status}`
                ).join('\n\n');

                return interaction.reply({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle('Campeonatos PITLANE F1')
                            .setDescription(description)
                    ]
                });
            }

            // INSCREVER PILOTO
            if (group === 'piloto' && subcommand === 'inscrever') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const user = interaction.options.getUser('membro');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId
                );

                if (!championship || championship.status !== 'active') {
                    return interaction.reply({
                        content: 'Campeonato não encontrado ou encerrado.',
                        ephemeral: true
                    });
                }

                await pool.query(
                    `INSERT INTO championship_drivers
                     (championship_id, guild_id, user_id, display_name)
                     VALUES ($1, $2, $3, $4)
                     ON CONFLICT (championship_id, user_id) DO NOTHING`,
                    [
                        championshipId,
                        interaction.guildId,
                        user.id,
                        user.username
                    ]
                );

                return interaction.reply({
                    content:
                        `🏎️ ${user} foi inscrito no campeonato **${championship.name}**.`
                });
            }
            
            // LISTAR PILOTOS
            if (group === 'piloto' && subcommand === 'listar') {
                const championshipId =
                    interaction.options.getInteger('campeonato');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId
                );

                if (!championship) {
                    return interaction.reply({
                        content: 'Campeonato não encontrado.',
                        ephemeral: true
                    });
                }

                const result = await pool.query(
                    `SELECT *
                     FROM championship_drivers
                     WHERE championship_id = $1
                     ORDER BY display_name`,
                    [championshipId]
                );

                const description = result.rows.length
                    ? result.rows.map((driver, index) =>
                        `${index + 1}. ${driver.display_name} — ID ${driver.id}`
                    ).join('\n')
                    : 'Nenhum piloto inscrito.';

                return interaction.reply({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle(`Pilotos — ${championship.name}`)
                            .setDescription(description)
                    ]
                });
            }

            // REMOVER PILOTO
            if (group === 'piloto' && subcommand === 'remover') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const user = interaction.options.getUser('membro');

                const driver = await pool.query(
                    `SELECT id
                     FROM championship_drivers
                     WHERE championship_id = $1 AND user_id = $2`,
                    [championshipId, user.id]
                );

                if (!driver.rows.length) {
                    return interaction.reply({
                        content: 'Esse piloto não está inscrito.',
                        ephemeral: true
                    });
                }

                const driverId = driver.rows[0].id;

                const results = await pool.query(
                    `SELECT cr.id
                     FROM championship_results cr
                     JOIN championship_rounds r ON r.id = cr.round_id
                     WHERE r.championship_id = $1
                     AND cr.driver_id = $2`,
                    [championshipId, driverId]
                );

                if (results.rows.length) {
                    return interaction.reply({
                        content:
                            'Não é possível remover esse piloto: ele já possui resultados registrados.',
                        ephemeral: true
                    });
                }

                await pool.query(
                    `DELETE FROM championship_team_drivers
                     WHERE driver_id = $1`,
                    [driverId]
                );

                await pool.query(
                    `DELETE FROM championship_drivers
                     WHERE id = $1`,
                    [driverId]
                );

                return interaction.reply({
                    content: `Piloto ${user} removido do campeonato.`
                });
            }

            // CRIAR EQUIPE
            if (group === 'equipe' && subcommand === 'criar') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const nome = interaction.options.getString('nome');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId
                );

                if (!championship || championship.status !== 'active') {
                    return interaction.reply({
                        content: 'Campeonato não encontrado ou encerrado.',
                        ephemeral: true
                    });
                }

                if (championship.championship_type !== 'team') {
                    return interaction.reply({
                        content: 'Esse campeonato não é por equipes.',
                        ephemeral: true
                    });
                }

                const result = await pool.query(
                    `INSERT INTO championship_teams
                     (championship_id, name)
                     VALUES ($1, $2)
                     ON CONFLICT (championship_id, name) DO NOTHING
                     RETURNING id`,
                    [championshipId, nome]
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content: 'Já existe uma equipe com esse nome.',
                        ephemeral: true
                    });
                }

                return interaction.reply({
                    content:
                        `Equipe **${nome}** criada!\n` +
                        `ID: **${result.rows[0].id}**`
                });
            }
            
            // LISTAR EQUIPES
            if (group === 'equipe' && subcommand === 'listar') {
                const championshipId =
                    interaction.options.getInteger('campeonato');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId
                );

                if (!championship) {
                    return interaction.reply({
                        content: 'Campeonato não encontrado.',
                        ephemeral: true
                    });
                }

                if (championship.championship_type !== 'team') {
                    return interaction.reply({
                        content: 'Esse campeonato não é por equipes.',
                        ephemeral: true
                    });
                }

                const result = await pool.query(
                    `SELECT t.id, t.name,
                            COUNT(td.driver_id)::int AS drivers
                     FROM championship_teams t
                     LEFT JOIN championship_team_drivers td
                        ON td.team_id = t.id
                     WHERE t.championship_id = $1
                     GROUP BY t.id
                     ORDER BY t.name`,
                    [championshipId]
                );

                const description = result.rows.length
                    ? result.rows.map(team =>
                        `**${team.name}** — ID ${team.id}\n` +
                        `Pilotos: ${team.drivers}`
                    ).join('\n\n')
                    : 'Nenhuma equipe cadastrada.';

                return interaction.reply({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle(`Equipes — ${championship.name}`)
                            .setDescription(description)
                    ]
                });
            }

            // VINCULAR PILOTO
            if (group === 'equipe' && subcommand === 'vincular') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const teamId = interaction.options.getInteger('equipe');
                const user = interaction.options.getUser('membro');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId
                );

                if (
                    !championship ||
                    championship.status !== 'active' ||
                    championship.championship_type !== 'team'
                ) {
                    return interaction.reply({
                        content:
                            'Campeonato inválido, encerrado ou não é por equipes.',
                        ephemeral: true
                    });
                }

                const team = await pool.query(
                    `SELECT id
                     FROM championship_teams
                     WHERE id = $1 AND championship_id = $2`,
                    [teamId, championshipId]
                );

                if (!team.rows.length) {
                    return interaction.reply({
                        content: 'Equipe não encontrada nesse campeonato.',
                        ephemeral: true
                    });
                }

                const driver = await pool.query(
                    `SELECT id
                     FROM championship_drivers
                     WHERE championship_id = $1 AND user_id = $2`,
                    [championshipId, user.id]
                );

                if (!driver.rows.length) {
                    return interaction.reply({
                        content:
                            'Esse piloto ainda não está inscrito no campeonato.',
                        ephemeral: true
                    });
                }

                const existing = await pool.query(
                    `SELECT team_id
                     FROM championship_team_drivers
                     WHERE driver_id = $1`,
                    [driver.rows[0].id]
                );

                if (existing.rows.length) {
                    return interaction.reply({
                        content: 'Esse piloto já pertence a uma equipe.',
                        ephemeral: true
                    });
                }

                await pool.query(
                    `INSERT INTO championship_team_drivers
                     (team_id, driver_id)
                     VALUES ($1, $2)`,
                    [teamId, driver.rows[0].id]
                );

                return interaction.reply({
                    content:
                        `Piloto ${user} vinculado à equipe com sucesso!`
                });
            }

            // DESVINCULAR PILOTO
            if (group === 'equipe' && subcommand === 'desvincular') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const user = interaction.options.getUser('membro');

                const driver = await pool.query(
                    `SELECT id
                     FROM championship_drivers
                     WHERE championship_id = $1 AND user_id = $2`,
                    [championshipId, user.id]
                );

                if (!driver.rows.length) {
                    return interaction.reply({
                        content: 'Piloto não encontrado nesse campeonato.',
                        ephemeral: true
                    });
                }

                const result = await pool.query(
                    `DELETE FROM championship_team_drivers
                     WHERE driver_id = $1
                     RETURNING team_id`,
                    [driver.rows[0].id]
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content:
                            'Esse piloto não está vinculado a nenhuma equipe.',
                        ephemeral: true
                    });
                }

                return interaction.reply({
                    content: `Piloto ${user} desvinculado da equipe.`
                });
            }

            // CRIAR ETAPA + EVENTO OFICIAL DO DISCORD
            if (group === 'etapa' && subcommand === 'criar') {
                if (!(await requireManager(interaction))) return;

                const championshipId =
                    interaction.options.getInteger('campeonato');

                const numero = interaction.options.getInteger('numero');
                const nome = interaction.options.getString('nome');
                const dataString = interaction.options.getString('data');
                const descricao =
                    interaction.options.getString('descricao') || null;

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId
                );

                if (!championship || championship.status !== 'active') {
                    return interaction.reply({
                        content: 'Campeonato não encontrado ou encerrado.',
                        ephemeral: true
                    });
                }

                if (numero < 1) {
                    return interaction.reply({
                        content: 'O número da etapa deve ser maior que zero.',
                        ephemeral: true
                    });
                }

                const scheduledAt = parseScheduledDate(dataString);

                if (!scheduledAt) {
                    return interaction.reply({
                        content:
                            'Data inválida. Use **DD/MM/AAAA HH:MM**.',
                        ephemeral: true
                    });
                }

                if (scheduledAt.getTime() <= Date.now()) {
                    return interaction.reply({
                        content: 'A data da etapa precisa ser futura.',
                        ephemeral: true
                    });
                }

                const duplicate = await pool.query(
                    `SELECT id
                     FROM championship_rounds
                     WHERE championship_id = $1
                     AND round_number = $2`,
                    [championshipId, numero]
                );

                if (duplicate.rows.length) {
                    return interaction.reply({
                        content: 'Já existe uma etapa com esse número.',
                        ephemeral: true
                    });
                }

                await pool.query(`
                    ALTER TABLE championship_rounds
                    ADD COLUMN IF NOT EXISTS discord_event_id TEXT
                `);

                const result = await pool.query(
                    `INSERT INTO championship_rounds
                     (championship_id, round_number, name, description,
                      scheduled_at, status, created_by)
                     VALUES ($1, $2, $3, $4, $5, 'scheduled', $6)
                     RETURNING id`,
                    [
                        championshipId,
                        numero,
                        nome,
                        descricao,
                        scheduledAt,
                        interaction.user.id
                    ]
                );

                const roundId = result.rows[0].id;

                const eventName =
                    `Campeonato (#${championshipId}) | Etapa (#${roundId})`;

                try {
                    const scheduledEnd = new Date(
                        scheduledAt.getTime() + 3 * 60 * 60 * 1000
                    );

                    const officialEvent =
                        await interaction.guild.scheduledEvents.create({
                            name: eventName,

                            description: (
                                descricao ||
                                `Etapa ${numero} do campeonato ${championship.name} — PITLANE F1.`
                            ).slice(0, 1000),

                            scheduledStartTime: scheduledAt,
                            scheduledEndTime: scheduledEnd,

                            privacyLevel:
                                GuildScheduledEventPrivacyLevel.GuildOnly,

                            entityType:
                                GuildScheduledEventEntityType.External,

                            entityMetadata: {
                                location: 'Evento PITLANE F1'
                            }
                        });

                    await pool.query(
                        `UPDATE championship_rounds
                         SET discord_event_id = $1
                         WHERE id = $2`,
                        [officialEvent.id, roundId]
                    );

                    return interaction.reply({
                        content:
                            `🏁 Etapa **${numero} — ${nome}** criada!\n` +
                            `Campeonato: **${championship.name}** (#${championshipId})\n` +
                            `ID da etapa: **${roundId}**\n` +
                            `Data: **${dataString}**\n\n` +
                            `📅 Evento oficial criado no Discord:\n` +
                            `**${eventName}**`
                    });

                } catch (eventError) {
                    console.error(
                        '[EVENTOS] Erro ao criar evento oficial:',
                        eventError
                    );

                    return interaction.reply({
                        content:
                            `⚠️ A etapa **${nome}** foi registrada no banco, ` +
                            `mas não consegui criar o evento oficial do Discord.\n` +
                            `ID da etapa: **${roundId}**\n` +
                            `Verifique se o bot possui a permissão **Gerenciar eventos**.`,
                        ephemeral: true
                    });
                }
            }

            // LISTAR ETAPAS
            if (group === 'etapa' && subcommand === 'listar') {
                const championshipId =
                    interaction.options.getInteger('campeonato');

                const championship = await getChampionship(
                    championshipId,
                    interaction.guildId
                );

                if (!championship) {
                    return interaction.reply({
                        content: 'Campeonato não encontrado.',
                        ephemeral: true
                    });
                }

                const result = await pool.query(
                    `SELECT *
                     FROM championship_rounds
                     WHERE championship_id = $1
                     ORDER BY round_number ASC`,
                    [championshipId]
                );

                if (!result.rows.length) {
                    return interaction.reply({
                        content:
                            'Esse campeonato ainda não possui etapas.',
                        ephemeral: true
                    });
                }

                const description = result.rows.map(round => {
                    const date = new Date(round.scheduled_at)
                        .toLocaleString('pt-BR', {
                            timeZone: 'America/Sao_Paulo'
                        });

                    return (
                        `**Etapa ${round.round_number} — ${round.name}**\n` +
                        `ID: ${round.id}\n` +
                        `Data: ${date}\n` +
                        `Status: ${round.status}\n` +
                        `Evento Discord: ${round.discord_event_id ? 'Criado' : 'Não criado'}`
                    );
                }).join('\n\n');

                return interaction.reply({
                    embeds: [
                        new EmbedBuilder()
                            .setTitle(`Etapas — ${championship.name}`)
                            .setDescription(description)
                    ]
                });
            }

        } catch (error) {
            console.error('[EVENTOS]', error);

            const message = {
                content:
                    'Ocorreu um erro ao executar esse comando. Verifique os logs do bot.',
                ephemeral: true
            };

            if (interaction.replied || interaction.deferred) {
                return interaction.followUp(message);
            }

            return interaction.reply(message);
        }
    }
};
                        
