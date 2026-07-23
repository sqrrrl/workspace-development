#!/usr/bin/env node
// Generate a neutral TypeScript type reference for the Google Workspace add-on WIRE format
// (events + responses + workflow/host actions + cards) into the add-ons skill.
//
//   node tools/gen-addons-schema.mjs <path-to-gwao-node/packages/types/dist/index.js> \
//        > skills/google-workspace-add-ons/references/schema.d.ts
//
// WHY THIS EXISTS: the RPC reference documents the card widgets (google.apps.card.v1) but is
// silent or wrong on most of the RESPONSE, EVENT and WORKFLOW wire shapes. This emits the
// verified shapes as plain TS types so an agent can look up exact field names instead of
// inventing them. It reads only each Zod schema's `.def` — it does NOT import zod — so it runs
// from anywhere as long as the compiled types bundle is importable.
//
// SOURCE / PROVENANCE: the shapes come from the gwao-node types package (Zod schemas), which is
// ~99% accurate vs. the official docs' ~70%. Output is framework-neutral (no SDK names). When
// the RPC reference catches up, prefer it and re-verify.
import { pathToFileURL } from 'node:url';

const distArg = process.argv[2];
if (!distArg) { console.error('usage: gen-addons-schema.mjs <dist/index.js>'); process.exit(2); }
const T = await import(pathToFileURL(distArg).href);

// name <-> schema identity, so nested named schemas emit as references, not inlined copies.
const byId = new Map();       // schema object -> TypeName
const named = [];             // [TypeName, schema]
for (const [k, v] of Object.entries(T)) {
  if (!k.endsWith('Schema') || !v || typeof v !== 'object') continue;
  const def = v.def ?? v._zod?.def ?? v._def;
  if (!def) continue;
  const name = k.replace(/Schema$/, '');
  if (byId.has(v)) continue;
  byId.set(v, name); named.push([name, v]);
}

const getDef = (s) => s.def ?? s._zod?.def ?? s._def ?? {};
const q = (s) => JSON.stringify(String(s));

// print the TS type for a schema; `top` = the name currently being defined (allow self-ref);
// `seen` = schemas on the current path, so an unnamed cycle breaks instead of recursing forever.
function tsType(schema, top, seen = new Set()) {
  if (!schema) return 'unknown';
  const nm = byId.get(schema);
  if (nm && nm !== top) return nm;                 // reference a named type
  if (seen.has(schema)) return nm ?? 'unknown';    // cycle through an unnamed shape
  seen = new Set(seen); seen.add(schema);
  const def = getDef(schema);
  switch (def.type) {
    case 'optional':
    case 'nullable':
    case 'default':
    case 'catch':
    case 'readonly':
    case 'nonoptional':
      return tsType(def.innerType, top, seen);
    case 'lazy': {
      const inner = typeof def.getter === 'function' ? def.getter() : def.innerType;
      return tsType(inner, top, seen);
    }
    case 'pipe': return tsType(def.out ?? def.in, top, seen);
    case 'object': {
      const shape = typeof def.shape === 'function' ? def.shape() : def.shape;
      const parts = [];
      for (const [key, val] of Object.entries(shape ?? {})) {
        const vd = getDef(val);
        const opt = ['optional', 'default', 'catch'].includes(vd.type) ? '?' : '';
        parts.push(`  ${/^[A-Za-z_$][\w$]*$/.test(key) ? key : q(key)}${opt}: ${tsType(val, top, seen)};`);
      }
      return parts.length ? `{\n${parts.join('\n')}\n}` : '{}';
    }
    case 'array': {
      const el = tsType(def.element ?? def.valueType, top, seen);
      return el.includes(' | ') ? `(${el})[]` : `${el}[]`;   // keep union precedence
    }
    case 'record': return `Record<string, ${tsType(def.valueType, top, seen)}>`;
    case 'union': return (def.options ?? []).map((o) => tsType(o, top, seen)).join(' | ') || 'unknown';
    case 'enum': {
      const vals = def.entries ? Object.values(def.entries) : (def.values ?? def.options ?? []);
      return vals.map(q).join(' | ') || 'string';
    }
    case 'literal': {
      const vals = def.values ?? [def.value];
      return vals.map(q).join(' | ');
    }
    case 'string': case 'url': return 'string';
    case 'number': case 'int': case 'bigint': return 'number';
    case 'boolean': return 'boolean';
    case 'null': return 'null';
    case 'any': case 'unknown': case 'custom': case 'never': return 'unknown';
    default: return 'unknown';
  }
}

const header = `// ============================================================================
// Google Workspace add-ons — WIRE (JSON) schema, as TypeScript types.
//
// GENERATED — do not edit by hand. Regenerate with tools/gen-addons-schema.mjs.
// Provenance: derived from verified add-on wire schemas (framework-neutral output).
// Why bundled: the RPC reference documents card widgets (google.apps.card.v1) but is silent or
// stale on most RESPONSE / EVENT / WORKFLOW shapes below. These are the shapes to trust for
// exact field names — do not invent fields. If the RPC reference later documents a shape, it
// wins; re-verify then.
//
// SCOPE OF TRUST: the RESPONSE / EVENT / WORKFLOW / Chat shapes are the reason this file exists —
// trust them here. For the CARD widget types (Card, Section, Button, TextInput, SelectionInput,
// DecoratedText, …), google.apps.card.v1 is authoritative and more complete — defer to it and
// expect this file to lag slightly on widget fields/enums.
// Generated: ${new Date().toISOString().slice(0, 10)}
// ============================================================================
`;

const out = [header];
for (const [name, schema] of named.sort((a, b) => a[0].localeCompare(b[0]))) {
  const body = tsType(schema, name);
  // interface only for a genuine object; unions/enums/etc. become a type alias.
  if (getDef(schema).type === 'object') out.push(`export interface ${name} ${body}\n`);
  else out.push(`export type ${name} = ${body};\n`);
}
process.stdout.write(out.join('\n'));
console.error(`emitted ${named.length} types`);
