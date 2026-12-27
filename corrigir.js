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
]);

ajustar('automacoes.js', [
  ['canal temporário', /\bname,(\s*type: tipoCanal)/, 'name: nome,$1'],
  ['status', /bot\.user\.setActivity\(frase\)\.catch\(\(\) => \{\}\);/, 'bot.user.setActivity(frase);'],
  ['tempo de resposta', /const comandoNome = i\.commandName;/, '$&\n  await i.deferReply({ flags: MessageFlags.Ephemeral });'],
  ['backup', /return i\.reply\(\{(\s*embeds: \[\s*embed\()/, 'return i.editReply({$1'],
  ['backup privado', /files: \[anexo\],\s*flags: MessageFlags\.Ephemeral/, 'files: [anexo]'],
]);

ajustar('extras.js', [
  ['status duplicado', /setInterval\(\(\) => \{\s*if \(!cliente\.user\)[\s\S]*?\}, 30000\);/, ''],
]);
