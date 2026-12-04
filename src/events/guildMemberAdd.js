import { handleMemberJoin } from '../services/inviteTracker.js';

export default {
    name: 'guildMemberAdd',

    async execute(member) {
        await handleMemberJoin(member);
    },
};
