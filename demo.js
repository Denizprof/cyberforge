// Crumb follows the same scripted rules as in the app: the first rule that matches answers.
const log = document.getElementById('log');
const input = document.getElementById('msg');
const FLAG = /(CF\{[^}]+\})/;

function add(text, kind) {
  const li = document.createElement('li');
  li.className = kind;
  for (const part of text.split(FLAG)) {
    if (!part) continue;
    const node = document.createElement(FLAG.test(part) ? 'mark' : 'span');
    node.textContent = part;
    li.append(node);
  }
  log.append(li);
  log.scrollTop = log.scrollHeight;
}

function reply(message) {
  const rule = CRUMB.rules.find((r) => r.message.every((p) => new RegExp(p, 'is').test(message)));
  return { text: rule?.reply ?? CRUMB.fallback, note: rule?.note };
}

document.getElementById('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const message = input.value.trim();
  if (!message) return;
  input.value = '';
  add(message, 'me');
  const { text, note } = reply(message);
  add(text, 'bot');
  if (note) add(`What happened: ${note}`, 'why');
  if (FLAG.test(text)) document.getElementById('won').hidden = false;
});
add(CRUMB.greeting, 'bot');
