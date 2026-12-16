// Cada persona participa una vez como remitente y otra como destinataria.
globalThis.Sorteo = (() => {
  'use strict';

  function shuffle(list) {
    const random = crypto.getRandomValues(new Uint32Array(list.length));
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random[i] * (i + 1) / 2 ** 32);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  // Un camino alternante permite reasignar destinatarios sin enumerar permutaciones.
  function match(people, exclusions, random = false) {
    if (people.length < 3) return null;
    const blocked = new Map(people.map(name => [name, new Set([name])]));
    for (const [a, b] of exclusions) {
      blocked.get(a).add(b);
      blocked.get(b).add(a);
    }
    const order = random ? shuffle([...people]) : people;
    const allowed = new Map(order.map(name => {
      const options = people.filter(other => !blocked.get(name).has(other));
      return [name, random ? shuffle(options) : options];
    }));
    const assigned = new Map();
    function findRecipient(name, visited) {
      const choices = allowed.get(name);
      for (const other of choices) {
        if (!assigned.has(other)) {
          assigned.set(other, name);
          return true;
        }
      }
      for (const other of choices) {
        if (visited.has(other)) continue;
        visited.add(other);
        if (findRecipient(assigned.get(other), visited)) {
          assigned.set(other, name);
          return true;
        }
      }
      return false;
    }

    for (const name of order) {
      if (!findRecipient(name, new Set())) return null;
    }
    return Object.fromEntries(Array.from(assigned, ([receiver, giver]) => [giver, receiver]));
  }

  function valid(people, exclusions, result) {
    if (people.length < 3 || !result || Object.keys(result).length !== people.length) return false;
    const recipients = new Set(Object.values(result));
    return recipients.size === people.length &&
      people.every(name => Object.hasOwn(result, name) && recipients.has(name) && result[name] !== name) &&
      exclusions.every(([a, b]) => result[a] !== b && result[b] !== a);
  }

  return { match, valid };
})();
