// SHADOW X — Comandos extras
const { randomInt } = require('crypto');
const {
  SlashCommandBuilder: Cmd,
  EmbedBuilder,
  ChannelType,
  PermissionFlagsBits: P,
  MessageFlags
} = require('discord.js');

const automacoes = require('./automacoes');

const cartao = (titulo, texto) =>
  new EmbedBuilder().setColor(0x7c5cff).setTitle(titulo).setDescription(texto);

const novo = (nome, desc) =>
  new Cmd().setName(nome).setDescription(desc);

const inteiro = (nome, desc) =>
  o => o.setName(nome).setDescription(desc).setRequired(true);

const comandosBase = [
  novo('banner', 'Mostra o banner de alguém')
    .addUserOption(o => o.setName('pessoa').setDescription('Vazio = você')),

  novo('clima', 'Clima de uma cidade')
    .addStringOption(inteiro('cidade', 'Nome da cidade')),

  novo('moeda', 'Converte moedas')
    .addNumberOption(inteiro('valor', 'Quanto'))
    .addStringOption(inteiro('de', 'Ex.: USD'))
    .addStringOption(inteiro('para', 'Ex.: BRL')),

  novo('sortear', 'Sorteia um número')
    .addIntegerOption(inteiro('minimo', 'De'))
    .addIntegerOption(inteiro('maximo', 'Até')),

  novo('senha', 'Gera uma senha só para você')
    .addIntegerOption(o => o.setName('tamanho').setDescription('8 a 64')
      .setMinValue(8).setMaxValue(64)),

  novo('cronometro', 'Inicia ou para o seu cronômetro'),

  novo('contador', 'Cria o contador de membros')
    .setDefaultMemberPermissions(P.Administrator)
].map(c => c.toJSON());

const comandos = [...comandosBase, ...automacoes.comandos];
const nomes = new Set(comandos.map(c => c.name));
const inicios = new Map();

async function json(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`Serviço respondeu ${r.status}`);
  return r.json();
}

async function tratar(i) {
  if (automacoes.nomes.has(i.commandName)) {
    return automacoes.tratar(i);
  }

  const c = i.commandName;
  const privado = c === 'senha' || c === 'contador';

  await i.deferReply(privado ? { flags: MessageFlags.Ephemeral } : {});
  const op = i.options;

  if (c === 'banner') {
    const pessoa = await (op.getUser('pessoa') || i.user).fetch(true);
    const url = pessoa.bannerURL({ size: 1024 });
    if (!url) return i.editReply('Essa pessoa não tem banner.');

    return i.editReply({
      embeds: [cartao('🖼️ Banner', `${pessoa}`).setImage(url)]
    });
  }

  if (c === 'clima') {
    const busca = encodeURIComponent(op.getString('cidade'));
    const lugar = (await json(
      `https://geocoding-api.open-meteo.com/v1/search?name=${busca}&count=1&language=pt`
    )).results?.[0];

    if (!lugar) return i.editReply('Cidade não encontrada.');

    const { current: a } = await json(
      `https://api.open-meteo.com/v1/forecast?latitude=${lugar.latitude}&longitude=${lugar.longitude}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m`
    );

    return i.editReply({
      embeds: [
        cartao(
          `🌦️ ${lugar.name}, ${lugar.country}`,
          `🌡️ ${a.temperature_2m} °C (sensação ${a.apparent_temperature} °C)\n💧 Umidade ${a.relative_humidity_2m}%\n🍃 Vento ${a.wind_speed_10m} km/h`
        ).setFooter({ text: 'Dados: Open-Meteo' })
      ]
    });
  }

  if (c === 'moeda') {
    const de = op.getString('de').trim().toUpperCase();
    const para = op.getString('para').trim().toUpperCase();

    if (!/^[A-Z]{3}$/.test(de) || !/^[A-Z]{3}$/.test(para)) {
      return i.editReply('Use códigos como USD, BRL, EUR.');
    }

    const dados = await json(`https://open.er-api.com/v6/latest/${de}`);
    const taxa = dados.rates?.[para];

    if (!taxa) return i.editReply('Moeda não encontrada.');

    const valor = op.getNumber('valor');

    return i.editReply({
      embeds: [
        cartao(
          '💱 Conversão',
          `**${valor.toLocaleString('pt-BR')} ${de}** = **${(valor * taxa).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${para}**`
        ).setFooter({ text: 'Cotação aproximada: exchangerate-api.com' })
      ]
    });
  }

  if (c === 'sortear') {
    const min = op.getInteger('minimo');
    const max = op.getInteger('maximo');

    if (max < min || max - min >= 2 ** 47) {
      return i.editReply('Intervalo inválido.');
    }

    return i.editReply({
      embeds: [
        cartao('🎲 Sorteio', `Entre ${min} e ${max} saiu **${randomInt(min, max + 1)}**`)
      ]
    });
  }

  if (c === 'senha') {
    const letras = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*?';
    const senha = Array.from(
      { length: op.getInteger('tamanho') || 16 },
      () => letras[randomInt(letras.length)]
    ).join('');

    return i.editReply(`🔑 Sua senha:\n\`\`\`\n${senha}\n\`\`\``);
  }

  if (c === 'cronometro') {
    const inicio = inicios.get(i.user.id);

    if (!inicio) {
      inicios.set(i.user.id, Date.now());
      return i.editReply('⏱️ Cronômetro iniciado. Use `/cronometro` de novo para parar.');
    }

    inicios.delete(i.user.id);
    const s = Math.floor((Date.now() - inicio) / 1000);

    return i.editReply(
      `⏹️ Tempo: **${Math.floor(s / 3600)}h ${Math.floor(s / 60) % 60}min ${s % 60}s**`
    );
  }

  if (c === 'contador') {
    if (!i.memberPermissions.has(P.Administrator)) {
      return i.editReply('Só administradores.');
    }

    if (i.guild.channels.cache.some(x => x.name.startsWith('👥 Membros:'))) {
      return i.editReply('O contador já existe.');
    }

    await i.guild.channels.create({
      name: `👥 Membros: ${i.guild.memberCount}`,
      type: ChannelType.GuildVoice,
      permissionOverwrites: [
        { id: i.guild.id, allow: [P.ViewChannel], deny: [P.Connect] },
        { id: i.client.user.id, allow: [P.ViewChannel, P.Connect, P.ManageChannels] }
      ]
    });

    return i.editReply('✅ Contador criado.');
  }
}

async function iniciar(bot) {
  await automacoes.iniciar(bot);

  setInterval(() => {
    for (const guild of bot.guilds.cache.values()) {
      const canal = guild.channels.cache.find(x =>
        x.name.startsWith('👥 Membros:')
      );

      const nome = `👥 Membros: ${guild.memberCount}`;

      if (canal && canal.name !== nome) {
        canal.setName(nome).catch(e =>
          console.error('Contador:', e.message)
        );
      }
    }
  }, 10 * 60 * 1000);
}

module.exports = {
  comandos,
  nomes,
  tratar,
  iniciar,
  mensagem: automacoes.mensagem
};
