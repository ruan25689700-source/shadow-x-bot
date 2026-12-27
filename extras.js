
'use strict';

// ======================================================
// SHADOW X — COMANDOS EXTRAS
// ======================================================

const { randomInt } = require('crypto');

const {
  SlashCommandBuilder: Cmd,
  EmbedBuilder,
  ChannelType,
  PermissionFlagsBits: P,
  MessageFlags
} = require('discord.js');

// ======================================================
// CONFIGURAÇÕES
// ======================================================

const COR = 0xFFFFFF;

const comandos = [];
const nomes = new Set();

const cronometros = new Map();

let intervalosIniciados = false;

// ======================================================
// EMBEDS
// ======================================================

const cartao = (titulo, texto) =>
  new EmbedBuilder()
    .setColor(COR)
    .setTitle(titulo)
    .setDescription(texto)
    .setFooter({
      text: 'SHADOW X • Sistema inteligente'
    })
    .setTimestamp();

// ======================================================
// CONSTRUTORES
// ======================================================

const novo = (nome, descricao, admin = false) => {
  const c = new Cmd()
    .setName(nome)
    .setDescription(descricao);

  if (admin) {
    c.setDefaultMemberPermissions(P.Administrator);
  }

  comandos.push(c);

  return c;
};

const inteiro = (nome, descricao) => o =>
  o.setName(nome)
    .setDescription(descricao)
    .setRequired(true);

const opcionalInteiro = (nome, descricao, minimo, maximo) => o =>
  o.setName(nome)
    .setDescription(descricao)
    .setMinValue(minimo)
    .setMaxValue(maximo)
    .setRequired(false);

// ======================================================
// LISTA DE COMANDOS
// ======================================================

novo('banner', 'Mostra o banner de alguém.')
  .addUserOption(o =>
    o.setName('pessoa')
      .setDescription('Pessoa que deseja consultar')
      .setRequired(false)
  );

novo('clima', 'Consulta o clima de uma cidade.')
  .addStringOption(inteiro('cidade', 'Nome da cidade'));

novo('moeda', 'Converte valores entre moedas.')
  .addNumberOption(o =>
    o.setName('valor')
      .setDescription('Valor que deseja converter')
      .setMinValue(0.01)
      .setMaxValue(1000000000)
      .setRequired(true)
  )
  .addStringOption(inteiro('de', 'Moeda de origem. Ex.: USD'))
  .addStringOption(inteiro('para', 'Moeda de destino. Ex.: BRL'));

novo('sortear', 'Sorteia um número aleatório.')
  .addIntegerOption(inteiro('minimo', 'Número mínimo'))
  .addIntegerOption(inteiro('maximo', 'Número máximo'));

novo('senha', 'Gera uma senha aleatória privada.')
  .addIntegerOption(opcionalInteiro('tamanho', 'Tamanho de 8 a 64 caracteres', 8, 64));

novo('cronometro', 'Inicia ou para seu cronômetro.');

novo('contador', 'Cria um contador de membros.')
  .setDefaultMemberPermissions(P.Administrator);

// ======================================================
// REGISTRO
// ======================================================

for (const c of comandos) {
  const json = c.toJSON();
  nomes.add(json.name);
}

const comandosJSON = comandos.map(c => c.toJSON());

// ======================================================
// REQUISIÇÕES HTTP
// ======================================================

async function json(url) {
  const resposta = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: {
      'User-Agent': 'SHADOW-X-Discord-Bot/2.0'
    }
  });

  if (!resposta.ok) {
    throw new Error(`Serviço respondeu ${resposta.status}.`);
  }

  return resposta.json();
}

// ======================================================
// AUXILIARES
// ======================================================

function moedaValida(valor) {
  return /^[A-Z]{3}$/.test(valor);
}

function formatarNumero(valor) {
  return Number(valor).toLocaleString('pt-BR', {
    maximumFractionDigits: 2
  });
}

function duracaoCronometro(ms) {
  const total = Math.floor(ms / 1000);

  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const segundos = total % 60;

  return `${horas}h ${minutos}min ${segundos}s`;
}

function erroServico(e) {
  console.error('Erro extras SHADOW X:', e.message);

  if (
    String(e.message).includes('fetch failed') ||
    String(e.message).includes('timeout')
  ) {
    return 'O serviço demorou para responder. Tente novamente em alguns instantes.';
  }

  return 'Não consegui concluir essa operação. Tente novamente.';
}

// ======================================================
// COMANDO BANNER
// ======================================================

async function banner(i) {
  const pessoa = i.options.getUser('pessoa') || i.user;

  const usuario = await pessoa.fetch(true);

  const url = usuario.bannerURL({
    size: 1024,
    extension: 'png'
  });

  if (!url) {
    return i.editReply(
      'Essa pessoa ainda não possui um banner personalizado.'
    );
  }

  const embed = cartao(
    '🖼️ BANNER DO USUÁRIO',
    `**Usuário:** ${usuario}\n` +
    `**Nome:** ${usuario.username}`
  )
    .setImage(url);

  return i.editReply({
    embeds: [embed]
  });
}

// ======================================================
// COMANDO CLIMA
// ======================================================

async function clima(i) {
  const cidade = i.options.getString('cidade').trim();

  if (cidade.length < 2 || cidade.length > 100) {
    return i.editReply('Informe um nome de cidade válido.');
  }

  const busca = encodeURIComponent(cidade);

  const geocoding = await json(
    `https://geocoding-api.open-meteo.com/v1/search?name=${busca}&count=1&language=pt&format=json`
  );

  const lugar = geocoding.results?.[0];

  if (!lugar) {
    return i.editReply(
      `Não encontrei a cidade **${cidade}**.`
    );
  }

  const climaAtual = await json(
    'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${lugar.latitude}` +
    `&longitude=${lugar.longitude}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m' +
    '&timezone=auto'
  );

  const atual = climaAtual.current;

  if (!atual) {
    return i.editReply(
      'Não foi possível obter as condições climáticas.'
    );
  }

  const embed = cartao(
    `🌦️ CLIMA — ${lugar.name}`,
    [
      `📍 **Local:** ${lugar.name}, ${lugar.country}`,
      '',
      `🌡️ **Temperatura:** ${atual.temperature_2m} °C`,
      `🤔 **Sensação térmica:** ${atual.apparent_temperature} °C`,
      `💧 **Umidade:** ${atual.relative_humidity_2m}%`,
      `🍃 **Vento:** ${atual.wind_speed_10m} km/h`
    ].join('\n')
  )
    .setFooter({
      text: 'Dados meteorológicos: Open-Meteo'
    });

  return i.editReply({
    embeds: [embed]
  });
}

// ======================================================
// COMANDO MOEDA
// ======================================================

async function converterMoeda(i) {
  const valor = i.options.getNumber('valor');

  const de = i.options.getString('de')
    .trim()
    .toUpperCase();

  const para = i.options.getString('para')
    .trim()
    .toUpperCase();

  if (!moedaValida(de) || !moedaValida(para)) {
    return i.editReply(
      'Use códigos de moedas válidos, como USD, BRL ou EUR.'
    );
  }

  if (!Number.isFinite(valor) || valor <= 0) {
    return i.editReply('Informe um valor positivo.');
  }

  const dados = await json(
    `https://open.er-api.com/v6/latest/${de}`
  );

  if (dados.result !== 'success') {
    return i.editReply(
      'Não foi possível consultar essa moeda.'
    );
  }

  const taxa = dados.rates?.[para];

  if (!Number.isFinite(taxa)) {
    return i.editReply(
      `Não encontrei a moeda **${para}**.`
    );
  }

  const convertido = valor * taxa;

  const embed = cartao(
    '💱 CONVERSOR DE MOEDAS',
    [
      `**Valor original:** ${formatarNumero(valor)} ${de}`,
      '',
      `**Valor convertido:** ${formatarNumero(convertido)} ${para}`,
      '',
      `**Taxa utilizada:** ${taxa}`,
      '',
      `🕒 Consulta: ${new Date().toLocaleString('pt-BR')}`
    ].join('\n')
  )
    .setFooter({
      text: 'Cotação informativa • ExchangeRate API'
    });

  return i.editReply({
    embeds: [embed]
  });
}

// ======================================================
// COMANDO SORTEAR
// ======================================================

async function sortear(i) {
  const minimo = i.options.getInteger('minimo');
  const maximo = i.options.getInteger('maximo');

  if (maximo < minimo) {
    return i.editReply(
      'O número máximo precisa ser maior ou igual ao mínimo.'
    );
  }

  const intervalo = maximo - minimo;

  if (
    !Number.isSafeInteger(intervalo) ||
    intervalo >= 2 ** 48
  ) {
    return i.editReply(
      'Esse intervalo é muito grande. Escolha números menores.'
    );
  }

  const resultado = randomInt(minimo, maximo + 1);

  return i.editReply({
    embeds: [
      cartao(
        '🎲 RESULTADO DO SORTEIO',
        [
          `**Mínimo:** ${minimo}`,
          `**Máximo:** ${maximo}`,
          '',
          `🎯 **Número sorteado: ${resultado}**`
        ].join('\n')
      )
    ]
  });
}

// ======================================================
// COMANDO SENHA
// ======================================================

async function gerarSenha(i) {
  const tamanho = i.options.getInteger('tamanho') || 16;

  const letras =
    'abcdefghijkmnpqrstuvwxyz' +
    'ABCDEFGHJKLMNPQRSTUVWXYZ' +
    '23456789!@#$%&*?';

  const senha = Array.from(
    { length: tamanho },
    () => letras[randomInt(letras.length)]
  ).join('');

  return i.editReply({
    content:
      `🔐 **SUA SENHA GERADA**\n\n` +
      `\`\`\`\n${senha}\n\`\`\`\n` +
      `Tamanho: ${tamanho} caracteres.\n` +
      `Não compartilhe essa senha com ninguém.`,
    allowedMentions: {
      parse: []
    }
  });
}

// ======================================================
// COMANDO CRONÔMETRO
// ======================================================

async function cronometro(i) {
  const chave = `${i.guildId || 'privado'}:${i.user.id}`;

  const inicio = cronometros.get(chave);

  if (!inicio) {
    cronometros.set(chave, Date.now());

    return i.editReply({
      embeds: [
        cartao(
          '⏱️ CRONÔMETRO INICIADO',
          'Seu cronômetro começou!\n\n' +
          'Use `/cronometro` novamente para finalizar.'
        )
      ]
    });
  }

  cronometros.delete(chave);

  const tempo = Date.now() - inicio;

  return i.editReply({
    embeds: [
      cartao(
        '⏹️ CRONÔMETRO FINALIZADO',
        `⏱️ **Tempo registrado:** ${duracaoCronometro(tempo)}`
      )
    ]
  });
}

// ======================================================
// COMANDO CONTADOR
// ======================================================

async function contador(i) {
  if (!i.guild) {
    return i.editReply(
      'Esse comando só pode ser usado dentro de um servidor.'
    );
  }

  if (!i.memberPermissions?.has(P.Administrator)) {
    return i.editReply(
      'Apenas administradores podem criar o contador.'
    );
  }

  const existente = i.guild.channels.cache.find(
    x => x.name.startsWith('👥・membros-')
  );

  if (existente) {
    return i.editReply(
      `O contador já existe: ${existente}.`
    );
  }

  const permissaoBot = i.guild.members.me;

  if (
    !permissaoBot?.permissions.has(P.ManageChannels)
  ) {
    return i.editReply(
      'Preciso da permissão **Gerenciar canais** para criar o contador.'
    );
  }

  const canal = await i.guild.channels.create({
    name: `👥・membros-${i.guild.memberCount}`,
    type: ChannelType.GuildVoice,
    permissionOverwrites: [
      {
        id: i.guild.id,
        allow: [P.ViewChannel],
        deny: [P.Connect]
      },
      {
        id: i.client.user.id,
        allow: [
          P.ViewChannel,
          P.Connect,
          P.ManageChannels
        ]
      }
    ]
  });

  return i.editReply(
    `✅ Contador criado com sucesso: ${canal}.`
  );
}

// ======================================================
// ROTEADOR DE COMANDOS
// ======================================================

async function tratar(i) {
  const c = i.commandName;

  const privados = [
    'senha',
    'cronometro'
  ];

  await i.deferReply(
    privados.includes(c)
      ? { flags: MessageFlags.Ephemeral }
      : {}
  );

  try {
    if (c === 'banner') {
      return await banner(i);
    }

    if (c === 'clima') {
      return await clima(i);
    }

    if (c === 'moeda') {
      return await converterMoeda(i);
    }

    if (c === 'sortear') {
      return await sortear(i);
    }

    if (c === 'senha') {
      return await gerarSenha(i);
    }

    if (c === 'cronometro') {
      return await cronometro(i);
    }

    if (c === 'contador') {
      return await contador(i);
    }

    return i.editReply(
      'Não reconheci esse comando.'
    );

  } catch (e) {
    console.error(
      `Erro no comando /${c}:`,
      e
    );

    return i.editReply(
      erroServico(e)
    ).catch(() => {});
  }
}

// ======================================================
// STATUS AUTOMÁTICO
// ======================================================

function iniciar(cliente) {
  if (intervalosIniciados) return;

  intervalosIniciados = true;

  setInterval(() => {
    if (!cliente.user) return;

    const total = cliente.guilds.cache.reduce(
      (soma, guild) => soma + (guild.memberCount || 0),
      0
    );

    const frases = [
      `👥 ${total} membros`,
      '🌑 SHADOW X',
      'Use /ajuda'
    ];

    cliente.user.setActivity(
      frases[Math.floor(Date.now() / 30000) % frases.length],
      { type: 4 }
    );
  }, 30000);

  setInterval(() => {
    for (const guild of cliente.guilds.cache.values()) {
      const canal = guild.channels.cache.find(
        x => x.name.startsWith('👥・membros-')
      );

      if (!canal) continue;

      const nome = `👥・membros-${guild.memberCount}`;

      if (canal.name !== nome) {
        canal.setName(nome).catch(e => {
          console.error(
            'Erro ao atualizar contador:',
            e.message
          );
        });
      }
    }
  }, 10 * 60 * 1000);
}

// ======================================================
// EXPORTAÇÕES
// ======================================================

module.exports = {
  comandos: comandosJSON,
  nomes,
  tratar,
  iniciar
};
