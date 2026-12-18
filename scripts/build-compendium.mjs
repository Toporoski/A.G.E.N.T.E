import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = process.cwd();
const COMPENDIUM_DIR = path.join(ROOT, 'compendium');
const PUBLIC_DIR = path.join(ROOT, 'public');
const OUTPUT_FILE = path.join(PUBLIC_DIR, 'compendium-index.json');

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const REQUIRED_FIELDS = {
  abilities: ['name', 'category', 'description'],
  rituals: ['name', 'element', 'circle', 'execution', 'range', 'target', 'duration', 'normalEffect'],
  items: ['name', 'type', 'category', 'slots', 'description'],
  monsters: ['name', 'element', 'vd', 'hp', 'defense'],
  conditions: ['name', 'description'],
};

function slugify(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function assertSafeKeys(value, filePath) {
  if (Array.isArray(value)) {
    value.forEach((item) => assertSafeKeys(item, filePath));
    return;
  }
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      if (DANGEROUS_KEYS.has(key)) {
        throw new Error(`Forbidden key "${key}" detected in ${filePath}`);
      }
      assertSafeKeys(value[key], filePath);
    }
  }
}

function walkJsonFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkJsonFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.json')) {
      results.push(full);
    }
  }
  return results.sort();
}

function resolveBucket(relPath) {
  const parts = relPath.split(path.sep);
  const top = parts[0];
  const sub = parts[1] || 'general';

  if (top === 'abilities' && sub === 'rituals') {
    return {
      bucket: 'rituals',
      subcategory: parts[2] ? path.basename(parts[2], '.json') : 'rituals',
    };
  }
  if (['abilities', 'items', 'monsters', 'conditions'].includes(top)) {
    return {
      bucket: top,
      subcategory: sub.endsWith('.json') ? 'general' : sub,
    };
  }
  return null;
}

function validateEntry(entry, bucket, relPath, idx) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`Entry #${idx + 1} in ${relPath} must be a JSON object.`);
  }
  const required = REQUIRED_FIELDS[bucket] || ['name'];
  const missing = required.filter((field) => {
    const val = entry[field];
    return val === undefined || val === null || (typeof val === 'string' && val.trim() === '');
  });
  if (missing.length > 0) {
    throw new Error(
      `Missing required fields in ${relPath} (entry #${idx + 1}, "${entry.name || 'unnamed'}"): ${missing.join(', ')}`
    );
  }
}

function main() {
  const index = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    hash: '',
    counts: {
      abilities: 0,
      rituals: 0,
      items: 0,
      monsters: 0,
      conditions: 0,
      total: 0,
    },
    abilities: [],
    rituals: [],
    items: [],
    monsters: [],
    conditions: [],
  };

  const jsonFiles = walkJsonFiles(COMPENDIUM_DIR);
  const seenIds = new Set();

  for (const fullPath of jsonFiles) {
    const relPath = path.relative(COMPENDIUM_DIR, fullPath);
    const resolved = resolveBucket(relPath);
    if (!resolved) {
      console.warn(`[compendium] Skipping unmapped path: ${relPath}`);
      continue;
    }

    let parsed;
    try {
      const raw = fs.readFileSync(fullPath, 'utf-8');
      parsed = JSON.parse(raw);
    } catch (err) {
      console.error(`[compendium] JSON syntax error in ${relPath}: ${err.message}`);
      process.exit(1);
    }

    try {
      assertSafeKeys(parsed, relPath);
      const list = Array.isArray(parsed) ? parsed : [parsed];

      list.forEach((item, idx) => {
        validateEntry(item, resolved.bucket, relPath, idx);
        const autoId = `${resolved.bucket}_${resolved.subcategory}_${slugify(item.name)}`;
        const id = item.id ? String(item.id) : autoId;

        if (seenIds.has(id)) {
          throw new Error(`Duplicate ID "${id}" in ${relPath}`);
        }
        seenIds.add(id);

        index[resolved.bucket].push({
          ...item,
          id,
          sourcePath: relPath.replace(/\\/g, '/'),
          subcategory: resolved.subcategory,
        });
      });
    } catch (err) {
      console.error(`[compendium] Validation error: ${err.message}`);
      process.exit(1);
    }
  }

  for (const key of ['abilities', 'rituals', 'items', 'monsters', 'conditions']) {
    index[key].sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR'));
    index.counts[key] = index[key].length;
    index.counts.total += index[key].length;
  }

  const digestPayload = JSON.stringify({
    abilities: index.abilities,
    rituals: index.rituals,
    items: index.items,
    monsters: index.monsters,
    conditions: index.conditions,
  });
  index.hash = crypto.createHash('sha256').update(digestPayload).digest('hex').slice(0, 12);

  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(index, null, 2), 'utf-8');

  console.log(
    `[compendium] OK (${jsonFiles.length} files -> ${index.counts.total} entries | hash: ${index.hash})`
  );
}

main();
