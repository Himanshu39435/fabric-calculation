import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/lib/calc.js';

const make = (obj, m = 2) => Object.entries(obj).map(([size, ratio]) => ({ size, ratio, meters_per_pc: m }));
const flex = make({ M: 10, L: 15, XL: 25, XXL: 15, '3XL': 15, '4XL': 10, '5XL': 10 });
const silk = make({ L: 15, XL: 25, XXL: 20, '3XL': 20, '4XL': 10, '5XL': 10 });
const sum = (r) => r.items.reduce((s, i) => s + i.pcs, 0);

for (const [label, sizes] of [['Flex', flex], ['Silk', silk]]) {
  test(`${label}: 100 m = 50 pcs, 500 m = 250 pcs`, () => {
    for (const [m, pcs] of [[100, 50], [500, 250]]) {
      const r = calculate(m, sizes);
      assert.equal(r.totalPcs, pcs);
      assert.equal(sum(r), pcs);
      assert.equal(r.leftoverMeters, 0);
    }
  });
}

test('exact size quantities', () => {
  assert.deepEqual(calculate(100, flex).items.map((i) => i.pcs), [5, 8, 13, 7, 7, 5, 5]);
  assert.deepEqual(calculate(100, silk).items.map((i) => i.pcs), [8, 12, 10, 10, 5, 5]);
  assert.deepEqual(calculate(200, silk).items.map((i) => i.pcs), [15, 25, 20, 20, 10, 10]);
});

test('whole pieces and leftover', () => {
  const r = calculate(101.5, flex);
  assert.equal(r.totalPcs, 50);
  assert.equal(r.leftoverMeters, 1.5);
  assert.equal(calculate(1.99, flex).totalPcs, 0);
});

test('never exceeds fabric and always adds up, with mixed meters per size', () => {
  const mixed = flex.map((s, i) => ({ ...s, meters_per_pc: 1.55 + i * 0.35 }));
  for (let m = 1; m <= 3000; m += 3.17) {
    const meters = Math.round(m * 100) / 100;
    const r = calculate(meters, mixed);
    assert.equal(sum(r), r.totalPcs);
    assert.ok(r.usedMeters <= meters);
  }
});

test('rejects bad input', () => {
  assert.throws(() => calculate(0, flex));
  assert.throws(() => calculate(10, []));
});
