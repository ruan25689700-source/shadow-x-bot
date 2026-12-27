// SHADOW X: mensagens com prévia, foto da galeria e edição
const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, ChannelType, PermissionFlagsBits: P, MessageFlags } = require('discord.js');

const privado = { flags: MessageFlags.Ephemeral };
const rascunhos = new Map();
const admin = (nome, desc) => new SlashCommandBuilder().setName(nome).setDescription(desc).setDefaultMemberPermissions(P.Administrator);

const comandos = [
  admin('mensagem', 'Cria uma mensagem com prévia e foto')
    .addChannelOption((o) => o.setName('canal').setDescription('Vazio = este canal').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addAttachmentOption((o) => o.setName('imagem').setDescription('Foto da sua galeria'))
    .addRoleOption((o) => o.setName('marcar').setDescription('Cargo para avisar')),
  admin('editar', 'Edita uma mensagem que o bot enviou')
    .addStringOption((o) => o.setName('link').setDescription('Link da mensagem').setRequired(true)),
].map((c) => c.toJSON());

const eh = (i) => (i.isChatInputCommand() && ['mensagem', 'editar'].includes(i.commandName))
  || Boolean(i.customId?.startsWith('en:'));

function formulario(id, titulo = '', texto = '') {
  const campo = (nome, rotulo, estilo, valor, max) => {
    const c = new TextInputBuilder().setCustomId(nome).setLabel(rotulo).setStyle(estilo).setMaxLength(max).setRequired(true);
    if (valor) c.setValue(valor.slice(0, max));
    return new ActionRowBuilder().addComponents(c);
  };
  return new ModalBuilder().setCustomId(id).setTitle('SHADOW X • Mensagem').addComponents(
    campo('titulo', 'Título', TextInputStyle.Short, titulo, 256),
    campo('texto', 'Mensagem', TextInputStyle.Paragraph, texto, 4000),
  );
}

async function buscar(i, canalId, msgId) {
  const canal = await i.guild.channels.fetch(canalId);
  const msg = await canal.messages.fetch(msgId);
  if (msg.author.id !== i.client.user.id || !msg.embeds.length) throw new Error('Não é uma mensagem editável do bot.');
  return msg;
}

const previa = (i, id, r) => i.editReply({
  content: `👀 **Prévia** para <#${r.canal}>${r.marcar ? ` (vai marcar <@&${r.marcar}>)` : ''}`,
  embeds: [r.embed],
  files: r.files,
  attachments: [],
  components: [new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`en:publicar:${id}`).setLabel('✅ Publicar').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`en:editar:${id}`).setLabel('✏️ Editar').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`en:cancelar:${id}`).setLabel('🗑️ Cancelar').setStyle(ButtonStyle.Danger),
  )],
  allowedMentions: { parse: [] },
});

async function agir(i) {
  if (!i.memberPermissions.has(P.Administrator)) return i.reply({ content: 'Só administradores.', ...privado });

  if (i.isChatInputCommand() && i.commandName === 'mensagem') {
    const foto = i.options.getAttachment('imagem');
    if (foto && (!/^image\/(png|jpe?g|gif|webp)/.test(foto.contentType || '') || foto.size > 8 * 1024 * 1024)) {
      return i.reply({ content: 'Envie uma imagem de até 8 MB.', ...privado });
    }
    const id = i.id;
    rascunhos.set(id, { canal: (i.options.getChannel('canal') || i.channel).id, marcar: i.options.getRole('marcar')?.id, foto, files: [] });
    setTimeout(() => rascunhos.delete(id), 30 * 60000);
    return i.showModal(formulario(`en:form:${id}`));
  }

  if (i.isChatInputCommand()) {
    const m = i.options.getString('link').match(/channels\/(\d+)\/(\d+)\/(\d+)/);
    if (!m || m[1] !== i.guildId) return i.reply({ content: 'Cole o link de uma mensagem deste servidor.', ...privado });
    const msg = await buscar(i, m[2], m[3]);
    return i.showModal(formulario(`en:salvar:${m[2]}:${m[3]}`, msg.embeds[0].title || '', msg.embeds[0].description || ''));
  }

  const [, acao, id, msgId] = i.customId.split(':');
  const titulo = () => i.fields.getTextInputValue('titulo');
  const texto = () => i.fields.getTextInputValue('texto');

  if (acao === 'salvar') {
    await i.deferReply(privado);
    const msg = await buscar(i, id, msgId);
    const embed = EmbedBuilder.from(msg.embeds[0]).setTitle(titulo()).setDescription(texto());
    const anexo = msg.attachments.first();
    if (anexo && msg.embeds[0].image) embed.setImage(`attachment://${anexo.name}`);
    await msg.edit({ embeds: [embed, ...msg.embeds.slice(1)], allowedMentions: { parse: [] } });
    return i.editReply('✅ Mensagem atualizada.');
  }

  const r = rascunhos.get(id);
  if (!r) return i.reply({ content: 'Esse rascunho expirou. Use /mensagem de novo.', ...privado });

  if (acao === 'form') {
    if (i.isFromMessage()) await i.deferUpdate(); else await i.deferReply(privado);
    r.embed = new EmbedBuilder().setColor(0x8b5cf6)
      .setAuthor({ name: 'SHADOW X', iconURL: i.client.user.displayAvatarURL() })
      .setTitle(titulo()).setDescription(texto())
      .setFooter({ text: i.guild.name, iconURL: i.guild.iconURL() || undefined });
    if (r.foto) {
      if (!r.files.length) {
        const nome = 'imagem.' + r.foto.contentType.split(/[/;]/)[1];
        const dados = await (await fetch(r.foto.url)).arrayBuffer();
        r.files = [{ attachment: Buffer.from(dados), name: nome }];
      }
      r.embed.setImage(`attachment://${r.files[0].name}`);
    }
    return previa(i, id, r);
  }
  if (acao === 'editar') return i.showModal(formulario(`en:form:${id}`, r.embed.data.title, r.embed.data.description));
  if (acao === 'cancelar') {
    rascunhos.delete(id);
    return i.update({ content: 'Cancelado.', embeds: [], files: [], attachments: [], components: [] });
  }
  if (acao === 'publicar') {
    rascunhos.delete(id); // evita publicar duas vezes
    await i.deferUpdate();
    const canal = await i.guild.channels.fetch(r.canal);
    await canal.send({
      content: r.marcar ? `<@&${r.marcar}>` : undefined,
      embeds: [r.embed],
      files: r.files,
      allowedMentions: { roles: r.marcar ? [r.marcar] : [] },
    });
    return i.editReply({ content: `✅ Publicado em ${canal}.`, embeds: [], files: [], attachments: [], components: [] });
  }
}

async function tratar(i) {
  try { await agir(i); } catch (e) {
    console.error('Enviar:', e);
    const aviso = '❌ Não consegui. Confira o link e as permissões do bot.';
    await (i.deferred || i.replied ? i.followUp({ content: aviso, ...privado }) : i.reply({ content: aviso, ...privado })).catch(() => {});
  }
}

module.exports = { comandos, eh, tratar };
