
export const config = {
    bot: {
        name: 'PITLANE F1',
        version: '1.0.0',
        clientId: process.env.CLIENT_ID,
    },

    discord: {
        token: process.env.DISCORD_TOKEN,
    },

    formula1: {
        enabled: true,
        timezone: 'America/Sao_Paulo',
        language: 'pt-BR',
    },

    channels: {
        news: null,
        calendar: null,
        standings: null,
        results: null,
        broadcasts: null,
        circuits: null,
    },
};

export default config;
