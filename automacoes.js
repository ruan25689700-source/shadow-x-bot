// SHADOW X — Sistema de automações
const {
  SlashCommandBuilder: Cmd,
  EmbedBuilder,
  AttachmentBuilder,
  ChannelType,
  PermissionFlagsBits: P,
  MessageFlags
} = require('discord.js');

const { randomUUID } = require('crypto');

const comandos = [];
const nomes = new Set();
const dados = new Map();
const canaisDados = new Map();
const cooldowns = new Map();

let bot;
let executando = false;
let statusPersonalizado = null;
let statusIndex = 0;

const cartao = (titulo, texto) =>
  new EmbedBuilder()
    .setColor(0x7c5cff)
    .setTitle(titulo)
    .setDescription(texto)
    .setTimestamp();

const comando = (nome, descricao, admin = true) => {
  const c = new Cmd().setName(nome).setDescription(descricao);
  if (admin) c.setDefaultMemberPermissions(P.Administrator);
  comandos.push(c);
  nomes.add(nome);
  return c;
};

const texto = (nome, descricao, obrigatorio = true) =>
  o => o.setName(nome).setDescription(descricao).setRequired(obrigatorio);

const numero = (nome, descricao, minimo, maximo) =>
  o => o.setName(nome).setDescription(descricao)
    .setMinValue(minimo).setMaxValue(maximo).setRequired(true);

const opcoes = [
  comando('temporizador', 'Inicia um temporizador privado.', false)
    .addIntegerOption(numero('segundos', 'Duração em segundos', 5, 86400))
    .addStringOption(texto('mensagem', 'Mensagem ao terminar', false)),

  comando('programar', 'Programa uma mensagem para uma data.')
    .addChannelOption(o => o.setName('canal').setDescription('Canal de destino')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
    .addStringOption(texto('data', 'Data ISO: 2026-12-27T18:00:00-03:00'))
    .addStringOption(texto('mensagem', 'Mensagem que será enviada')),

  comando('publicacao', 'Cria uma publicação automática.')
    .addChannelOption(o => o.setName('canal').setDescription('Canal de destino')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
    .addIntegerOption(numero('intervalo', 'Intervalo em minutos', 5, 10080))
    .addStringOption(texto('mensagem', 'Mensagem automática')),

  comando('limpezaauto', 'Ativa limpeza automática de mensagens.')
    .addChannelOption(o => o.setName('canal').setDescription('Canal')
      .addChannelTypes(ChannelType.GuildText).setRequired(true))
    .addIntegerOption(numero('intervalo', 'Intervalo em minutos', 5, 10080))
    .addIntegerOption(numero('quantidade', 'Mensagens por limpeza', 1, 100)),

  comando('pararlimpeza', 'Desativa a limpeza automática de um canal.')
    .addChannelOption(o => o.setName('canal').setDescription('Canal')
      .addChannelTypes(ChannelType.GuildText).setRequired(true)),

  comando('cargotemporario', 'Entrega um cargo por tempo limitado.')
    .addUserOption(texto('membro', 'Membro'))
    .addRoleOption(texto('cargo', 'Cargo'))
    .addStringOption(texto('duracao', 'Ex.: 30m, 2h ou 7d')),

  comando('canaltemporario', 'Cria um canal que será apagado automaticamente.')
    .addStringOption(texto('nome', 'Nome do canal'))
    .addStringOption(texto('duracao', 'Ex.: 30m, 2h ou 7d'))
    .addStringOption(o => o.setName('tipo').setDescription('Tipo do canal')
      .setRequired(true)
      .addChoices(
        { name: 'Texto', value: 'texto' },
        { name: 'Voz', value: 'voz' }
      ))
    .addUserOption(o => o.setName('membro').setDescription('Pessoa que poderá acessar').setRequired(false)),

  comando('respostaauto', 'Cadastra uma resposta automática.')
    .addStringOption(texto('palavra', 'Palavra ou frase que ativa a resposta'))
    .addStringOption(texto('resposta', 'Resposta do bot')),

  comando('removerresposta', 'Remove uma resposta automática.')
    .addStringOption(texto('palavra', 'Palavra cadastrada')),

  comando('alerta', 'Envia um alerta para um canal.')
    .addChannelOption(o => o.setName('canal').setDescription('Canal')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
    .addStringOption(texto('mensagem', 'Texto do alerta')),

  comando('lembrete', 'Envia um lembrete privado depois de alguns minutos.', false)
    .addIntegerOption(numero('minutos', 'Quando lembrar', 1, 10080))
    .addStringOption(texto('mensagem', 'O que você quer lembrar')),

  comando('backup', 'Gera um backup da estrutura do servidor.'),

  comando('statusauto', 'Define frases para o status automático.')
    .addStringOption(texto('frases', 'Separe as frases com |')),

  comando('statuspadrao', 'Volta ao status automático padrão.')
];

for (const c of comandos) c.toJSON();

function duracao(valor) {
  const m = /^(\d+)(s|m|h|d)$/i.exec(String(valor || '').trim());
  if (!m) return null;

  const quantidade = Number(m[1]);
  const unidade = m[2].toLowerCase();
  const fator = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[unidade];
  const total = quantidade * fator;

  if (!Number.isSafeInteger(total) || total < 5000 || total > 30 * 86400000) return null;
  return total;
}

function canalDeDados(guild) {
  return guild.channels.cache.find(c => c.name === 'shadow-automacoes');
}

async function prepararArmazenamento(guild) {
  let canal = canalDeDados(guild);

  if (!canal) {
    canal = await guild.channels.create({
      name: 'shadow-automacoes',
      type: ChannelType.GuildText,
      permissionOverwrites: [
        { id: guild.id, deny: [P.ViewChannel] },
        {
          id: bot.user.id,
          allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageMessages]
        }
      ]
    });
  }

  canaisDados.set(guild.id, canal);

  let antes;
  let continuar = true;

  while (continuar) {
    const lote = await canal.messages.fetch({ limit: 100, ...(antes ? { before: antes } : {}) });
    if (!lote.size) break;

    for (const msg of lote.values()) {
      if (msg.author.id !== bot.user.id) continue;

      try {
        const item = JSON.parse(msg.content);
        if (!item.id || !item.tipo) continue;
        item.mensagemId = msg.id;
        dados.set(item.id, item);
      } catch {}
    }

    antes = lote.last().id;
    continuar = lote.size === 100;
  }
}

async function salvar(item) {
  const canal = canaisDados.get(item.guildId);
  if (!canal) throw new Error('Armazenamento não preparado.');

  const conteudo = JSON.stringify(item);
  if (conteudo.length > 1900) throw new Error('Configuração muito grande.');

  if (item.mensagemId) {
    const msg = await canal.messages.fetch(item.mensagemId);
    await msg.edit(conteudo);
  } else {
    const msg = await canal.send(conteudo);
    item.mensagemId = msg.id;
  }

  dados.set(item.id, item);
}

async function remover(item) {
  dados.delete(item.id);
  const canal = canaisDados.get(item.guildId);

  if (canal && item.mensagemId) {
    const msg = await canal.messages.fetch(item.mensagemId).catch(() => null);
    if (msg) await msg.delete().catch(() => {});
  }
}

async function criar(tipo, guildId, propriedades) {
  const item = {
    id: randomUUID().slice(0, 8),
    tipo,
    guildId,
    ...propriedades
  };

  await salvar(item);
  return item;
}

async function enviarPrivado(userId, conteudo) {
  const usuario = await bot.users.fetch(userId);
  await usuario.send(conteudo);
}

async function executar(item) {
  const guild = bot.guilds.cache.get(item.guildId);
  if (!guild) return remover(item);

  if (item.tipo === 'mensagem' || item.tipo === 'lembrete' || item.tipo === 'temporizador') {
    if (item.tipo === 'mensagem') {
      const canal = guild.channels.cache.get(item.canalId);
      if (canal) await canal.send(item.conteudo);
    } else {
      await enviarPrivado(item.userId, item.conteudo);
    }
    return remover(item);
  }

  if (item.tipo === 'cargo') {
    const membro = await guild.members.fetch(item.userId).catch(() => null);
    if (membro) await membro.roles.remove(item.roleId).catch(() => {});
    return remover(item);
  }

  if (item.tipo === 'canal') {
    const canal = guild.channels.cache.get(item.canalId);
    if (canal) await canal.delete('Canal temporário expirado').catch(() => {});
    return remover(item);
  }

  if (item.tipo === 'publicacao') {
    const canal = guild.channels.cache.get(item.canalId);
    if (canal) await canal.send(item.conteudo).catch(() => {});
    item.proximaExecucao = Date.now() + item.intervalo;
    return salvar(item);
  }

  if (item.tipo === 'limpeza') {
    const canal = guild.channels.cache.get(item.canalId);
    if (canal && canal.isTextBased()) {
      await canal.bulkDelete(item.quantidade, true).catch(() => {});
    }
    item.proximaExecucao = Date.now() + item.intervalo;
    return salvar(item);
  }
}

async function verificarAgendamentos() {
  if (executando) return;
  executando = true;

  try {
    const agora = Date.now();

    for (const item of [...dados.values()]) {
      if (!item.proximaExecucao || item.proximaExecucao > agora) continue;

      try {
        await executar(item);
      } catch (e) {
        console.error('Automação SHADOW X:', item.tipo, e.message);

        if (['mensagem', 'lembrete', 'temporizador', 'cargo', 'canal'].includes(item.tipo)) {
          await remover(item);
        } else {
          item.proximaExecucao = Date.now() + 60000;
          await salvar(item).catch(() => {});
        }
      }
    }
  } finally {
    executando = false;
  }
}

function atualizarStatus() {
  if (!bot?.user) return;

  const frases = statusPersonalizado?.length
    ? statusPersonalizado
    : [
        `👥 ${bot.guilds.cache.reduce((n, g) => n + g.memberCount, 0)} membros`,
        '🌑 SHADOW X',
        'Use /ajuda'
      ];

  bot.user.setActivity(frases[statusIndex++ % frases.length], { type: 4 });
}

async function tratar(i) {
  const c = i.commandName;
  const op = i.options;

  const privados = ['temporizador', 'lembrete'];
  await i.deferReply(privados.includes(c) ? { flags: MessageFlags.Ephemeral } : { flags: MessageFlags.Ephemeral });

  const admin = i.memberPermissions?.has(P.Administrator);
  if (!privados.includes(c) && !admin) return i.editReply('❌ Apenas administradores podem usar esse comando.');

  if (c === 'temporizador') {
    const segundos = op.getInteger('segundos');
    const mensagem = op.getString('mensagem') || '⏰ Seu temporizador terminou!';
    const item = await criar('temporizador', i.guild.id, {
      userId: i.user.id,
      conteudo: `⏰ **Temporizador finalizado!**\n${mensagem}`,
      proximaExecucao: Date.now() + segundos * 1000
    });
    return i.editReply(`⏱️ Temporizador iniciado! Avisarei você em ${segundos} segundos. ID: \`${item.id}\``);
  }

  if (c === 'programar') {
    const data = Date.parse(op.getString('data'));
    if (!Number.isFinite(data) || data < Date.now() + 10000) {
      return i.editReply('❌ Data inválida. Use ISO com fuso horário, por exemplo: `2026-12-27T18:00:00-03:00`.');
    }
    const item = await criar('mensagem', i.guild.id, {
      canalId: op.getChannel('canal').id,
      conteudo: op.getString('mensagem'),
      proximaExecucao: data
    });
    return i.editReply(`✅ Mensagem programada. ID: \`${item.id}\``);
  }

  if (c === 'publicacao') {
    const item = await criar('publicacao', i.guild.id, {
      canalId: op.getChannel('canal').id,
      conteudo: op.getString('mensagem'),
      intervalo: op.getInteger('intervalo') * 60000,
      proximaExecucao: Date.now() + op.getInteger('intervalo') * 60000
    });
    return i.editReply(`✅ Publicação automática criada. ID: \`${item.id}\``);
  }

  if (c === 'limpezaauto') {
    const canal = op.getChannel('canal');
    if ([...dados.values()].some(x => x.tipo === 'limpeza' && x.canalId === canal.id)) {
      return i.editReply('Já existe uma limpeza automática nesse canal.');
    }
    const minutos = op.getInteger('intervalo');
    const item = await criar('limpeza', i.guild.id, {
      canalId: canal.id,
      quantidade: op.getInteger('quantidade'),
      intervalo: minutos * 60000,
      proximaExecucao: Date.now() + minutos * 60000
    });
    return i.editReply(`🧹 Limpeza automática ativada em ${canal}. Ela apagará até ${item.quantidade} mensagens a cada ${minutos} minutos. ID: \`${item.id}\``);
  }

  if (c === 'pararlimpeza') {
    const canal = op.getChannel('canal');
    const item = [...dados.values()].find(x => x.tipo === 'limpeza' && x.canalId === canal.id);
    if (!item) return i.editReply('Não existe limpeza automática nesse canal.');
    await remover(item);
    return i.editReply('✅ Limpeza automática desativada.');
  }

  if (c === 'cargotemporario') {
    const membro = op.getMember('membro');
    const cargo = op.getRole('cargo');
    const tempo = duracao(op.getString('duracao'));

    if (!tempo) return i.editReply('Duração inválida. Use `30m`, `2h` ou `7d` (mínimo 5 segundos e máximo 30 dias).');
    if (!membro || !cargo) return i.editReply('Membro ou cargo inválido.');
    if (cargo.managed || cargo.position >= i.guild.members.me.roles.highest.position) {
      return i.editReply('Não consigo gerenciar esse cargo. Verifique a hierarquia.');
    }

    await membro.roles.add(cargo);
    const item = await criar('cargo', i.guild.id, {
      userId: membro.id,
      roleId: cargo.id,
      proximaExecucao: Date.now() + tempo
    });
    return i.editReply(`✅ ${cargo} entregue a ${membro} temporariamente. ID: \`${item.id}\``);
  }

  if (c === 'canaltemporario') {
    const nome = op.getString('nome').toLowerCase().replace(/[^a-z0-9-]/g, '-').slice(0, 80);
    const tempo = duracao(op.getString('duracao'));
    if (!tempo) return i.editReply('Duração inválida. Use `30m`, `2h` ou `7d` (mínimo 5 segundos e máximo 30 dias).');

    const membro = op.getMember('membro') || i.member;
    const tipo = op.getString('tipo') === 'voz' ? ChannelType.GuildVoice : ChannelType.GuildText;
    const permissoes = [
      { id: i.guild.id, deny: [P.ViewChannel] },
      { id: membro.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.Connect] },
      { id: bot.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels, P.Connect] }
    ];

    const canal = await i.guild.channels.create({
      name,
      type: tipo,
      permissionOverwrites: permissoes
    });

    await criar('canal', i.guild.id, {
      canalId: canal.id,
      proximaExecucao: Date.now() + tempo
    });
    return i.editReply(`✅ Canal temporário criado: ${canal}. Será removido após o prazo.`);
  }

  if (c === 'respostaauto') {
    const palavra = op.getString('palavra').trim().toLowerCase();
    const resposta = op.getString('resposta').trim();

    if (palavra.length < 2 || resposta.length > 1500) {
      return i.editReply('A palavra precisa ter pelo menos 2 caracteres e a resposta até 1500.');
    }

    const antiga = [...dados.values()].find(x =>
      x.tipo === 'resposta' && x.guildId === i.guild.id && x.palavra === palavra
    );
    if (antiga) await remover(antiga);

    await criar('resposta', i.guild.id, { palavra, conteudo: resposta });
    return i.editReply(`✅ Resposta automática cadastrada para **${palavra}**.`);
  }

  if (c === 'removerresposta') {
    const palavra = op.getString('palavra').trim().toLowerCase();
    const item = [...dados.values()].find(x =>
      x.tipo === 'resposta' && x.guildId === i.guild.id && x.palavra === palavra
    );
    if (!item) return i.editReply('Não encontrei essa resposta automática.');
    await remover(item);
    return i.editReply('✅ Resposta automática removida.');
  }

  if (c === 'alerta') {
    const canal = op.getChannel('canal');
    await canal.send({
      embeds: [cartao('🚨 ALERTA SHADOW X', op.getString('mensagem'))]
    });
    return i.editReply(`✅ Alerta enviado para ${canal}.`);
  }

  if (c === 'lembrete') {
    const minutos = op.getInteger('minutos');
    const item = await criar('lembrete', i.guild.id, {
      userId: i.user.id,
      conteudo: `🔔 **Seu lembrete:**\n${op.getString('mensagem')}`,
      proximaExecucao: Date.now() + minutos * 60000
    });
    return i.editReply(`🔔 Lembrete criado! Vou enviar uma mensagem privada em ${minutos} minutos. ID: \`${item.id}\``);
  }

  if (c === 'backup') {
    const canais = i.guild.channels.cache.map(x => ({
      id: x.id,
      nome: x.name,
      tipo: x.type,
      categoria: x.parentId,
      posicao: x.position
    }));

    const cargos = i.guild.roles.cache
      .filter(x => x.id !== i.guild.id)
      .map(x => ({
        id: x.id,
        nome: x.name,
        cor: x.hexColor,
        posicao: x.position,
        permissões: x.permissions.bitfield.toString()
      }));

    const backup = {
      servidor: i.guild.name,
      servidorId: i.guild.id,
      criadoEm: new Date().toISOString(),
      canais,
      cargos
    };

    const arquivo = new AttachmentBuilder(
      Buffer.from(JSON.stringify(backup, null, 2), 'utf8'),
      { name: `shadow-x-backup-${i.guild.id}.json` }
    );

    return i.editReply({
      content: '✅ Backup da estrutura do servidor gerado. Guarde esse arquivo em local seguro.',
      files: [arquivo]
    });
  }

  if (c === 'statusauto') {
    const frases = op.getString('frases').split('|').map(x => x.trim()).filter(Boolean);
    if (!frases.length || frases.length > 10 || frases.some(x => x.length > 100)) {
      return i.editReply('Informe de 1 a 10 frases, cada uma com até 100 caracteres, separadas por |.');
    }

    statusPersonalizado = frases;
    const antiga = [...dados.values()].find(x => x.tipo === 'status' && x.guildId === i.guild.id);
    if (antiga) await remover(antiga);
    await criar('status', i.guild.id, { frases });
    atualizarStatus();
    return i.editReply('✅ Status automático atualizado.');
  }

  if (c === 'statuspadrao') {
    statusPersonalizado = null;
    const antiga = [...dados.values()].find(x => x.tipo === 'status' && x.guildId === i.guild.id);
    if (antiga) await remover(antiga);
    atualizarStatus();
    return i.editReply('✅ Status padrão restaurado.');
  }
}

async function mensagem(m) {
  if (!m.guild || m.author.bot || !m.content) return;

  const agora = Date.now();
  const chave = `${m.guild.id}:${m.channel.id}:${m.author.id}`;
  if ((cooldowns.get(chave) || 0) > agora) return;

  const conteudo = m.content.toLowerCase();
  const resposta = [...dados.values()].find(x =>
    x.tipo === 'resposta' &&
    x.guildId === m.guild.id &&
    conteudo.includes(x.palavra)
  );

  if (!resposta) return;

  cooldowns.set(chave, agora + 10000);
  await m.reply({
    content: resposta.conteudo,
    allowedMentions: { parse: [] }
  }).catch(() => {});
}

async function iniciar(cliente) {
  bot = cliente;

  for (const guild of bot.guilds.cache.values()) {
    await prepararArmazenamento(guild);
  }

  const statusSalvo = [...dados.values()].find(x => x.tipo === 'status');
  if (statusSalvo) statusPersonalizado = statusSalvo.frases;

  setInterval(verificarAgendamentos, 15000);
  setInterval(atualizarStatus, 30000);
  setInterval(() => {
    for (const [chave, tempo] of cooldowns) {
      if (tempo < Date.now()) cooldowns.delete(chave);
    }
  }, 60000);

  atualizarStatus();
  console.log('Automações SHADOW X carregadas.');
}

module.exports = {
  comandos: comandos.map(c => c.toJSON()),
  nomes,
  tratar,
  iniciar,
  mensagem
};
