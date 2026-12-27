
'use strict';

// ======================================================
// SHADOW X — SISTEMA AVANÇADO DE AUTOMAÇÕES
// Discord.js v14 | Node.js
// ======================================================

const {
  SlashCommandBuilder: Cmd,
  EmbedBuilder,
  ChannelType,
  PermissionFlagsBits: P,
  MessageFlags
} = require('discord.js');

const { randomUUID } = require('crypto');

// ======================================================
// CONFIGURAÇÕES
// ======================================================

const COR = 0xFFFFFF;
const CANAL_DADOS = 'shadow-automacoes';

let bot = null;
let tarefas = new Map();
let canaisDados = new Map();
let cooldowns = new Map();

let statusPersonalizado = null;
let intervaloPrincipal = null;
let carregado = false;

const MAX_TAREFAS = 500;

// ======================================================
// EMBEDS E RESPOSTAS
// ======================================================

function embed(titulo, descricao) {
  return new EmbedBuilder()
    .setColor(COR)
    .setTitle(`SHADOW X | ${titulo}`)
    .setDescription(descricao)
    .setFooter({ text: 'SHADOW X • Sistema de automações' })
    .setTimestamp();
}

async function responder(i, texto, cor = COR) {
  const e = new EmbedBuilder()
    .setColor(cor)
    .setDescription(texto)
    .setFooter({ text: 'SHADOW X • Automação' });

  if (i.deferred || i.replied) {
    return i.editReply({ embeds: [e] });
  }

  return i.reply({
    embeds: [e],
    flags: MessageFlags.Ephemeral
  });
}

function admin(i) {
  return Boolean(i.memberPermissions?.has(P.Administrator));
}

function numero(valor, minimo, maximo) {
  return Number.isInteger(valor) &&
    valor >= minimo &&
    valor <= maximo;
}

function limparTexto(texto, limite = 1800) {
  return String(texto || '').trim().slice(0, limite);
}

function nomeSeguro(nome) {
  return String(nome || 'temporario')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90) || 'temporario';
}

// ======================================================
// COMANDOS
// ======================================================

const comandos = [];

function comando(nome, descricao, administrador = true) {
  const c = new Cmd()
    .setName(nome)
    .setDescription(descricao);

  if (administrador) {
    c.setDefaultMemberPermissions(P.Administrator);
  }

  comandos.push(c);
  return c;
}

comando('temporizador', 'Executar um temporizador', false)
  .addIntegerOption(o =>
    o.setName('segundos')
      .setDescription('Tempo em segundos')
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(86400))
  .addStringOption(o =>
    o.setName('mensagem')
      .setDescription('Mensagem ao terminar')
      .setMaxLength(1500));

comando('programar', 'Programar uma publicação')
  .addChannelOption(o =>
    o.setName('canal')
      .setDescription('Canal de destino')
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(true))
  .addStringOption(o =>
    o.setName('data')
      .setDescription('Data e hora ISO (ex: 2027-01-01T12:00:00)')
      .setRequired(true))
  .addStringOption(o =>
    o.setName('mensagem')
      .setDescription('Mensagem da publicação')
      .setRequired(true)
      .setMaxLength(1800));

comando('publicacao', 'Criar publicação recorrente')
  .addChannelOption(o =>
    o.setName('canal')
      .setDescription('Canal de destino')
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(true))
  .addIntegerOption(o =>
    o.setName('intervalo')
      .setDescription('Intervalo em minutos')
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(43200))
  .addStringOption(o =>
    o.setName('mensagem')
      .setDescription('Mensagem automática')
      .setRequired(true)
      .setMaxLength(1800));

comando('limpezaauto', 'Configurar limpeza automática')
  .addChannelOption(o =>
    o.setName('canal')
      .setDescription('Canal que será limpo')
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(true))
  .addIntegerOption(o =>
    o.setName('intervalo')
      .setDescription('Intervalo em minutos')
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(10080))
  .addIntegerOption(o =>
    o.setName('quantidade')
      .setDescription('Quantidade de mensagens')
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(100));

comando('pararlimpeza', 'Parar limpeza automática')
  .addChannelOption(o =>
    o.setName('canal')
      .setDescription('Canal')
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(true));

comando('cargotemporario', 'Dar um cargo temporário')
  .addUserOption(o =>
    o.setName('membro')
      .setDescription('Membro')
      .setRequired(true))
  .addRoleOption(o =>
    o.setName('cargo')
      .setDescription('Cargo temporário')
      .setRequired(true))
  .addIntegerOption(o =>
    o.setName('duracao')
      .setDescription('Duração em minutos')
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(525600));

comando('canaltemporario', 'Criar canal temporário')
  .addStringOption(o =>
    o.setName('nome')
      .setDescription('Nome do canal')
      .setRequired(true)
      .setMaxLength(90))
  .addIntegerOption(o =>
    o.setName('duracao')
      .setDescription('Duração em minutos')
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(10080))
  .addStringOption(o =>
    o.setName('tipo')
      .setDescription('Tipo do canal')
      .setRequired(true)
      .addChoices(
        { name: 'Texto', value: 'texto' },
        { name: 'Voz', value: 'voz' }
      ))
  .addUserOption(o =>
    o.setName('membro')
      .setDescription('Membro que poderá acessar')
      .setRequired(false));

comando('respostaauto', 'Criar resposta automática')
  .addStringOption(o =>
    o.setName('palavra')
      .setDescription('Palavra ou expressão')
      .setRequired(true)
      .setMaxLength(100))
  .addStringOption(o =>
    o.setName('resposta')
      .setDescription('Resposta do bot')
      .setRequired(true)
      .setMaxLength(1500));

comando('removerresposta', 'Remover resposta automática')
  .addStringOption(o =>
    o.setName('palavra')
      .setDescription('Palavra cadastrada')
      .setRequired(true)
      .setMaxLength(100));

comando('alerta', 'Enviar um alerta para um canal')
  .addChannelOption(o =>
    o.setName('canal')
      .setDescription('Canal de destino')
      .addChannelTypes(ChannelType.GuildText)
      .setRequired(true))
  .addStringOption(o =>
    o.setName('mensagem')
      .setDescription('Texto do alerta')
      .setRequired(true)
      .setMaxLength(1800));

comando('lembrete', 'Criar um lembrete', false)
  .addIntegerOption(o =>
    o.setName('minutos')
      .setDescription('Tempo em minutos')
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(10080))
  .addStringOption(o =>
    o.setName('mensagem')
      .setDescription('Texto do lembrete')
      .setRequired(true)
      .setMaxLength(1500));

comando('backup', 'Criar backup da estrutura do servidor');

comando('statusauto', 'Configurar status personalizado')
  .addStringOption(o =>
    o.setName('frases')
      .setDescription('Separe as frases com |')
      .setRequired(true)
      .setMaxLength(500));

comando('statuspadrao', 'Restaurar status padrão');

comando('listarautomacoes', 'Listar automações cadastradas');

comando('cancelarautomacao', 'Cancelar uma automação')
  .addStringOption(o =>
    o.setName('id')
      .setDescription('ID da automação')
      .setRequired(true));

// ======================================================
// ARMAZENAMENTO PERSISTENTE
// ======================================================

function tarefasDoServidor(guildId) {
  if (!tarefas.has(guildId)) {
    tarefas.set(guildId, []);
  }

  return tarefas.get(guildId);
}

async function prepararArmazenamento(guild) {
  let canal = guild.channels.cache.find(
    c => c.name === CANAL_DADOS &&
      c.type === ChannelType.GuildText
  );

  if (!canal) {
    canal = await guild.channels.create({
      name: CANAL_DADOS,
      type: ChannelType.GuildText,
      topic: 'Armazenamento interno do SHADOW X.',
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [P.ViewChannel]
        },
        {
          id: bot.user.id,
          allow: [
            P.ViewChannel,
            P.SendMessages,
            P.ReadMessageHistory,
            P.ManageMessages
          ]
        }
      ]
    });
  }

  canaisDados.set(guild.id, canal);

  const mensagens = await canal.messages.fetch({ limit: 100 });

  const registro = mensagens.find(
    m => m.author.id === bot.user.id &&
      m.content.startsWith('SHADOW_AUTOMACOES:')
  );

  if (registro) {
    try {
      const dados = JSON.parse(
        registro.content.slice('SHADOW_AUTOMACOES:'.length)
      );

      tarefas.set(
        guild.id,
        Array.isArray(dados.tarefas) ? dados.tarefas : []
      );

      if (dados.status && Array.isArray(dados.status)) {
        statusPersonalizado = dados.status;
      }
    } catch (e) {
      console.error('[SHADOW X] Erro ao carregar dados:', e);
    }
  } else {
    tarefasDoServidor(guild.id);
  }
}

async function salvar(guildId) {
  const canal = canaisDados.get(guildId);
  if (!canal) return;

  const dados = {
    tarefas: tarefasDoServidor(guildId),
    status: statusPersonalizado
  };

  const conteudo =
    'SHADOW_AUTOMACOES:' + JSON.stringify(dados);

  try {
    const mensagens = await canal.messages.fetch({ limit: 100 });

    const registro = mensagens.find(
      m => m.author.id === bot.user.id &&
        m.content.startsWith('SHADOW_AUTOMACOES:')
    );

    if (registro) {
      await registro.edit({ content: conteudo });
    } else {
      await canal.send({ content: conteudo });
    }
  } catch (e) {
    console.error('[SHADOW X] Erro ao salvar:', e);
  }
}

// ======================================================
// CRIAR E REMOVER TAREFAS
// ======================================================

function novaTarefa(guildId, dados) {
  const lista = tarefasDoServidor(guildId);

  if (lista.length >= MAX_TAREFAS) {
    throw new Error('Limite de automações atingido neste servidor.');
  }

  const tarefa = {
    id: randomUUID().slice(0, 8),
    guildId,
    tentativas: 0,
    criada: Date.now(),
    ...dados
  };

  lista.push(tarefa);
  return tarefa;
}

async function removerTarefa(guildId, id) {
  const lista = tarefasDoServidor(guildId);
  const tamanho = lista.length;

  tarefas.set(
    guildId,
    lista.filter(t => t.id !== id)
  );

  if (tarefasDoServidor(guildId).length === tamanho) {
    return false;
  }

  await salvar(guildId);
  return true;
}

// ======================================================
// EXECUTOR DE TAREFAS
// ======================================================

async function executarTarefa(t) {
  const guild = bot.guilds.cache.get(t.guildId);
  if (!guild) return true;

  try {
    switch (t.tipo) {
      case 'mensagem':
      case 'publicacao': {
        const canal = await guild.channels.fetch(t.canalId).catch(() => null);
        if (!canal || !canal.isTextBased()) return true;

        await canal.send({
          content: t.mensagem,
          allowedMentions: { parse: [] }
        });

        if (t.tipo === 'publicacao') {
          t.proxima = Date.now() + t.intervalo;
          return false;
        }

        return true;
      }

      case 'lembrete':
      case 'timer': {
        const usuario = await bot.users.fetch(t.usuarioId).catch(() => null);

        if (usuario) {
          await usuario.send({
            embeds: [
              embed(
                t.tipo === 'timer' ? 'Temporizador finalizado' : 'Lembrete',
                t.mensagem
              )
            ]
          });
        }

        return true;
      }

      case 'cargo': {
        const membro = await guild.members.fetch(t.usuarioId).catch(() => null);
        if (!membro) return true;

        await membro.roles.remove(t.cargoId).catch(() => {});
        return true;
      }

      case 'canal': {
        const canal = await guild.channels.fetch(t.canalId).catch(() => null);

        if (canal) {
          await canal.delete('SHADOW X: canal temporário expirado');
        }

        return true;
      }

      case 'limpeza': {
        const canal = await guild.channels.fetch(t.canalId).catch(() => null);

        if (!canal || !canal.isTextBased() || !canal.bulkDelete) {
          return true;
        }

        await canal.bulkDelete(t.quantidade, true).catch(() => {});

        t.proxima = Date.now() + t.intervalo;
        return false;
      }

      default:
        return true;
    }
  } catch (e) {
    console.error('[SHADOW X] Erro na tarefa:', t.id, e);

    t.tentativas = (t.tentativas || 0) + 1;

    if (t.tentativas >= 5) {
      console.error('[SHADOW X] Tarefa removida após 5 falhas:', t.id);
      return true;
    }

    t.proxima = Date.now() + 60000;
    return false;
  }
}

async function verificarAgendamentos() {
  if (!bot) return;

  for (const [guildId, lista] of tarefas.entries()) {
    let alterou = false;

    for (const tarefa of [...lista]) {
      if (!tarefa.proxima || tarefa.proxima > Date.now()) continue;

      const remover = await executarTarefa(tarefa);

      if (remover) {
        await removerTarefa(guildId, tarefa.id);
        alterou = true;
      } else {
        alterou = true;
      }
    }

    if (alterou) {
      await salvar(guildId);
    }
  }
}

// ======================================================
// COMANDOS — TEMPORIZADOR E LEMBRETE
// ======================================================

async function criarTemporizador(i, tipo) {
  const segundos = i.options.getInteger('segundos');
  const mensagem = limparTexto(
    i.options.getString('mensagem') || 'Seu temporizador terminou!'
  );

  const t = novaTarefa(i.guildId, {
    tipo: 'timer',
    usuarioId: i.user.id,
    mensagem,
    proxima: Date.now() + segundos * 1000
  });

  await salvar(i.guildId);

  return responder(
    i,
    `⏱️ Temporizador iniciado!\n**ID:** \`${t.id}\`\n**Tempo:** ${segundos} segundos.`
  );
}

async function criarLembrete(i) {
  const minutos = i.options.getInteger('minutos');
  const mensagem = limparTexto(i.options.getString('mensagem'));

  const t = novaTarefa(i.guildId, {
    tipo: 'lembrete',
    usuarioId: i.user.id,
    mensagem,
    proxima: Date.now() + minutos * 60000
  });

  await salvar(i.guildId);

  return responder(
    i,
    `🔔 Lembrete criado!\n**ID:** \`${t.id}\`\n**Será enviado em:** ${minutos} minuto(s).`
  );
}

// ======================================================
// COMANDOS — PUBLICAÇÕES
// ======================================================

async function programar(i) {
  const canal = i.options.getChannel('canal');
  const data = i.options.getString('data');
  const mensagem = limparTexto(i.options.getString('mensagem'));

  const timestamp = Date.parse(data);

  if (!Number.isFinite(timestamp) || timestamp <= Date.now()) {
    return responder(i, '❌ Informe uma data futura válida no formato ISO.');
  }

  const t = novaTarefa(i.guildId, {
    tipo: 'mensagem',
    canalId: canal.id,
    mensagem,
    proxima: timestamp
  });

  await salvar(i.guildId);

  return responder(
    i,
    `📅 Publicação programada!\n**ID:** \`${t.id}\`\n**Canal:** ${canal}\n**Data:** <t:${Math.floor(timestamp / 1000)}:F>`
  );
}

async function publicacao(i) {
  const canal = i.options.getChannel('canal');
  const minutos = i.options.getInteger('intervalo');
  const mensagem = limparTexto(i.options.getString('mensagem'));

  const t = novaTarefa(i.guildId, {
    tipo: 'publicacao',
    canalId: canal.id,
    mensagem,
    intervalo: minutos * 60000,
    proxima: Date.now() + minutos * 60000
  });

  await salvar(i.guildId);

  return responder(
    i,
    `🔁 Publicação recorrente criada!\n**ID:** \`${t.id}\`\n**Canal:** ${canal}\n**Intervalo:** ${minutos} minutos.`
  );
}

// ======================================================
// COMANDOS — LIMPEZA AUTOMÁTICA
// ======================================================

async function limpezaAuto(i) {
  const canal = i.options.getChannel('canal');
  const minutos = i.options.getInteger('intervalo');
  const quantidade = i.options.getInteger('quantidade');

  const t = novaTarefa(i.guildId, {
    tipo: 'limpeza',
    canalId: canal.id,
    intervalo: minutos * 60000,
    quantidade,
    proxima: Date.now() + minutos * 60000
  });

  await salvar(i.guildId);

  return responder(
    i,
    `🧹 Limpeza automática configurada!\n**ID:** \`${t.id}\`\n**Canal:** ${canal}\n**Quantidade:** ${quantidade}\n**Intervalo:** ${minutos} minutos.`
  );
}

async function pararLimpeza(i) {
  const canal = i.options.getChannel('canal');
  const lista = tarefasDoServidor(i.guildId);

  const removidas = lista.filter(
    t => t.tipo === 'limpeza' && t.canalId === canal.id
  );

  tarefas.set(
    i.guildId,
    lista.filter(
      t => !(t.tipo === 'limpeza' && t.canalId === canal.id)
    )
  );

  await salvar(i.guildId);

  return responder(
    i,
    removidas.length
      ? `✅ Limpeza automática parada em ${canal}.`
      : 'Não encontrei uma limpeza automática nesse canal.'
  );
}

// ======================================================
// COMANDOS — CARGOS TEMPORÁRIOS
// ======================================================

async function cargoTemporario(i) {
  const usuario = i.options.getUser('membro');
  const cargo = i.options.getRole('cargo');
  const minutos = i.options.getInteger('duracao');

  const membro = await i.guild.members.fetch(usuario.id).catch(() => null);
  const botMembro = await i.guild.members.fetchMe();

  if (!membro) {
    return responder(i, '❌ Membro não encontrado.');
  }

  if (cargo.managed ||
      cargo.position >= botMembro.roles.highest.position) {
    return responder(i, '❌ Não consigo gerenciar esse cargo. Verifique a hierarquia.');
  }

  if (cargo.position >= i.member.roles.highest.position &&
      i.guild.ownerId !== i.user.id) {
    return responder(i, '❌ Esse cargo está acima do seu cargo mais alto.');
  }

  await membro.roles.add(cargo);

  const t = novaTarefa(i.guildId, {
    tipo: 'cargo',
    usuarioId: usuario.id,
    cargoId: cargo.id,
    proxima: Date.now() + minutos * 60000
  });

  await salvar(i.guildId);

  return responder(
    i,
    `✅ Cargo temporário aplicado!\n**Membro:** ${usuario}\n**Cargo:** ${cargo}\n**Duração:** ${minutos} minutos.\n**ID:** \`${t.id}\``
  );
}

// ======================================================
// COMANDOS — CANAIS TEMPORÁRIOS
// ======================================================

async function canalTemporario(i) {
  const nome = nomeSeguro(i.options.getString('nome'));
  const minutos = i.options.getInteger('duracao');
  const tipo = i.options.getString('tipo');
  const membro = i.options.getUser('membro');

  const tipoCanal = tipo === 'voz'
    ? ChannelType.GuildVoice
    : ChannelType.GuildText;

  const permissoes = [
    {
      id: i.guild.roles.everyone.id,
      deny: [P.ViewChannel]
    },
    {
      id: bot.user.id,
      allow: [
        P.ViewChannel,
        P.ManageChannels,
        P.Connect,
        P.Speak,
        P.SendMessages,
        P.ReadMessageHistory
      ]
    },
    {
      id: i.user.id,
      allow: [
        P.ViewChannel,
        P.Connect,
        P.Speak,
        P.SendMessages,
        P.ReadMessageHistory
      ]
    }
  ];

  if (membro) {
    permissoes.push({
      id: membro.id,
      allow: [
        P.ViewChannel,
        P.Connect,
        P.Speak,
        P.SendMessages,
        P.ReadMessageHistory
      ]
    });
  }

  const canal = await i.guild.channels.create({
    name,
    type: tipoCanal,
    permissionOverwrites: permissoes,
    reason: 'SHADOW X: canal temporário'
  });

  const t = novaTarefa(i.guildId, {
    tipo: 'canal',
    canalId: canal.id,
    proxima: Date.now() + minutos * 60000
  });

  await salvar(i.guildId);

  return responder(
    i,
    `✅ Canal temporário criado!\n**Canal:** ${canal}\n**Duração:** ${minutos} minutos.\n**ID:** \`${t.id}\``
  );
}

// ======================================================
// COMANDOS — RESPOSTAS AUTOMÁTICAS
// ======================================================

async function respostaAuto(i) {
  const palavra = limparTexto(
    i.options.getString('palavra').toLowerCase(),
    100
  );

  const resposta = limparTexto(i.options.getString('resposta'));

  if (palavra.length < 2) {
    return responder(i, '❌ A palavra precisa ter pelo menos 2 caracteres.');
  }

  const lista = tarefasDoServidor(i.guildId);

  const existente = lista.find(
    t => t.tipo === 'resposta' && t.palavra === palavra
  );

  if (existente) {
    existente.resposta = resposta;
  } else {
    novaTarefa(i.guildId, {
      tipo: 'resposta',
      palavra,
      resposta
    });
  }

  await salvar(i.guildId);

  return responder(
    i,
    `✅ Resposta automática configurada!\n**Palavra:** \`${palavra}\`\n**Resposta:** ${resposta}`
  );
}

async function removerResposta(i) {
  const palavra = limparTexto(
    i.options.getString('palavra').toLowerCase(),
    100
  );

  const lista = tarefasDoServidor(i.guildId);
  const tamanho = lista.length;

  tarefas.set(
    i.guildId,
    lista.filter(
      t => !(t.tipo === 'resposta' && t.palavra === palavra)
    )
  );

  await salvar(i.guildId);

  return responder(
    i,
    tarefasDoServidor(i.guildId).length < tamanho
      ? `✅ Resposta automática \`${palavra}\` removida.`
      : '❌ Essa palavra não está cadastrada.'
  );
}

// ======================================================
// SISTEMA DE MENSAGENS AUTOMÁTICAS
// ======================================================

async function mensagem(m) {
  if (!m.guild || m.author.bot || !m.content) return;

  const lista = tarefasDoServidor(m.guild.id);
  const respostas = lista.filter(t => t.tipo === 'resposta');

  if (!respostas.length) return;

  const chave = `${m.guild.id}:${m.author.id}`;
  const agora = Date.now();

  if ((cooldowns.get(chave) || 0) > agora) return;

  const conteudo = m.content.toLowerCase();

  const encontrada = respostas.find(
    t => conteudo.includes(t.palavra)
  );

  if (!encontrada) return;

  cooldowns.set(chave, agora + 5000);

  await m.channel.send({
    content: encontrada.resposta,
    allowedMentions: { parse: [] }
  }).catch(() => {});
}

// ======================================================
// COMANDOS — ALERTAS E BACKUP
// ======================================================

async function alerta(i) {
  const canal = i.options.getChannel('canal');
  const mensagem = limparTexto(i.options.getString('mensagem'));

  await canal.send({
    embeds: [
      embed('Alerta', mensagem)
    ],
    allowedMentions: { parse: [] }
  });

  return responder(i, `📢 Alerta enviado para ${canal}.`);
}

async function backup(i) {
  const canais = await i.guild.channels.fetch();

  const estrutura = canais
    .filter(Boolean)
    .map(c => ({
      nome: c.name,
      id: c.id,
      tipo: c.type,
      categoria: c.parentId,
      posicao: c.position
    }));

  const cargos = i.guild.roles.cache
    .filter(r => r.id !== i.guild.id)
    .map(r => ({
      nome: r.name,
      cor: r.hexColor,
      posicao: r.position,
      separado: r.hoist,
      mentionable: r.mentionable
    }));

  const dados = {
    servidor: i.guild.name,
    servidorId: i.guild.id,
    criadoEm: new Date().toISOString(),
    canais: estrutura,
    cargos
  };

  const arquivo = Buffer.from(
    JSON.stringify(dados, null, 2),
    'utf8'
  );

  const { AttachmentBuilder } = require('discord.js');

  const anexo = new AttachmentBuilder(arquivo, {
    name: `shadow-backup-${i.guild.id}.json`
  });

  return i.reply({
    embeds: [
      embed(
        'Backup criado',
        `✅ Backup da estrutura gerado.\n\n**Canais:** ${estrutura.length}\n**Cargos:** ${cargos.length}\n\n> Este backup registra a estrutura, mas não restaura mensagens ou permissões automaticamente.`
      )
    ],
    files: [anexo],
    flags: MessageFlags.Ephemeral
  });
}

// ======================================================
// SISTEMA DE STATUS
// ======================================================

async function configurarStatus(i) {
  const frases = i.options.getString('frases')
    .split('|')
    .map(f => limparTexto(f, 100))
    .filter(Boolean)
    .slice(0, 10);

  if (!frases.length) {
    return responder(i, '❌ Informe pelo menos uma frase.');
  }

  statusPersonalizado = frases;

  for (const guildId of tarefas.keys()) {
    await salvar(guildId);
  }

  return responder(
    i,
    `✅ Status personalizado configurado!\n\n${frases.map((f, n) => `**${n + 1}.** ${f}`).join('\n')}`
  );
}

async function restaurarStatus(i) {
  statusPersonalizado = null;

  for (const guildId of tarefas.keys()) {
    await salvar(guildId);
  }

  return responder(i, '✅ O status personalizado foi removido.');
}

function atualizarStatus() {
  if (!bot?.user) return;

  const frases = statusPersonalizado?.length
    ? statusPersonalizado
    : [
        'SHADOW X',
        'Protegendo sua comunidade',
        'Use /ajuda',
        `${bot.guilds.cache.size} servidores`
      ];

  const frase = frases[Math.floor(Math.random() * frases.length)];

  bot.user.setActivity(frase).catch(() => {});
}

// ======================================================
// LISTAR E CANCELAR
// ======================================================

async function listar(i) {
  const lista = tarefasDoServidor(i.guildId);

  if (!lista.length) {
    return responder(i, '📭 Não existem automações cadastradas.');
  }

  const texto = lista.slice(0, 25).map(t => {
    const nomes = {
      mensagem: 'Publicação agendada',
      publicacao: 'Publicação recorrente',
      limpeza: 'Limpeza automática',
      cargo: 'Cargo temporário',
      canal: 'Canal temporário',
      lembrete: 'Lembrete',
      timer: 'Temporizador',
      resposta: 'Resposta automática'
    };

    const quando = t.proxima
      ? ` • <t:${Math.floor(t.proxima / 1000)}:R>`
      : '';

    return `**${nomes[t.tipo] || t.tipo}**\nID: \`${t.id}\`${quando}`;
  }).join('\n\n');

  return responder(
    i,
    `📋 **Automações: ${lista.length}**\n\n${texto}`
  );
}

async function cancelar(i) {
  const id = i.options.getString('id');
  const sucesso = await removerTarefa(i.guildId, id);

  return responder(
    i,
    sucesso
      ? `✅ Automação \`${id}\` cancelada.`
      : `❌ Não encontrei a automação \`${id}\`.`
  );
}

// ======================================================
// ROTEADOR DE COMANDOS
// ======================================================

const nomes = new Set(comandos.map(c => c.name));

async function tratar(i) {
  if (!i.isChatInputCommand()) return;

  if (!nomes.has(i.commandName)) return;

  const comandoNome = i.commandName;

  const publicos = ['temporizador', 'lembrete'];

  if (!publicos.includes(comandoNome) && !admin(i)) {
    return responder(i, '❌ Você precisa ser administrador para usar esse comando.');
  }

  try {
    switch (comandoNome) {
      case 'temporizador':
        return await criarTemporizador(i, 'timer');

      case 'lembrete':
        return await criarLembrete(i);

      case 'programar':
        return await programar(i);

      case 'publicacao':
        return await publicacao(i);

      case 'limpezaauto':
        return await limpezaAuto(i);

      case 'pararlimpeza':
        return await pararLimpeza(i);

      case 'cargotemporario':
        return await cargoTemporario(i);

      case 'canaltemporario':
        return await canalTemporario(i);

      case 'respostaauto':
        return await respostaAuto(i);

      case 'removerresposta':
        return await removerResposta(i);

      case 'alerta':
        return await alerta(i);

      case 'backup':
        return await backup(i);

      case 'statusauto':
        return await configurarStatus(i);

      case 'statuspadrao':
        return await restaurarStatus(i);

      case 'listarautomacoes':
        return await listar(i);

      case 'cancelarautomacao':
        return await cancelar(i);
    }
  } catch (e) {
    console.error(`[SHADOW X] Erro em /${comandoNome}:`, e);

    if (i.deferred || i.replied) {
      return i.editReply({
        content: '❌ Ocorreu um erro ao executar essa automação.',
        embeds: []
      }).catch(() => {});
    }

    return responder(
      i,
      '❌ Não foi possível executar. Verifique as permissões do bot e tente novamente.'
    ).catch(() => {});
  }
}

// ======================================================
// INICIALIZAÇÃO
// ======================================================

async function iniciar(cliente) {
  if (bot) return;

  bot = cliente;

  for (const guild of bot.guilds.cache.values()) {
    await prepararArmazenamento(guild).catch(e => {
      console.error(
        `[SHADOW X] Não foi possível preparar ${guild.name}:`,
        e
      );
    });
  }

  bot.on('guildCreate', async guild => {
    await prepararArmazenamento(guild).catch(console.error);
  });

  if (intervaloPrincipal) {
    clearInterval(intervaloPrincipal);
  }

  intervaloPrincipal = setInterval(async () => {
    await verificarAgendamentos().catch(console.error);
    atualizarStatus();
  }, 15000);

  atualizarStatus();

  console.log('[SHADOW X] Sistema de automações iniciado.');
}

// ======================================================
// EXPORTAÇÕES
// ======================================================

module.exports = {
  comandos: comandos.map(c => c.toJSON()),
  nomes,
  tratar,
  iniciar,
  mensagem
};
