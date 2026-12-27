// SHADOW X: camada extra de segurança
const { Events, EmbedBuilder, AuditLogEvent, PermissionFlagsBits: P } = require('discord.js');

module.exports = (bot) => {
  const avisar = async (guild, texto) => {
    const canal = guild.channels.cache.find((c) => c.name.toLowerCase().includes('logs') && c.isTextBased());
    const embed = new EmbedBuilder().setColor(0xef4444).setTitle('🛡️ Segurança SHADOW X').setDescription(texto).setTimestamp();
    await canal?.send({ embeds: [embed], allowedMentions: { parse: [] } }).catch(() => {});
  };

  // Convites, golpes e menções em massa
  const filtrar = async (m) => {
    if (!m.guild || !m.member || m.author?.bot) return;
    if (m.member.permissions.has(P.ManageMessages)) return;
    const texto = (m.content || '').toLowerCase();
    let motivo = null;
    if (/(discord\.gg|discord(app)?\.com\/invite)\//.test(texto)) motivo = 'convite de outro servidor';
    else if (/https?:\/\//.test(texto) && /(free|gr[aá]tis)\s*nitro|nitro\s*(free|gr[aá]tis)|steamcomm?unlty|dlscord/.test(texto)) motivo = 'link com cara de golpe';
    else if (m.mentions.users.size >= 5 || /@(everyone|here)/.test(texto)) motivo = 'menção em massa';
    if (!motivo) return;
    await m.delete().catch(() => {});
    if (motivo !== 'convite de outro servidor') await m.member.timeout(10 * 60 * 1000, motivo).catch(() => {});
    await avisar(m.guild, `Mensagem de ${m.author} apagada: **${motivo}**.`);
  };
  bot.on(Events.MessageCreate, (m) => filtrar(m).catch(console.error));
  bot.on(Events.MessageUpdate, (_, m) => filtrar(m).catch(console.error));

  // Anti-destruição: muitas exclusões, banimentos ou expulsões seguidas
  const perigosas = [AuditLogEvent.ChannelDelete, AuditLogEvent.RoleDelete, AuditLogEvent.MemberBanAdd, AuditLogEvent.MemberKick];
  const acoes = new Map();
  bot.on(Events.GuildAuditLogEntryCreate, async (entrada, guild) => {
    const id = entrada.executorId;
    if (!perigosas.includes(entrada.action) || !id || id === bot.user.id || id === guild.ownerId) return;
    const agora = Date.now();
    const chave = `${guild.id}:${id}`;
    const lista = [...(acoes.get(chave) || []).filter((t) => agora - t < 30000), agora];
    acoes.set(chave, lista);
    if (lista.length !== 4) return;
    const membro = await guild.members.fetch(id).catch(() => null);
    if (!membro) return;
    const fortes = [P.Administrator, P.ManageChannels, P.ManageRoles, P.BanMembers, P.KickMembers, P.ManageGuild];
    const cargos = membro.roles.cache.filter((c) => c.editable && c.id !== guild.id && c.permissions.any(fortes));
    const ok = cargos.size > 0 && await membro.roles.remove(cargos, 'Anti-destruição').then(() => true, () => false);
    const texto = `🚨 <@${id}> fez 4 ações destrutivas em 30 segundos. ${ok ? 'Removi os cargos que consegui.' : 'Não consegui remover os cargos: aja agora!'}`;
    await avisar(guild, texto);
    const dono = await guild.fetchOwner().catch(() => null);
    await dono?.send(texto).catch(() => {});
  });

  // Aviso de conta muito nova
  bot.on(Events.GuildMemberAdd, (membro) => {
    if (Date.now() - membro.user.createdTimestamp < 7 * 86400000) {
      avisar(membro.guild, `⚠️ ${membro} entrou com uma conta criada há menos de 7 dias.`);
    }
  });
};
