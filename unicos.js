// Ignora comandos com nome repetido, para o Discord aceitar a lista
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
