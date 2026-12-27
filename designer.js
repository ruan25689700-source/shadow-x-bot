
// ======================================================
// SHADOW X — SHADOW DESIGNER
// Editor profissional de mensagens para Discord
// ======================================================

const {
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits: P,
  MessageFlags
} = require('discord.js');

const COR = 0xFFFFFF;
const PRETO = 0x111111;

const modelos = {
  boasvindas: {
    nome: 'Boas-vindas',
    titulo: '🖤 Bem-vindo(a)!',
    texto: 'Olá, {membro}! Seja bem-vindo(a) ao nosso servidor.\n\nLeia as regras e aproveite a comunidade!'
  },
  anuncio: {
    nome: 'Anúncio',
    titulo: '📢 AVISO IMPORTANTE',
    texto: 'Temos uma novidade para compartilhar com vocês!\n\nFique atento às próximas atualizações.'
  },
  vendas: {
    nome: 'Vendas',
    titulo: '🛒 CENTRAL DE VENDAS',
    texto: 'Confira nossos produtos e serviços.\n\nEntre em contato com a equipe para saber mais.'
  },
  suporte: {
    nome: 'Suporte',
    titulo: '🎧 CENTRAL DE SUPORTE',
    texto: 'Precisa de ajuda?\n\nExplique seu problema e nossa equipe irá ajudar.'
  },
  regras: {
    nome: 'Regras',
    titulo: '📜 REGRAS DO SERVIDOR',
    texto: '1. Respeite todos os membros.\n2. Não faça spam.\n3. Não divulgue sem autorização.\n4. Siga as orientações da equipe.\n\nO descumprimento pode resultar em punição.'
  },
  parceria: {
    nome: 'Parceria',
    titulo: '🤝 PARCERIAS',
    texto: 'Quer fazer parceria com nossa comunidade?\n\nEntre em contato com a administração e apresente sua proposta.'
  },
  atualizacao: {
    nome: 'Atualização',
    titulo: '⚙️ NOVA ATUALIZAÇÃO',
    texto: 'Confira as novidades que chegaram!\n\n• Novos recursos\n• Melhorias gerais\n• Correções de erros'
  },
  evento: {
    nome: 'Evento',
    titulo: '🎉 EVENTO ESPECIAL',
    texto: 'Prepare-se para participar!\n\nMais informações serão divulgadas em breve.'
  },
  verificacao: {
    nome: 'Verificação',
    titulo: '🛡️ VERIFICAÇÃO',
    texto: 'Para acessar o servidor, conclua a verificação solicitada pela equipe.'
  },
  personalizado: {
    nome: 'Personalizado',
    titulo: 'SHADOW X',
    texto: 'Escreva sua mensagem personalizada aqui.'
  }
};

const comandos = [
  new SlashCommandBuilder()
    .setName('designer')
    .setDescription('Abre o editor profissional de mensagens SHADOW DESIGNER')
    .addChannelOption(o =>
      o.setName('canal')
        .setDescription('Canal onde a mensagem será publicada')
        .addChannelTypes(
          ChannelType.GuildText,
          ChannelType.GuildAnnouncement
        )
        .setRequired(false)
    )
    .setDefaultMemberPermissions(P.Administrator)
].map(c => c.toJSON());

const nomes = new Set(['designer']);

function embedBase(titulo, descricao) {
  return new EmbedBuilder()
    .setColor(COR)
    .setTitle(titulo)
    .setDescription(descricao)
    .setFooter({ text: 'SHADOW X • SHADOW DESIGNER' })
    .setTimestamp();
}

function menuModelos(canalId) {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(`sd:modelo:${canalId}`)
    .setPlaceholder('Escolha um modelo para começar')
    .addOptions(
      Object.entries(modelos).map(([id, modelo]) => ({
        label: modelo.nome,
        value: id,
        description: `Criar mensagem: ${modelo.nome}`
      }))
    );

  return new ActionRowBuilder().addComponents(menu);
}

function modalEditor(modeloId, canalId) {
  const modelo = modelos[modeloId] || modelos.personalizado;

  const titulo = new TextInputBuilder()
    .setCustomId('titulo')
    .setLabel('Título da mensagem')
    .setStyle(TextInputStyle.Short)
    .setValue(modelo.titulo)
    .setMaxLength(256)
    .setRequired(true);

  const texto = new TextInputBuilder()
    .setCustomId('texto')
    .setLabel('Conteúdo da mensagem')
    .setStyle(TextInputStyle.Paragraph)
    .setValue(modelo.texto)
    .setMaxLength(4000)
    .setRequired(true);

  const imagem = new TextInputBuilder()
    .setCustomId('imagem')
    .setLabel('URL da imagem (opcional)')
    .setStyle(TextInputStyle.Short)
    .setMaxLength(500)
    .setRequired(false);

  return new ModalBuilder()
    .setCustomId(`sd:publicar:${modeloId}:${canalId}`)
    .setTitle('SHADOW DESIGNER')
    .addComponents(
      new ActionRowBuilder().addComponents(titulo),
      new ActionRowBuilder().addComponents(texto),
      new ActionRowBuilder().addComponents(imagem)
    );
}

async function responder(i, conteudo) {
  const dados = { content: conteudo, flags: MessageFlags.Ephemeral };

  if (i.deferred || i.replied) {
    return i.editReply({ content: conteudo });
  }

  return i.reply(dados);
}

async function tratar(i) {
  // Abrir editor
  if (i.isChatInputCommand() && i.commandName === 'designer') {
    const canal = i.options.getChannel('canal') || i.channel;

    if (!canal || !canal.isTextBased()) {
      return responder(i, '❌ Canal inválido.');
    }

    const permissao = canal.permissionsFor(i.guild.members.me);

    if (!permissao?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks])) {
      return responder(i, '❌ Não tenho permissão para publicar nesse canal.');
    }

    return i.reply({
      embeds: [
        embedBase(
          '◼ SHADOW DESIGNER',
          '**EDITOR DE MENSAGENS PROFISSIONAIS**\n\n' +
          'Escolha um modelo abaixo para começar.\n\n' +
          'Personalize o título, conteúdo e imagem antes de publicar.'
        )
      ],
      components: [menuModelos(canal.id)],
      flags: MessageFlags.Ephemeral
    });
  }

  // Selecionar modelo
  if (i.isStringSelectMenu() && i.customId.startsWith('sd:modelo:')) {
    const canalId = i.customId.split(':')[2];
    const modeloId = i.values[0];

    if (!modelos[modeloId]) {
      return responder(i, '❌ Modelo não encontrado.');
    }

    const canal = i.guild.channels.cache.get(canalId);

    if (!canal || !canal.isTextBased()) {
      return responder(i, '❌ O canal escolhido não existe mais.');
    }

    return i.showModal(modalEditor(modeloId, canalId));
  }

  // Publicar mensagem
  if (i.isModalSubmit() && i.customId.startsWith('sd:publicar:')) {
    const partes = i.customId.split(':');
    const canalId = partes[3];

    const canal = i.guild.channels.cache.get(canalId);

    if (!canal || !canal.isTextBased()) {
      return responder(i, '❌ Canal não encontrado.');
    }

    const permissao = canal.permissionsFor(i.guild.members.me);

    if (!permissao?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks])) {
      return responder(i, '❌ Não tenho permissão para publicar nesse canal.');
    }

    const titulo = i.fields.getTextInputValue('titulo').trim();
    const texto = i.fields.getTextInputValue('texto').trim();
    const imagem = i.fields.getTextInputValue('imagem').trim();

    if (!titulo || !texto) {
      return responder(i, '❌ Preencha o título e a mensagem.');
    }

    const embed = embedBase(titulo, texto);

    if (imagem) {
      try {
        const url = new URL(imagem);

        if (url.protocol !== 'https:') {
          return responder(i, '❌ A imagem precisa usar HTTPS.');
        }

        embed.setImage(url.toString());
      } catch {
        return responder(i, '❌ URL de imagem inválida.');
      }
    }

    await canal.send({
      embeds: [embed],
      allowedMentions: { parse: [] }
    });

    return responder(i, `✅ Mensagem publicada em ${canal}.`);
  }
}

module.exports = {
  comandos,
  nomes,
  modelos,
  tratar
};
