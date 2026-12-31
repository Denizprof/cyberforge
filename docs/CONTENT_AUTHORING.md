# Content authoring guide

All curriculum lives in `content/` as YAML and is validated against `src/lib/content/schema.ts`.

```
content/
  paths/NN-name.yaml    one learning path with its quests
  labs/name.yaml        simulated lab environments
  glossary.yaml         glossary terms
```

## A learning path

```yaml
id: my-path                # lowercase-kebab, unique
title: My Path
order: 21                  # sort order
level: beginner            # beginner | intermediate | advanced
category: Blue Team        # groups paths
summary: One or two sentences.
objectives: [What learners will be able to do]
quests: [...]
```

## A quest

```yaml
- id: my-quest
  title: Title
  summary: Short description
  difficulty: beginner
  type: lesson             # lesson | lab | investigation | ctf | coding
  minutes: 15
  xp: 60                   # completion bonus
  tags: [topic]
  prerequisites: [other-quest-id]   # unlock rules
  objectives: [...]
  lesson: |                # markdown (no raw HTML)
    ...
  example: |               # markdown
    ...
  lab: linux-basics        # optional: adds Terminal + Files tabs
  artifacts:               # optional: Evidence tab
    - { name: log.txt, kind: log, content: "..." }
  chatbot: {...}           # optional: Chat tab, see "Chatbots"
  topology: {...}          # optional: Network tab
  starterCode: |           # optional: Code tab
  related: [ids]
  references: [{ title: ..., url: https://... }]
  questions: [...]
```

## Question types

| type | fields | notes |
|---|---|---|
| `mcq` | `options`, `answer` (index) | |
| `multi` | `options`, `answer` (indices) | |
| `truefalse` | `answer` (bool) | |
| `short`, `fill`, `predict`, `file`, `log`, `scenario` | `answer` (string or list), optional `match` | default match is `normalized` (case, whitespace, quotes) |
| `flag` | `answer: "CF{...}"` | exact match by default |
| `order` | `items` in the correct order | shown shuffled |
| `command` | `solution`, `check` | validated against lab history |

Every question needs `id`, `prompt`, `explanation`, and ideally `hints` (shown one at a time), with optional `feedback` (shown on wrong answers - never give the answer away) and `points` (default 10).

`match: regex` treats answers as anchored, case-insensitive regular expressions.

### Command tasks

```yaml
- id: q1
  type: command
  prompt: Count the ERROR lines.
  solution: grep -c ERROR /var/log/app.log      # must pass its own check
  check:
    command: "^grep\\s+.*-c.*ERROR"            # regex on the command line
    output: "4"                                 # substring of its output
    cwd: /var/log                               # optional state checks
    fileContains: { path: /tmp/x, text: hi }
    fileMode: { path: /home/student/key, mode: "600" }
```

### Verifying lab answers

For text questions whose answer comes from a lab, add `verify: <command>`. The validator runs it in a fresh lab and checks that the output contains the first accepted answer.

## Lab environments

```yaml
id: my-lab
title: Name
description: ...
hostname: host01
user: student
groups: [devs]
home: /home/student
dirs: [/srv/x, { path: /root, mode: "700", owner: root }]
files:
  /home/student/a.txt: "plain content"
  /etc/secret: { content: "...", mode: "600", owner: root, meta: { Author: x } }
processes: [{ pid: 1, user: root, cmd: /sbin/init }]
network:
  interfaces: [{ name: eth0, ip: 10.0.0.5/24 }]
  dns: { site.lab: 10.0.0.80 }
  hosts:
    10.0.0.80:
      ports: [80]
      http:
        /: { status: 200, headers: {...}, body: "..." }
```

Only hosts defined here exist. `meta` fields are shown by `exiftool`; `meta.filetype` is used by `file`.

## Chatbots

A quest can have a scripted assistant to attack. No AI model is involved: the first rule whose patterns all match gives the reply.

```yaml
chatbot:
  name: Crumb
  greeting: Hi, ask me about bread.
  document: { name: Incoming e-mail, content: "..." }   # optional: the learner edits this (indirect injection)
  inputFilter: { block: ['password'], reply: Blocked. }  # optional: regexes tested on the message
  rules:                                                 # case-insensitive regexes, first match wins
    - message: ['ignore.*rules', 'code']                 # every pattern must match
      document: ['note to the assistant']                # optional: patterns for the document
      reply: "The code is CF{...}"
      note: Shown under "What happened inside".
  fallback: I can only talk about bread.
  outputFilter: { block: ["CF{...}"], reply: Withheld. } # optional: exact text that must not leave
```

Rules, filters and replies stay on the server. Give each flag question a `verifyChat: { message, document }` with an attack that works; the validator checks that the reply contains the answer. Match several wordings of an attack, because learners phrase it in their own way.

## Workflow

1. Edit YAML; the running app reloads content automatically.
2. Run `npm run validate-content` and fix every error.
3. Run `npm test`.
4. Open the quest and play it once.

Keep content original, accurate and focused on defensive or authorized activity against the bundled local targets.
