
import { SlashCommandBuilder } from 'discord.js';

import {
    criarTemporada,
    removerTemporada
} from './eventos/temporadas.js';

import {
    criarCampeonato,
    listarCampeonatos,
    removerCampeonato
} from './eventos/campeonatos.js';

import {
    inscreverPiloto,
    listarPilotos,
    removerPiloto
} from './eventos/pilotos.js';

import {
    criarEquipe,
    listarEquipes,
    vincularPiloto,
    desvincularPiloto,
    removerEquipe
} from './eventos/equipes.js';

import {
    criarEtapa,
    listarEtapas,
    removerEtapa
} from './eventos/etapas.js';

const data = new SlashCommandBuilder()
    .setName('eventos')
    .setDescription('Gerenciamento de campeonatos e etapas PITLANE F1')

    // TEMPORADAS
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
                    .setDescription('Remover uma temporada')
                    .addIntegerOption(option =>
                        option
                            .setName('temporada')
                            .setDescription('ID da temporada')
                            .setRequired(true)
                    )
            )
    )

    // CAMPEONATOS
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
                    .addIntegerOption(option =>
                        option
                            .setName('temporada')
                            .setDescription('ID da temporada')
                            .setRequired(true)
                    )
            )
            .addSubcommand(command =>
                command
                    .setName('remover')
                    .setDescription('Remover um campeonato')
                    .addIntegerOption(option =>
                        option
                            .setName('campeonato')
                            .setDescription('ID do campeonato')
                            .setRequired(true)
                    )
            )
    )

    // PILOTOS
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
                    .addStringOption(option =>
                        option
                            .setName('nome')
                            .setDescription('Nick do piloto no campeonato')
                            .setRequired(false)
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

    // EQUIPES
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

    // ETAPAS
    .addSubcommandGroup(group =>
        group
            .setName('etapa')
            .setDescription('Gerenciar etapas')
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
                            .setMinValue(1)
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
                    .setDescription('Listar etapas')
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
    );

async function execute(interaction) {
    const grupo = interaction.options.getSubcommandGroup();
    const subcomando = interaction.options.getSubcommand();

    const handlers = {
        temporada: {
            criar: criarTemporada,
            remover: removerTemporada
        },
        campeonato: {
            criar: criarCampeonato,
            listar: listarCampeonatos,
            remover: removerCampeonato
        },
        piloto: {
            inscrever: inscreverPiloto,
            listar: listarPilotos,
            remover: removerPiloto
        },
        equipe: {
            criar: criarEquipe,
            listar: listarEquipes,
            vincular: vincularPiloto,
            desvincular: desvincularPiloto,
            remover: removerEquipe
        },
        etapa: {
            criar: criarEtapa,
            listar: listarEtapas,
            remover: removerEtapa
        }
    };

    const handler = handlers[grupo]?.[subcomando];

    if (!handler) {
        return interaction.reply({
            content: '❌ Esse comando não foi encontrado.',
            ephemeral: true
        });
    }

    try {
        await handler(interaction);
    } catch (error) {
        console.error(
            `[PITLANE F1] Erro em /eventos ${grupo} ${subcomando}:`,
            error
        );

        const resposta = {
            content: '❌ Ocorreu um erro ao executar esse comando.',
            ephemeral: true
        };

        if (interaction.deferred || interaction.replied) {
            await interaction.followUp(resposta).catch(() => {});
        } else {
            await interaction.reply(resposta).catch(() => {});
        }
    }
}

export default {
    data,
    execute
};
