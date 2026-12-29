const assert = require('node:assert');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const read = (name) => readFileSync(join(__dirname, '..', 'docs', name), 'utf8');
const markdown = read('tracker.md');

const fromMarkdown = [...markdown.matchAll(/^\| \S+ ([^|]+?) \| \[(F\d\d)\]/gm)].map(([, status, id]) => `${id} ${status}`).sort();
const fromPage = [...read('tracker.html').matchAll(/\{ id: "(F\d\d)".*? status: "([^"]+)"/g)].map(([, id, status]) => `${id} ${status}`).sort();
assert.strictEqual(fromMarkdown.length, 24);
assert.deepStrictEqual(fromMarkdown, fromPage);

// Must-have features come before the "Should have" heading.
const countDone = (text) => (text.match(/^\| ✅ Done/gm) ?? []).length;
const mustHave = markdown.slice(0, markdown.indexOf('## Should have'));
assert.ok(markdown.includes(`${countDone(mustHave)} of 14 must-have · ${countDone(markdown)} of 24 total`));

console.log('tracker tests passed');
