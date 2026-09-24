import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRecipe, convertQuantity, ingredientCost, suggestedPriceAtMargin } from '../src/costing.js';

const ingredient = {
  name: 'Flour',
  packPrice: 3,
  packQty: 1,
  packUnit: 'kg',
  usedQty: 250,
  usedUnit: 'g'
};

test('converts common mass units without rounding the calculation', () => {
  assert.equal(convertQuantity(1, 'kg', 'g'), 1000);
  assert.equal(convertQuantity(1, 'lb', 'oz'), 16);
  assert.throws(() => convertQuantity(1, 'cup', 'g'), /same measurement group/);
});

test('costs only the recipe quantity from a purchased package', () => {
  assert.deepEqual(ingredientCost(ingredient), { valid: true, cost: 0.75 });
  assert.equal(ingredientCost({ ...ingredient, packQty: 0 }).valid, false);
});

test('converts volume and count package sizes consistently', () => {
  assert.equal(ingredientCost({ ...ingredient, packPrice: 2, packQty: 1, packUnit: 'cup', usedQty: 118.29411825, usedUnit: 'ml' }).cost, 1);
  assert.equal(ingredientCost({ ...ingredient, packPrice: 6, packQty: 1, packUnit: 'dozen', usedQty: 2, usedUnit: 'each' }).cost, 1);
});

test('calculates full batch costs, target margin after fees, and rounded price', () => {
  const result = calculateRecipe({
    ingredients: [ingredient], wastePct: 10, laborMinutes: 30, hourlyRate: 24,
    packagingCost: 1, overheadCost: 2, yieldCount: 6, feePct: 3,
    targetMarginPct: 40, rounding: 0.25, currentPrice: 4
  });
  assert.ok(Math.abs(result.ingredientTotal - 0.825) < 1e-12);
  assert.equal(result.laborTotal, 12);
  assert.ok(Math.abs(result.batchTotal - 15.825) < 1e-12);
  assert.ok(Math.abs(result.unitCost - 2.6375) < 1e-12);
  assert.ok(Math.abs(result.targetUnitPrice - 4.62719298245614) < 1e-12);
  assert.equal(result.roundedUnitPrice, 4.75);
  assert.ok(Math.abs(result.marginAtRoundedPrice - 41.47368421052631) < 1e-10);
  assert.ok(Math.abs(result.profitAtCurrentPrice - 1.2425) < 1e-10);
});

test('rejects impossible margin targets and invalid yields without throwing', () => {
  const result = calculateRecipe({ ingredients: [], yieldCount: 0, targetMarginPct: 80, feePct: 20 });
  assert.equal(result.unitCost, null);
  assert.equal(result.targetUnitPrice, null);
  assert.equal(suggestedPriceAtMargin(2, 80, 20), null);
});

test('suggested prices round upward so the selected margin is not undercut', () => {
  assert.equal(suggestedPriceAtMargin(2, 50, 0, 0.25), 4);
  assert.equal(suggestedPriceAtMargin(2, 40, 3, 0.25), 3.75);
});
