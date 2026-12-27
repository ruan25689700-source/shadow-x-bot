// SHADOW X: histórico de ticket, avaliações e sorteios
const { randomInt } = require('crypto');
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits: P, MessageFlags } = require('discord.js');

const cartao = (t, d) => new EmbedBuilder().setColor(0x8b5cf6).setTitle(t).setDescription(d).setTimestamp();
const achar = (guild, ...nomes) => guild.channels.cache.find((c) => c.type === ChannelType.GuildText && nomes.some((n) => c.name.toLowerCase().includes(n)));
const privado = { flags: MessageFlags.Ephemeral };

const comandos = [new SlashCommandBuilder()
  .setName('sorteio').setDescription('Cria um sorteio neste canal').setDefaultMemberPermissions(P.Administrator)
  .addStringOption((o) => o.setName('premio').setDescription('O que será sorteado').setRequired(true).setMaxLength(200))
  .addIntegerOption((o) => o.setName('minutos').setDescription('Duração').setRequired(true).setMinValue(1).setMaxValue(43200))
  .addIntegerOption((o) => o.setName('ganhadores').setDescription('Padrão: 1').setMinValue(1).setMaxValue(20))
  .toJSON()];

const eh = (i) => (i.isChatInputCommand() && i.commandName === 'sorteio') || (i.isButton() && /^(fechar|av):/.test(i.customId));

async function registros(guild) {
  let canal = guild.channels.cache.find((c) => c.name === 'shadow-sorteios');
  canal ||= await guild.channels.create({
    name: 'shadow-sorteios',
    permissionOverwrites: [
      { id: guild.id, deny: [P.ViewChannel] },
      { id: guild.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
    ],
  });
  return canal;
}

async function historico(canal) {
  const todas = [];
  let before;
  while (todas.length < 2000) {
    const lote = await canal.messages.fetch({ limit: 100, before });
    todas.push(...lote.values());
    if (lote.size < 100) break;
    before = lote.last().id;
  }
  return todas.reverse().map((m) => {
    const partes = [m.content, ...m.embeds.map((e) => `[${e.title || 'embed'}] ${e.description || ''}`), ...m.attachments.map((a) => `[anexo] ${a.url}`)];
    return `${m.createdAt.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} | ${m.author.tag}: ${partes.filter(Boolean).join(' ')}`;
  }).join('\n');
}

async function fechar(i) {
  const [, cargoId, donoId] = i.customId.split(':');
  await i.deferReply(privado);
  const pode = i.user.id === donoId || i.member.roles.cache.has(cargoId) || i.memberPermissions.has(P.Administrator);
  if (!pode) return i.editReply('Você não pode fechar este ticket.');
  const logs = achar(i.guild, 'logs');
  if (!logs) return i.editReply('Crie um canal privado com "logs" no nome. Não apaguei o ticket.');
  const nome = i.channel.name;
  // se o envio do histórico falhar, o ticket não é apagado
  await logs.send({
    embeds: [cartao('📁 Ticket fechado', `**Ticket:** ${nome}\n**Cliente:** <@${donoId}>\n**Fechado por:** ${i.user}`)],
    files: [{ attachment: Buffer.from(await historico(i.channel)), name: `${nome}.txt` }],
    allowedMentions: { parse: [] },
  });
  await i.editReply('🔒 Histórico salvo. Fechando...');
  const dono = await i.client.users.fetch(donoId).catch(() => null);
  const estrelas = new ActionRowBuilder().addComponents([1, 2, 3, 4, 5].map((n) =>
    new ButtonBuilder().setCustomId(`av:${n}:${i.guild.id}`).setLabel(`${n} ⭐`).setStyle(ButtonStyle.Secondary)));
  await dono?.send({ embeds: [cartao('⭐ Como foi o atendimento?', `Avalie seu ticket em **${i.guild.name}**.`)], components: [estrelas] }).catch(() => {});
  await i.channel.delete('Ticket fechado');
}

async function avaliar(i) {
  const [, nota, guildId] = i.customId.split(':');
  await i.update({ embeds: [cartao('🖤 Obrigado!', `Sua nota: ${'⭐'.repeat(Number(nota))}`)], components: [] });
  const guild = i.client.guilds.cache.get(guildId);
  const canal = guild && (achar(guild, 'feedback', 'avalia') || achar(guild, 'logs'));
  await canal?.send({ embeds: [cartao('⭐ Nova avaliação', `${i.user} deu ${'⭐'.repeat(Number(nota))} (${nota}/5)`)], allowedMentions: { parse: [] } });
}

async function criarSorteio(i) {
  await i.deferReply(privado);
  if (!i.memberPermissions.has(P.Administrator)) return i.editReply('Só administradores.');
  const premio = i.options.getString('premio');
  const ganhadores = i.options.getInteger('ganhadores') || 1;
  const fim = Date.now() + i.options.getInteger('minutos') * 60000;
  const guardar = await registros(i.guild);
  const msg = await i.channel.send({ embeds: [cartao('🎉 SORTEIO SHADOW X', `🎁 **${premio}**\n\n👑 Ganhadores: ${ganhadores}\n⏳ Termina <t:${Math.floor(fim / 1000)}:R>\n\nReaja com 🎉 para participar!`)] });
  await msg.react('🎉');
  await guardar.send(JSON.stringify({ canal: i.channel.id, msg: msg.id, fim, ganhadores, premio }));
  return i.editReply('✅ Sorteio criado!');
}

async function sortear(guild, d) {
  const canal = await guild.channels.fetch(d.canal);
  const msg = await canal.messages.fetch(d.msg);
  const reacao = msg.reactions.cache.get('🎉');
  const pessoas = [];
  let after;
  while (reacao) {
    const lote = await reacao.users.fetch({ limit: 100, after });
    pessoas.push(...lote.filter((u) => !u.bot).values());
    if (lote.size < 100) break;
    after = lote.lastKey();
  }
  const vencedores = [];
  while (vencedores.length < d.ganhadores && pessoas.length) vencedores.push(...pessoas.splice(randomInt(pessoas.length), 1));
  await canal.send(vencedores.length
    ? { content: `🎉 Parabéns ${vencedores.join(', ')}! Vocês ganharam **${d.premio}**. Abram um ticket para receber.`, allowedMentions: { users: vencedores.map((u) => u.id) } }
    : { content: `Sorteio de **${d.premio}** encerrado sem participantes.`, allowedMentions: { parse: [] } });
}

let ocupado = false;
function iniciar(bot) {
  setInterval(async () => {
    if (ocupado) return;
    ocupado = true;
    for (const guild of bot.guilds.cache.values()) {
      const canal = guild.channels.cache.find((c) => c.name === 'shadow-sorteios');
      const lista = await canal?.messages.fetch({ limit: 50 }).catch(() => null);
      for (const registro of lista?.values() || []) {
        if (registro.author.id !== bot.user.id) continue;
        try {
          const d = JSON.parse(registro.content);
          if (d.fim > Date.now()) continue;
          await registro.delete(); // apaga antes para nunca sortear duas vezes
          await sortear(guild, d);
        } catch (e) { console.error('Sorteio:', e.message); }
      }
    }
    ocupado = false;
  }, 30000);
}

async function tratar(i) {
  try {
    if (i.isChatInputCommand()) return await criarSorteio(i);
    return await (i.customId.startsWith('av:') ? avaliar(i) : fechar(i));
  } catch (e) {
    console.error('Premium:', e);
    if (i.deferred) await i.editReply('❌ Não consegui. Confira as permissões do bot.').catch(() => {});
  }
}

module.exports = { comandos, eh, tratar, iniciar };
