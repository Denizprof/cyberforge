// SPDX-License-Identifier: AGPL-3.0-only
// Copyright (C) 2026 Denizprof. Additional terms: see NOTICE.
import { fail, ok, parseArgs, type Command } from "../types";

function ipInRange(ip: string) {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(ip);
}

/** Resolves a hostname or IP to a configured lab host. Unknown targets are unreachable by design. */
function lookup(env: Parameters<Command["run"]>[0]["env"], target: string) {
  const hosts = env.network.hosts;
  if (hosts[target]) return { ip: target, host: hosts[target] };
  const byDns = env.network.dns[target];
  if (byDns && hosts[byDns]) return { ip: byDns, host: hosts[byDns] };
  for (const [ip, h] of Object.entries(hosts)) if (h.name === target) return { ip, host: h };
  if (byDns) return { ip: byDns, host: undefined };
  return null;
}

function parseUrl(raw: string) {
  const m = raw.match(/^(?:(https?):\/\/)?([^/:?#]+)(?::(\d+))?(\/[^?#]*)?(\?[^#]*)?/i);
  if (!m) return null;
  return { scheme: (m[1] ?? "http").toLowerCase(), host: m[2], port: m[3] ? Number(m[3]) : undefined, path: m[4] ?? "/", query: m[5] ?? "" };
}

export const systemCommands: Command[] = [
  { name: "whoami", summary: "print the current user", usage: "whoami", run: (ctx) => ok(ctx.env.user) },
  {
    name: "id",
    summary: "print user and group ids",
    usage: "id",
    run: (ctx) => {
      const uid = ctx.env.user === "root" ? 0 : 1000;
      const groups = [`${uid}(${ctx.env.user})`, ...ctx.env.groups.map((g, i) => `${1001 + i}(${g})`)];
      return ok(`uid=${uid}(${ctx.env.user}) gid=${uid}(${ctx.env.user}) groups=${groups.join(",")}`);
    },
  },
  { name: "hostname", summary: "print the lab host name", usage: "hostname", run: (ctx) => ok(ctx.env.hostname) },
  {
    name: "uname",
    summary: "print system information",
    usage: "uname [-a]",
    run: (ctx) => ok(ctx.args.includes("-a") ? `ForgeOS ${ctx.env.hostname} 6.1.0-forge #1 SMP x86_64 (simulated)` : "ForgeOS"),
  },
  { name: "date", summary: "print the (fixed) lab date", usage: "date", run: () => ok("Sat Mar 14 09:26:53 UTC 2026") },
  {
    name: "env",
    summary: "print simulated environment variables",
    usage: "env",
    run: (ctx) => ok(Object.entries(ctx.state.vars).map(([k, v]) => `${k}=${v}`).join("\n")),
  },
  {
    name: "ps",
    summary: "list processes in the simulated machine",
    usage: "ps [aux]",
    run: (ctx) => {
      const rows = ctx.env.processes.length ? ctx.env.processes : [{ pid: 1, user: "root", cmd: "/sbin/init" }];
      return ok(["USER       PID COMMAND", ...rows.map((p) => `${p.user.padEnd(10)}${String(p.pid).padStart(4)} ${p.cmd}`)].join("\n"));
    },
  },
  {
    name: "ip",
    summary: "show network interfaces and routes",
    usage: "ip addr | ip a | ip route",
    run: (ctx) => {
      const sub = ctx.args[0] ?? "";
      const ifaces = ctx.env.network.interfaces.length ? ctx.env.network.interfaces : [{ name: "eth0", ip: "10.10.0.5/24", mac: "02:42:0a:0a:00:05" }];
      if (["addr", "a", "address"].includes(sub)) {
        const out = ["1: lo: <LOOPBACK,UP> mtu 65536", "    inet 127.0.0.1/8 scope host lo"];
        ifaces.forEach((i, n) => {
          out.push(`${n + 2}: ${i.name}: <BROADCAST,MULTICAST,UP> mtu 1500`);
          out.push(`    link/ether ${i.mac ?? "02:42:00:00:00:0" + (n + 1)}`);
          out.push(`    inet ${i.ip} scope global ${i.name}`);
        });
        return ok(out.join("\n"));
      }
      if (["route", "r"].includes(sub)) {
        const gw = ctx.env.network.gateway ?? "10.10.0.1";
        return ok([`default via ${gw} dev ${ifaces[0].name}`, ...ifaces.map((i) => `${i.ip.replace(/\.\d+\//, ".0/")} dev ${i.name} proto kernel scope link`)].join("\n"));
      }
      return fail("Usage: ip addr | ip route");
    },
  },
  {
    name: "ifconfig",
    summary: "legacy interface listing",
    usage: "ifconfig",
    run: (ctx) => {
      const ifaces = ctx.env.network.interfaces.length ? ctx.env.network.interfaces : [{ name: "eth0", ip: "10.10.0.5/24" }];
      return ok(ifaces.map((i) => `${i.name}: flags=4163<UP,BROADCAST,RUNNING>  mtu 1500\n        inet ${i.ip.split("/")[0]}`).join("\n"));
    },
  },
  {
    name: "ping",
    summary: "send simulated ICMP echo requests to lab hosts",
    usage: "ping [-c N] host",
    run: (ctx) => {
      const { values, positional } = parseArgs(ctx.args, ["c"]);
      const target = positional[0];
      if (!target) return fail("ping: usage error: Destination address required", 2);
      const count = Math.min(Math.max(Number(values.c ?? 4) || 4, 1), 10);
      const found = lookup(ctx.env, target);
      if (!found) return fail(`ping: ${target}: Name or service not known (only hosts inside this lab exist)`, 2);
      const lines = [`PING ${target} (${found.ip}) 56(84) bytes of data.`];
      if (!found.host || !found.host.alive) {
        lines.push("", `--- ${target} ping statistics ---`, `${count} packets transmitted, 0 received, 100% packet loss`);
        return { out: lines.join("\n"), code: 1 };
      }
      for (let i = 1; i <= count; i++) lines.push(`64 bytes from ${found.ip}: icmp_seq=${i} ttl=64 time=${(found.host.latencyMs + i * 0.13).toFixed(2)} ms`);
      lines.push("", `--- ${target} ping statistics ---`, `${count} packets transmitted, ${count} received, 0% packet loss`);
      return ok(lines.join("\n"));
    },
  },
  {
    name: "nslookup",
    summary: "query the lab DNS resolver",
    usage: "nslookup name",
    run: (ctx) => {
      const name = ctx.args[0];
      if (!name) return fail("usage: nslookup name");
      const ip = ctx.env.network.dns[name];
      if (!ip) return fail(`** server can't find ${name}: NXDOMAIN`);
      return ok(`Server:\t\t${ctx.env.network.gateway ?? "10.10.0.1"}\nName:\t${name}\nAddress: ${ip}`);
    },
  },
  {
    name: "ss",
    summary: "list listening sockets on this simulated host",
    usage: "ss -tulpn",
    run: (ctx) => {
      const rows = ctx.env.network.listening;
      return ok(["Netid  State   Local Address:Port   Process", ...rows.map((r) => `${r.proto.padEnd(6)} LISTEN  0.0.0.0:${String(r.port).padEnd(13)} ${r.process}`)].join("\n"));
    },
  },
  {
    name: "nc",
    summary: "check whether a TCP port is open on a lab host (-z mode only)",
    usage: "nc -zv host port",
    run: (ctx) => {
      const { positional } = parseArgs(ctx.args);
      const [target, portRaw] = positional;
      if (!target || !portRaw) return fail("usage: nc -zv host port");
      const found = lookup(ctx.env, target);
      if (!found?.host?.alive) return fail(`nc: connect to ${target} port ${portRaw} (tcp) failed: No route to host`);
      const port = Number(portRaw);
      if (found.host.ports.includes(port)) return ok(`Connection to ${target} ${port} port [tcp] succeeded!`);
      return fail(`nc: connect to ${target} port ${port} (tcp) failed: Connection refused`);
    },
  },
  {
    name: "curl",
    summary: "make HTTP requests to mock lab web servers",
    usage: "curl [-i] [-I] [-X METHOD] [-d data] url",
    run: (ctx) => {
      const { flags, values, positional } = parseArgs(ctx.args, ["X", "d", "H", "A", "b"]);
      const raw = positional[0];
      if (!raw) return fail("curl: try 'curl http://host/path'", 2);
      const url = parseUrl(raw);
      if (!url) return fail(`curl: (3) URL rejected: Malformed input to a URL function`, 3);
      const found = lookup(ctx.env, url.host);
      if (!found) return fail(`curl: (6) Could not resolve host: ${url.host} (only hosts inside this lab exist)`, 6);
      if (!found.host?.alive) return fail(`curl: (7) Failed to connect to ${url.host}: No route to host`, 7);
      const port = url.port ?? (url.scheme === "https" ? 443 : 80);
      if (!found.host.ports.includes(port) || !found.host.http) return fail(`curl: (7) Failed to connect to ${url.host} port ${port}: Connection refused`, 7);
      const method = (values.X ?? (values.d !== undefined ? "POST" : flags.has("I") ? "HEAD" : "GET")).toUpperCase();
      const route = found.host.http[url.path] ?? found.host.http[url.path.replace(/\/$/, "")] ?? found.host.http["*"];
      let resp: { status: number; headers: Record<string, string>; body: string } = route ?? { status: 404, headers: { "Content-Type": "text/html" }, body: "<h1>404 Not Found</h1>" };
      if (route?.variants) {
        const keys = [`${method} ${url.query}`.trim(), values.d !== undefined ? `${method} ${values.d}` : "", method].filter(Boolean);
        const match = (k: string) =>
          route.variants![k] ?? Object.entries(route.variants!).find(([vk]) => vk.endsWith("*") && k.startsWith(vk.slice(0, -1)))?.[1];
        for (const k of keys) {
          const v = match(k);
          if (v) {
            resp = v;
            break;
          }
        }
      }
      const reason: Record<number, string> = { 200: "OK", 201: "Created", 301: "Moved Permanently", 302: "Found", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 500: "Internal Server Error" };
      const head = [`HTTP/1.1 ${resp.status} ${reason[resp.status] ?? ""}`.trim(), ...Object.entries({ Server: "forge-httpd/1.0 (simulated)", ...resp.headers }).map(([k, v]) => `${k}: ${v}`)].join("\n");
      if (method === "HEAD" || flags.has("I")) return ok(head);
      return ok(flags.has("i") ? `${head}\n\n${resp.body}` : resp.body);
    },
  },
];

export { ipInRange };
