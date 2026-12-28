// SHADOW X: parcerias
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, ChannelType, PermissionFlagsBits: P, MessageFlags, Events } = require('discord.js');

const COR = 0x8b5cf6;
const privado = { flags: MessageFlags.Ephemeral };
const banners = new Map();
const avisados = new Set();

const comandos = [new SlashCommandBuilder()
  .setName('parceria').setDescription('Cria o painel de parcerias neste canal').setDefaultMemberPermissions(P.Administrator)
  .addRoleOption((o) => o.setName('equipe').setDescription('Cargo que analisa').setRequired(true))
  .addAttachmentOption((o) => o.setName('banner').setDescription('Foto da galeria'))
  .toJSON()];

const eh = (i) => (i.isChatInputCommand() && i.commandName === 'parceria') || Boolean(i.customId?.startsWith('pa:'));

// o texto de divulgação fica guardado num canal privado
async function guarda(guild) {
  return guild.channels.cache.find((c) => c.name === 'shadow-parceria') || guild.channels.create({
    name: 'shadow-parceria',
    permissionOverwrites: [
      { id: guild.id, deny: [P.ViewChannel] },
      { id: guild.client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory] },
    ],
  });
}

async function agir(i) {
  if (i.isChatInputCommand()) {
    if (!i.memberPermissions.has(P.Administrator)) return i.reply({ content: 'Só administradores.', ...privado });
    const foto = i.options.getAttachment('banner');
    if (foto && (!/^image\/(png|jpe?g|gif|webp)/.test(foto.contentType || '') || foto.size > 8 * 1024 * 1024)) {
      return i.reply({ content: 'Envie uma imagem de até 8 MB.', ...privado });
    }
    banners.set(i.id, foto);
    setTimeout(() => banners.delete(i.id), 30 * 60000);
    const campo = new TextInputBuilder().setCustomId('texto').setLabel('Texto que o parceiro vai divulgar')
      .setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(1800);
    return i.showModal(new ModalBuilder().setCustomId(`pa:form:${i.options.getRole('equipe').id}:${i.id}`)
      .setTitle('Texto da parceria').addComponents(new ActionRowBuilder().addComponents(campo)));
  }

  const [, acao, cargoId, chave] = i.customId.split(':');
  await i.deferReply(privado);

  if (acao === 'form') {
    const canalTexto = await guarda(i.guild);
    const antigas = await canalTexto.messages.fetch({ limit: 10 });
    const antiga = antigas.find((m) => m.author.id === i.client.user.id);
    const dados = { content: i.fields.getTextInputValue('texto'), allowedMentions: { parse: [] } };
    await (antiga ? antiga.edit(dados) : canalTexto.send(dados));

    const embed = new EmbedBuilder().setColor(COR).setTitle('🤝 PARCERIAS SHADOW X')
      .setDescription('**Vamos crescer juntos!**\n\n📌 **Como funciona**\n1️⃣ Abra o ticket\n2️⃣ Divulgue nosso texto no seu servidor\n3️⃣ Envie o print marcando o bot\n4️⃣ Aguarde a equipe\n\n> 🖤 *Juntos somos mais fortes.*')
      .setFooter({ text: i.guild.name, iconURL: i.guild.iconURL() || undefined });
    const files = [];
    const foto = banners.get(chave);
    if (foto) {
      const nome = 'banner.' + foto.contentType.split(/[/;]/)[1];
      files.push({ attachment: foto.url, name: nome });
      embed.setImage(`attachment://${nome}`);
    }
    await i.channel.send({ embeds: [embed], files, components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`pa:abrir:${cargoId}`).setLabel('Fazer parceria').setEmoji('🤝').setStyle(ButtonStyle.Success))] });
    return i.editReply('✅ Painel publicado.');
  }

  if (acao === 'abrir') {
    const nome = `parceria-${i.user.id}`;
    const aberto = i.guild.channels.cache.find((c) => c.name === nome);
    if (aberto) return i.editReply(`Você já tem um ticket: ${aberto}`);
    const texto = (await (await guarda(i.guild)).messages.fetch({ limit: 10 })).find((m) => m.author.id === i.client.user.id)?.content;
    if (!texto) return i.editReply('A equipe ainda não configurou o texto.');
    const ver = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];
    const canal = await i.guild.channels.create({
      name: nome,
      type: ChannelType.GuildText,
      parent: i.channel.parentId || undefined,
      topic: `equipe:${cargoId}`,
      permissionOverwrites: [
        { id: i.guild.id, deny: [P.ViewChannel] },
        { id: i.user.id, allow: ver },
        { id: cargoId, allow: ver },
        { id: i.client.user.id, allow: [...ver, P.ManageChannels] },
      ],
    });
    await canal.send({
      content: `${i.user}`,
      embeds: [
        new EmbedBuilder().setColor(COR).setTitle('🤝 Ticket de parceria')
          .setDescription(`**1.** Publique o texto abaixo no seu servidor.\n**2.** Envie aqui o **print** da publicação **marcando ${i.client.user}** na mesma mensagem.\n**3.** A equipe será avisada.`),
        new EmbedBuilder().setColor(COR).setTitle('📋 Nosso texto').setDescription('```\n' + texto.replaceAll('```', '') + '\n```'),
      ],
      components: require('./suporte').botoes(cargoId, i.user.id),
      allowedMentions: { users: [i.user.id] },
    });
    return i.editReply(`✅ Ticket criado: ${canal}`);
  }
}

async function tratar(i) {
  try { await agir(i); } catch (e) {
    console.error('Parcerias:', e);
    const aviso = '❌ Não consegui. Confira as permissões do bot.';
    await (i.deferred ? i.editReply(aviso) : i.reply({ content: aviso, ...privado })).catch(() => {});
  }
}

function iniciar(bot) {
  bot.on(Events.MessageCreate, async (m) => {
    const dono = m.channel.name?.match(/^parceria-(\d+)$/)?.[1];
    const cargoId = m.channel.topic?.match(/^equipe:(\d+)$/)?.[1];
    if (!cargoId || m.author.id !== dono || !m.mentions.users.has(bot.user.id) || avisados.has(m.channel.id)) return;
    try {
      if (!m.attachments.some((a) => a.contentType?.startsWith('image/'))) {
        return await m.reply('📸 Envie o **print** na mesma mensagem em que me marcar.');
      }
      avisados.add(m.channel.id);
      await m.reply({ content: `✅ Print recebido! <@&${cargoId}>, há uma parceria para analisar.`, allowedMentions: { roles: [cargoId] } });
    } catch (e) { console.error('Parcerias:', e.message); }
  });
}

module.exports = { comandos, eh, tratar, iniciar };
