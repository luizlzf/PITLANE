export default {
    name: 'ready',
    once: true,

    execute(client) {
        console.log('[PITLANE F1] Sistema inicializado.');
        console.log(`[PITLANE F1] Conectado como ${client.user.tag}`);
        console.log(`[PITLANE F1] ID: ${client.user.id}`);
        console.log(`[PITLANE F1] Servidores: ${client.guilds.cache.size}`);
    },
};
