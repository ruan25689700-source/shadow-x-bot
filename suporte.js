// SHADOW X: suporte com motivo, FAQ, assumir, confirmação e respostas prontas
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, UserSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ChannelType, PermissionFlagsBits: P, MessageFlags } = require('discord.js');

// Edite os textos abaixo do seu jeito
const FAQ = '**Perguntas frequentes**\n\n💳 **Como pago?** A equipe informa dentro do ticket.\n🔑 **Sem acesso ao que comprei?** Abra um ticket em "Compra".\n⏳ **Quanto demora?** Respondemos assim que possível.\n🔒 **Precisa de senha?** Nunca. Não envie senhas nem tokens.';
const RESPOSTAS = {
  ola: '👋 Olá! Vou cuidar do seu atendimento. Pode explicar com detalhes?',
  pagamento: '💳 Vou te passar as formas de pagamento aqui no ticket. Não pague nada combinado no privado.',
  print: '📸 Pode mandar um print do problema? Cubra senhas e dados pessoais.',
  aguarde: '⏳ Estou verificando, já te respondo.',
  fim: '✅ Seu problema foi resolvido? Se sim, pode fechar o ticket. 🖤',
};
const MOTIVOS = { compra: '🛒 Compra', tecnico: '💻 Problema técnico', parceria: '🤝 Parceria', denuncia: '🚨 Denúncia' };

const privado = { flags: MessageFlags.Ephemeral };
const linha = (...c) => new ActionRowBuilder().addComponents(...c);
const botao = (id, texto, estilo) => new ButtonBuilder().setCustomId(id).setLabel(texto).setStyle(estilo);
const daEquipe = (i, cargoId) => i.member.roles.cache.has(cargoId) || i.memberPermissions.has(P.Administrator);

const PRIORIDADES = { urgente: '🔴 Urgente', normal: '🟡 Normal', resolvido: '🟢 Resolvido' };
const chamados = new Map();

const botoes = (cargoId, donoId) => [
  linha(
    botao(`sp:assumir:${cargoId}:${donoId}`, '🙋 Assumir', ButtonStyle.Success),
    botao(`sp:prio:${cargoId}`, '🚦 Prioridade', ButtonStyle.Primary),
    botao(`sp:resp:${cargoId}`, '💬 Respostas', ButtonStyle.Primary),
  ),
  linha(
    botao(`sp:add:${cargoId}`, '➕ Adicionar', ButtonStyle.Secondary),
    botao(`sp:chamar:${cargoId}:${donoId}`, '🔔 Chamar cliente', ButtonStyle.Secondary),
    botao(`sp:fechar:${cargoId}:${donoId}`, '🔒 Fechar', ButtonStyle.Danger),
  ),
];
const escolher = (i, texto, menu) => i.reply({ content: texto, components: [linha(menu)], ...privado });
const lista = (id, opcoes) => new StringSelectMenuBuilder().setCustomId(id)
  .addOptions(Object.entries(opcoes).map(([value, label]) => ({ value, label })));

const comandos = [new SlashCommandBuilder()
  .setName('resposta').setDescription('Envia uma resposta pronta no ticket')
  .setDefaultMemberPermissions(P.ManageMessages)
  .addStringOption((o) => o.setName('qual').setDescription('Mensagem').setRequired(true)
    .addChoices(...Object.keys(RESPOSTAS).map((k) => ({ name: k, value: k }))))
  .toJSON()];

const eh = (i) => (i.isChatInputCommand() && i.commandName === 'resposta')
  || Boolean(i.customId && /^(suporte|sp):/.test(i.customId));

async function criarTicket(i, cargoId, motivo) {
  await i.deferReply(privado);
  const nome = `suporte-${i.user.id}`;
  const aberto = i.guild.channels.cache.find((c) => c.name === nome);
  if (aberto) return i.editReply(`Você já tem um ticket: ${aberto}`);
  const ver = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles];
  const canal = await i.guild.channels.create({
    name: nome,
    type: ChannelType.GuildText,
    parent: i.channel.parentId || undefined,
    permissionOverwrites: [
      { id: i.guild.id, deny: [P.ViewChannel] },
      { id: i.user.id, allow: ver },
      { id: cargoId, allow: ver },
      { id: i.client.user.id, allow: [...ver, P.ManageChannels] },
    ],
  });
  const embed = new EmbedBuilder().setColor(0x8b5cf6).setTitle(`🎧 Ticket: ${MOTIVOS[motivo]}`)
    .setDescription(i.fields.getTextInputValue('texto'))
    .addFields({ name: 'Aberto por', value: `${i.user}` }).setTimestamp();
  await canal.send({
    content: `${i.user} <@&${cargoId}>`,
    embeds: [embed],
    components: botoes(cargoId, i.user.id),
    allowedMentions: { users: [i.user.id], roles: [cargoId] },
  });
  return i.editReply(`✅ Ticket criado: ${canal}`);
}

async function agir(i) {
  if (i.isChatInputCommand()) {
    if (!i.memberPermissions.has(P.ManageMessages) || !/^(suporte|compra)-/.test(i.channel.name)) {
      return i.reply({ content: 'Use dentro de um ticket, sendo da equipe.', ...privado });
    }
    return i.reply({ content: RESPOSTAS[i.options.getString('qual')], allowedMentions: { parse: [] } });
  }
  const [prefixo, acao, cargoId, extra] = i.customId.split(':');

  if (prefixo === 'suporte') {
    const opcoes = Object.entries(MOTIVOS).map(([value, label]) => ({ label, value }));
    const menu = new StringSelectMenuBuilder().setCustomId(`sp:menu:${acao}`).setPlaceholder('Qual é o motivo?')
      .addOptions(...opcoes, { label: '❓ Perguntas frequentes', value: 'faq' });
    return i.reply({ content: 'Escolha uma opção:', components: [linha(menu)], ...privado });
  }
  if (acao === 'menu') {
    const motivo = i.values[0];
    if (motivo === 'faq') return i.reply({ content: FAQ, ...privado });
    const campo = new TextInputBuilder().setCustomId('texto').setLabel('Explique o que precisa (sem senhas)')
      .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1500);
    return i.showModal(new ModalBuilder().setCustomId(`sp:form:${cargoId}:${motivo}`).setTitle('Abrir ticket').addComponents(linha(campo)));
  }
  if (acao === 'form') return criarTicket(i, cargoId, extra);
  if (acao !== 'fechar') {
    if (!daEquipe(i, cargoId)) return i.reply({ content: 'Só a equipe pode usar este botão.', ...privado });
  }
  if (acao === 'assumir') {
    if (i.message.embeds[0].fields?.some((f) => f.name === 'Atendido por')) return i.reply({ content: 'Esse ticket já foi assumido.', ...privado });
    const linhas = i.message.components.map((l) => linha(...l.components.map((c) =>
      ButtonBuilder.from(c).setDisabled(c.customId === i.customId))));
    return i.update({
      embeds: [EmbedBuilder.from(i.message.embeds[0]).addFields({ name: 'Atendido por', value: `${i.user}` })],
      components: linhas,
    });
  }
  if (acao === 'prio') return escolher(i, 'Qual a prioridade?', lista(`sp:priosel:${cargoId}`, PRIORIDADES));
  if (acao === 'resp') {
    const nomes = { ola: '👋 Saudação', pagamento: '💳 Pagamento', print: '📸 Pedir print', aguarde: '⏳ Aguarde', fim: '✅ Finalizar' };
    return escolher(i, 'Qual resposta enviar?', lista(`sp:respsel:${cargoId}`, nomes));
  }
  if (acao === 'add') return escolher(i, 'Quem entra no ticket?', new UserSelectMenuBuilder().setCustomId(`sp:addsel:${cargoId}`));
  if (acao === 'priosel') {
    await i.channel.send(`🚦 Prioridade: **${PRIORIDADES[i.values[0]]}** (por ${i.user.username})`);
    return i.update({ content: '✅ Feito.', components: [] });
  }
  if (acao === 'respsel') {
    await i.channel.send({ content: RESPOSTAS[i.values[0]], allowedMentions: { parse: [] } });
    return i.update({ content: '✅ Enviada.', components: [] });
  }
  if (acao === 'addsel') {
    await i.channel.permissionOverwrites.edit(i.values[0], { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
    await i.channel.send({ content: `➕ <@${i.values[0]}> foi adicionado ao ticket.`, allowedMentions: { users: [i.values[0]] } });
    return i.update({ content: '✅ Adicionado.', components: [] });
  }
  if (acao === 'chamar') {
    if (Date.now() - (chamados.get(i.channel.id) || 0) < 5 * 60000) return i.reply({ content: 'Espere 5 minutos para chamar de novo.', ...privado });
    chamados.set(i.channel.id, Date.now());
    return i.reply({ content: `🔔 <@${extra}>, a equipe está te esperando!`, allowedMentions: { users: [extra] } });
  }
  if (acao === 'fechar') {
    if (i.user.id !== extra && !daEquipe(i, cargoId)) return i.reply({ content: 'Você não pode fechar este ticket.', ...privado });
    // o botão de confirmação usa o fechamento com histórico
    return i.reply({ content: 'Tem certeza que quer fechar?', components: [linha(botao(`fechar:${cargoId}:${extra}`, 'Sim, fechar', ButtonStyle.Danger))], ...privado });
  }
}

async function tratar(i) {
  try { await agir(i); } catch (e) {
    console.error('Suporte:', e);
    const aviso = '❌ Não consegui. Confira as permissões do bot.';
    await (i.deferred ? i.editReply(aviso) : i.reply({ content: aviso, ...privado })).catch(() => {});
  }
}

module.exports = { comandos, eh, tratar, botoes };
