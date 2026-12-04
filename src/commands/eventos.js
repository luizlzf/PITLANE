import {
    ChannelType,
    SlashCommandBuilder
} from 'discord.js';

import {
    declararCampeaoTemporada
} from './eventos/campeoes.js';

import {
    anunciarTemporada
} from './eventos/anunciarTemporada.js';

import {
    handleComponent as handleInscricoesComponent
} from './eventos/inscricoes.js';

import {
    consultarStatus
} from './eventos/status.js';

import {
    configurarPontuacao,
    consultarPontuacao
} from './eventos/pontuacao.js';

import {
    criarTemporada,
    removerTemporada,
    listarTemporadas
} from './eventos/temporadas.js';

import {
    consultarRanking,
    consultarRankingPilotos,
    consultarRankingEquipes
} from './eventos/ranking.js';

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

import {
    configurarInscricoes,
    publicarInscricoes,
    handleComponent as handleInscricaoComponent
} from './eventos/inscricoes.js';

import {
    registrarResultado,
    consultarResultados,
    corrigirResultado
} from './eventos/resultados.js';

const data = new SlashCommandBuilder()
    .setName('eventos')
    .setDescription('Gerenciamento de campeonatos PITLANE F1')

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

            .addSubcommand(command =>
                command
                    .setName('listar')
                    .setDescription('Listar temporadas cadastradas')
            )
                        .addSubcommand(command =>
                command
                    .setName('anunciar')
                    .setDescription('Anunciar uma temporada no servidor')
                    .addIntegerOption(option =>
                        option
                            .setName('temporada')
                            .setDescription('ID da temporada')
                            .setMinValue(1)
                            .setRequired(true)
                    )
                    .addStringOption(option =>
                        option
                            .setName('jogo')
                            .setDescription('Jogo utilizado na temporada')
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
                            .setDescription('Membro do Discord')
                            .setRequired(true)
                    )
                    .addStringOption(option =>
                        option
                            .setName('nome')
                            .setDescription('Nome do piloto')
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
                            .setDescription('Membro do Discord')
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
                            .setDescription('Piloto do Discord')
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
                            .setDescription('Piloto do Discord')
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
                            .setDescription('Data no formato DD/MM/AAAA HH:MM')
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
    )

    // INSCRIÇÕES
    .addSubcommandGroup(group =>
        group
            .setName('inscricao')
            .setDescription('Configurar solicitações de inscrição')

            .addSubcommand(command =>
                command
                    .setName('configurar')
                    .setDescription('Definir o canal que receberá as solicitações')
                    .addChannelOption(option =>
                        option
                            .setName('canal')
                            .setDescription('Canal exclusivo de solicitações')
                            .addChannelTypes(ChannelType.GuildText)
                            .setRequired(true)
                    )
            )

            .addSubcommand(command =>
                command
                    .setName('publicar')
                    .setDescription('Publicar o painel de inscrição')
                    .addChannelOption(option =>
                        option
                            .setName('canal')
                            .setDescription('Canal Programação')
                            .addChannelTypes(ChannelType.GuildText)
                            .setRequired(true)
                    )
            )
    )

    // RESULTADOS
    .addSubcommandGroup(group =>
        group
            .setName('resultado')
            .setDescription('Gerenciar resultados das etapas')

            .addSubcommand(command =>
                command
                    .setName('registrar')
                    .setDescription('Registrar o resultado de um piloto')
                    .addIntegerOption(option =>
                        option
                            .setName('etapa')
                            .setDescription('ID da etapa')
                            .setRequired(true)
                    )
                    .addUserOption(option =>
                        option
                            .setName('piloto')
                            .setDescription('Piloto participante')
                            .setRequired(true)
                    )
                    .addIntegerOption(option =>
                        option
                            .setName('posicao')
                            .setDescription('Posição final do piloto')
                            .setMinValue(1)
                            .setRequired(true)
                    )
                    .addBooleanOption(option =>
                        option
                            .setName('presente')
                            .setDescription('O piloto compareceu?')
                            .setRequired(true)
                    )
                    .addBooleanOption(option =>
                        option
                            .setName('atrasado')
                            .setDescription('O piloto chegou atrasado?')
                            .setRequired(true)
                    )
                    .addStringOption(option =>
                        option
                            .setName('observacoes')
                            .setDescription('Observações sobre o resultado')
                            .setMaxLength(500)
                            .setRequired(false)
                    )
            )

            .addSubcommand(command =>
                command
                    .setName('consultar')
                    .setDescription('Consultar os resultados de uma etapa')
                    .addIntegerOption(option =>
                        option
                            .setName('etapa')
                            .setDescription('ID da etapa')
                            .setRequired(true)
                    )
            )

            .addSubcommand(command =>
                command
                    .setName('corrigir')
                    .setDescription('Corrigir o resultado de um piloto')
                    .addIntegerOption(option =>
                        option
                            .setName('etapa')
                            .setDescription('ID da etapa')
                            .setRequired(true)
                    )
                    .addUserOption(option =>
                        option
                            .setName('piloto')
                            .setDescription('Piloto participante')
                            .setRequired(true)
                    )
                    .addIntegerOption(option =>
                        option
                            .setName('posicao')
                            .setDescription('Nova posição final')
                            .setMinValue(1)
                            .setRequired(true)
                    )
                    .addBooleanOption(option =>
                        option
                            .setName('presente')
                            .setDescription('O piloto compareceu?')
                            .setRequired(true)
                    )
                    .addBooleanOption(option =>
                        option
                            .setName('atrasado')
                            .setDescription('O piloto chegou atrasado?')
                            .setRequired(true)
                    )
                    .addStringOption(option =>
                        option
                            .setName('observacoes')
                            .setDescription('Novas observações (opcional)')
                            .setMaxLength(500)
                            .setRequired(false)
                    )
            )
    )

    // PONTUAÇÃO
    .addSubcommandGroup(group =>
        group
            .setName('pontuacao')
            .setDescription('Gerenciar a pontuação dos campeonatos')

            .addSubcommand(command =>
                command
                    .setName('configurar')
                    .setDescription('Definir os pontos de uma posição')
                    .addIntegerOption(option =>
                        option
                            .setName('campeonato')
                            .setDescription('ID do campeonato')
                            .setMinValue(1)
                            .setRequired(true)
                    )
                    .addIntegerOption(option =>
                        option
                            .setName('posicao')
                            .setDescription('Posição do piloto')
                            .setMinValue(1)
                            .setRequired(true)
                    )
                    .addNumberOption(option =>
                        option
                            .setName('pontos')
                            .setDescription('Quantidade de pontos')
                            .setMinValue(0)
                            .setRequired(true)
                    )
            )

            .addSubcommand(command =>
                command
                    .setName('consultar')
                    .setDescription('Consultar a tabela de pontuação')
                    .addIntegerOption(option =>
                        option
                            .setName('campeonato')
                            .setDescription('ID do campeonato')
                            .setMinValue(1)
                            .setRequired(true)
                    )
            )
    )
    // RANKING
    .addSubcommandGroup(group =>
        group
            .setName('ranking')
            .setDescription('Consultar classificações dos campeonatos')

            .addSubcommand(subcommand =>
                subcommand
                    .setName('consultar')
                    .setDescription('Consultar classificação completa')
                    .addIntegerOption(option =>
                        option
                            .setName('campeonato')
                            .setDescription('ID do campeonato')
                            .setRequired(true)
                            .setMinValue(1)
                    )
            )

            .addSubcommand(subcommand =>
                subcommand
                    .setName('pilotos')
                    .setDescription('Consultar classificação dos pilotos')
                    .addIntegerOption(option =>
                        option
                            .setName('campeonato')
                            .setDescription('ID do campeonato')
                            .setRequired(true)
                            .setMinValue(1)
                    )
            )

            .addSubcommand(subcommand =>
                subcommand
                    .setName('equipes')
                    .setDescription('Consultar classificação das equipes')
                    .addIntegerOption(option =>
                        option
                            .setName('campeonato')
                            .setDescription('ID do campeonato')
                            .setRequired(true)
                            .setMinValue(1)
                    )
            )
    )

    // CAMPEÃO
    .addSubcommandGroup(group =>
        group
            .setName('campeao')
            .setDescription('Declaração oficial de campeões')

            .addSubcommand(subcommand =>
                subcommand
                    .setName('temporada')
                    .setDescription('Declara o campeão de um campeonato')
                    .addIntegerOption(option =>
                        option
                            .setName('temporada')
                            .setDescription('ID da temporada')
                            .setRequired(true)
                            .setMinValue(1)
                    )
                    .addIntegerOption(option =>
                        option
                            .setName('campeonato')
                            .setDescription('ID do campeonato')
                            .setRequired(true)
                            .setMinValue(1)
                    )
            )
                        
    )
        // STATUS GERAL
    .addSubcommand(command =>
        command
            .setName('status')
            .setDescription('Consultar o painel geral de eventos')
    );

const handlers = {
    temporada: {
        criar: criarTemporada,
        listar: listarTemporadas,
        remover: removerTemporada,
        anunciar: anunciarTemporada
    },

    campeonato: {
        criar: criarCampeonato,
        listar: listarCampeonatos,
        remover: removerCampeonato
    },

    pontuacao: {
        configurar: configurarPontuacao,
        consultar: consultarPontuacao
    },

    ranking: {
        consultar: consultarRanking,
        pilotos: consultarRankingPilotos,
        equipes: consultarRankingEquipes
    },

    campeao: {
        temporada: declararCampeaoTemporada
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
    },

    inscricao: {
        configurar: configurarInscricoes,
        publicar: publicarInscricoes
    },

    resultado: {
        registrar: registrarResultado,
        consultar: consultarResultados,
        corrigir: corrigirResultado
    }
};

async function execute(interaction, client) {
    const grupo = interaction.options.getSubcommandGroup(false);
    const subcomando = interaction.options.getSubcommand();

    if (!grupo && subcomando === 'status') {
        return consultarStatus(interaction, client);
    }

    const handler = handlers[grupo]?.[subcomando];

    if (!handler) {
        return interaction.reply({
            content: '❌ Esse comando não foi encontrado.',
            ephemeral: true
        });
    }

    return handler(interaction, client);
}
async function handleComponent(interaction, client) {
    return handleInscricoesComponent(interaction, client);
}

export default {
    data,
    execute,
    handleComponent
};
    
