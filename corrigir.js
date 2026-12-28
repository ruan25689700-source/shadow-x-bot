// Corrige os arquivos do bot antes de ligar. Roda a cada deploy.
const fs = require('fs');

function ajustar(arquivo, trocas) {
  let s = fs.readFileSync(arquivo, 'utf8').replace(/\r/g, '');
  if (s.startsWith('// corrigido')) return;
  for (const [nome, busca, novo] of trocas) {
    const depois = s.replace(busca, novo);
    console.log(`${arquivo}: ${nome} ${depois === s ? 'NÃO APLICADO' : 'ok'}`);
    s = depois;
  }
  fs.writeFileSync(arquivo, '// corrigido\n' + s);
}

ajustar('index.js', [
  ['carregar automações', /const designer = require\('\.\/designer'\);/, "$&\nconst automacoes = require('./automacoes');"],
  ['registrar comandos', /\.\.\.designer\.comandos/g, '...designer.comandos, ...automacoes.comandos'],
  ['iniciar automações', /await extras\.iniciar\(bot\);/, '$&\n    await automacoes.iniciar(bot);'],
  ['rota dos comandos', /await tratar\(i\);/, `if (i.isChatInputCommand() && automacoes.nomes.has(i.commandName)) {
      if (config.dormindo) return responder(i, '😴 Estou dormindo.');
      return await automacoes.tratar(i);
    }
    await tratar(i);`],
  ['respostas automáticas', /bot\.login\(TOKEN\)/, `bot.on(Events.MessageCreate, m => {
  if (!config.dormindo) automacoes.mensagem(m).catch(console.error);
});

$&`],
  ['status, antiraid e castigo', /return responder\(\s*(?=`|comando ===)/g, 'return responder(i, '],
  ['botões e formulários', /if \(!modal && !botaoInteracao\) \{/, 'if (!i.deferred) {'],
  ['cor roxa', /const COR = 0xFFFFFF;/, 'const COR = 0x8B5CF6;'],
  ['visual novo', /function painel\(titulo, texto\) \{[\s\S]*?\.setTimestamp\(\);\s*\}/, () => `function painel(titulo, texto) {
  const icone = bot.user?.displayAvatarURL();
  return new EmbedBuilder()
    .setColor(COR)
    .setAuthor({ name: 'SHADOW X', iconURL: icone })
    .setTitle(titulo)
    .setDescription(('▬▬▬▬▬▬▬▬▬▬▬▬▬▬\\n' + texto).slice(0, 4096))
    .setFooter({ text: 'SHADOW X • Sistema oficial', iconURL: icone })
    .setTimestamp();
}`],
  ['intent de segurança', /GatewayIntentBits\.MessageContent/, '$&,\n    GatewayIntentBits.GuildModeration'],
  ['ligar segurança', /await automacoes\.iniciar\(bot\);/, "$&\n    require('./seguranca')(bot);"],
  ['comando vitrine', /\.\.\.automacoes\.comandos/g, "...automacoes.comandos, ...require('./vitrine').comandos"],
  ['rota vitrine', /if \(!i\.inGuild\(\)\) return;/, "$&\n  if (require('./vitrine').eh(i)) return require('./vitrine').tratar(i);"],
  ['comando sorteio', /\.\.\.require\('\.\/vitrine'\)\.comandos/g, "$&, ...require('./premium').comandos"],
  ['rota ticket e sorteio', /bot\.on\(Events\.InteractionCreate, async i => \{/, "$&\n  if (require('./premium').eh(i)) return require('./premium').tratar(i);"],
  ['ligar sorteios', /require\('\.\/seguranca'\)\(bot\);/, "$&\n    require('./premium').iniciar(bot);"],
  ['site de imagens', /app\.get\('\/', \(req, res\) =>/, "require('./imagens')(app, express);\n\n$&"],
  ['comando resposta', /\.\.\.require\('\.\/premium'\)\.comandos/g, "$&, ...require('./suporte').comandos"],
  ['rota suporte', /bot\.on\(Events\.InteractionCreate, async i => \{/, "$&\n  if (require('./suporte').eh(i)) return require('./suporte').tratar(i);"],
  ['confirmar compra', /`fechar:\$\{cargo\.id\}/g, () => '`sp:fechar:${cargo.id}'],
  ['botões no ticket de compra', /components: \[\s*botao\(\s*`sp:fechar:\$\{cargo\.id\}:\$\{i\.user\.id\}`,\s*'Fechar ticket',\s*ButtonStyle\.Danger\s*\)\s*\]/, "components: require('./suporte').botoes(cargo.id, i.user.id)"],
  ['comando mensagem', /\.\.\.require\('\.\/suporte'\)\.comandos/g, "$&, ...require('./enviar').comandos"],
  ['rota mensagem', /bot\.on\(Events\.InteractionCreate, async i => \{/, "$&\n  if (require('./enviar').eh(i)) return require('./enviar').tratar(i);"],
  ['comando painel', /\.\.\.require\('\.\/enviar'\)\.comandos/g, "$&, ...require('./painel').comandos"],
  ['rota painel', /bot\.on\(Events\.InteractionCreate, async i => \{/, "$&\n  if (require('./painel').eh(i)) return require('./painel').tratar(i);"],
  ['comando parceria', /\.\.\.require\('\.\/enviar'\)\.comandos/g, "$&, ...require('./parcerias').comandos"],
  ['rota parceria', /bot\.on\(Events\.InteractionCreate, async i => \{/, "$&\n  if (require('./parcerias').eh(i)) return require('./parcerias').tratar(i);"],
  ['ligar parcerias', /require\('\.\/premium'\)\.iniciar\(bot\);/, "$&\n    require('./parcerias').iniciar(bot);"],
  ['remover comandos repetidos', /const express = require\('express'\);/, () => `const express = require('express');
{
  const { GuildApplicationCommandManager: Gerente } = require('discord.js');
  const original = Gerente.prototype.set;
  Gerente.prototype.set = function (lista, ...resto) {
    const unicos = new Map();
    for (const c of lista) {
      if (unicos.has(c.name)) console.log('Comando repetido ignorado: /' + c.name);
      else unicos.set(c.name, c);
    }
    return original.call(this, [...unicos.values()], ...resto);
  };
}`],
]);

ajustar('automacoes.js', [
  ['canal temporário', /\bname,(\s*type: tipoCanal)/, 'name: nome,$1'],
  ['status', /bot\.user\.setActivity\(frase\)\.catch\(\(\) => \{\}\);/, 'bot.user.setActivity(frase);'],
  ['tempo de resposta', /const comandoNome = i\.commandName;/, '$&\n  await i.deferReply({ flags: MessageFlags.Ephemeral });'],
  ['backup', /return i\.reply\(\{(\s*embeds: \[\s*embed\()/, 'return i.editReply({$1'],
  ['backup privado', /files: \[anexo\],\s*flags: MessageFlags\.Ephemeral/, 'files: [anexo]'],
  ['cor roxa', /const COR = 0xFFFFFF;/, 'const COR = 0x8B5CF6;'],
  ['salvar em arquivo', /const conteudo =\s*'SHADOW_AUTOMACOES:' \+ JSON\.stringify\(dados\);/, "const arquivo = { content: 'SHADOW_AUTOMACOES:', files: [{ attachment: Buffer.from(JSON.stringify(dados)), name: 'dados.json' }] };"],
  ['editar arquivo', /registro\.edit\(\{ content: conteudo \}\)/, 'registro.edit({ ...arquivo, attachments: [] })'],
  ['enviar arquivo', /canal\.send\(\{ content: conteudo \}\)/, 'canal.send(arquivo)'],
  ['ler arquivo', /const dados = JSON\.parse\(\s*registro\.content\.slice\('SHADOW_AUTOMACOES:'\.length\)\s*\);/, "const anexo = registro.attachments.first();\n      const dados = JSON.parse(anexo ? await (await fetch(anexo.url)).text() : registro.content.slice(18));"],
  ['limite por pessoa', /if \(lista\.length >= MAX_TAREFAS\) \{/, "if (['timer', 'lembrete'].includes(dados.tipo) && lista.filter(t => t.usuarioId === dados.usuarioId && ['timer', 'lembrete'].includes(t.tipo)).length >= 5) throw new Error('Limite de 5 por pessoa.');\n  $&"],
]);

ajustar('designer.js', [
  ['cor roxa', /const COR = 0xFFFFFF;/, 'const COR = 0x8B5CF6;'],
]);

ajustar('extras.js', [
  ['fonte do clima', /async function clima\(i\) \{[\s\S]*?\n\}\n/, () => `async function clima(i) {
  const cidade = i.options.getString('cidade').trim().slice(0, 100);
  const bruto = await json('https://wttr.in/' + encodeURIComponent(cidade) + '?format=j1');
  const dados = bruto.data || bruto;
  const atual = dados.current_condition?.[0];
  if (!atual) return i.editReply('Não encontrei o clima dessa cidade.');
  const area = dados.nearest_area?.[0];
  const local = [area?.areaName?.[0]?.value, area?.country?.[0]?.value].filter(Boolean).join(', ');
  const embed = cartao('🌦️ CLIMA: ' + cidade, [
    '📍 **Estação próxima:** ' + (local || cidade),
    '',
    '🌡️ **Temperatura:** ' + atual.temp_C + ' °C',
    '🤔 **Sensação:** ' + atual.FeelsLikeC + ' °C',
    '💧 **Umidade:** ' + atual.humidity + '%',
    '🍃 **Vento:** ' + atual.windspeedKmph + ' km/h',
  ].join('\\n')).setFooter({ text: 'Dados: wttr.in' });
  return i.editReply({ embeds: [embed] });
}
`],
  ['cor roxa', /const COR = 0xFFFFFF;/, 'const COR = 0x8B5CF6;'],
  ['status duplicado', /setInterval\(\(\) => \{\s*if \(!cliente\.user\)[\s\S]*?\}, 30000\);/, ''],
]);

// convites são permitidos dentro dos tickets de parceria
ajustar('seguranca.js', [
  ['liberar parceria', /if \(m\.member\.permissions\.has\(P\.ManageMessages\)\) return;/, "$&\n    if (m.channel.name?.startsWith('parceria-') && !/@(everyone|here)/.test(m.content || '') && m.mentions.users.size < 5) return;"],
]);
