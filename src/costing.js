export const UNITS = {
  mass: {
    g: { factor: 1, label: 'g' },
    kg: { factor: 1000, label: 'kg' },
    oz: { factor: 28.349523125, label: 'oz' },
    lb: { factor: 453.59237, label: 'lb' }
  },
  volume: {
    ml: { factor: 1, label: 'mL' },
    l: { factor: 1000, label: 'L' },
    tsp: { factor: 4.92892159375, label: 'US tsp' },
    tbsp: { factor: 14.78676478125, label: 'US tbsp' },
    cup: { factor: 236.5882365, label: 'US cup' },
    floz: { factor: 29.5735295625, label: 'US fl oz' }
  },
  count: {
    each: { factor: 1, label: 'each' },
    dozen: { factor: 12, label: 'dozen' }
  }
};

export const CURRENCY_OPTIONS = ['AUD', 'CAD', 'EUR', 'GBP', 'NZD', 'USD'];

export function unitFamily(unit) {
  for (const [family, entries] of Object.entries(UNITS)) {
    if (Object.hasOwn(entries, unit)) return family;
  }
  return null;
}

export function convertQuantity(quantity, fromUnit, toUnit) {
  const family = unitFamily(fromUnit);
  if (!family || family !== unitFamily(toUnit)) {
    throw new Error('Choose units from the same measurement group.');
  }
  const converted = quantity * UNITS[family][fromUnit].factor / UNITS[family][toUnit].factor;
  return converted;
}

export function ingredientCost(ingredient) {
  const family = unitFamily(ingredient.packUnit);
  if (!family || family !== unitFamily(ingredient.usedUnit)) {
    return { valid: false, error: 'Use matching weight, volume, or count units.' };
  }
  const asNumber = (value) => typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  const packPrice = asNumber(ingredient.packPrice);
  const packQty = asNumber(ingredient.packQty);
  const usedQty = asNumber(ingredient.usedQty);
  const values = [packPrice, packQty, usedQty];
  if (values.some((value) => !Number.isFinite(value)) || packPrice < 0 || packQty <= 0 || usedQty < 0) {
    return { valid: false, error: 'Enter a package price, a package amount above zero, and a recipe amount of zero or more.' };
  }
  const packBase = convertQuantity(packQty, ingredient.packUnit, baseUnit(family));
  const usedBase = convertQuantity(usedQty, ingredient.usedUnit, baseUnit(family));
  return { valid: true, cost: packPrice * usedBase / packBase };
}

function baseUnit(family) {
  return { mass: 'g', volume: 'ml', count: 'each' }[family];
}

function nonNegative(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : fallback;
}

export function calculateRecipe(recipe) {
  const rows = (recipe.ingredients || []).map((ingredient, rowIndex) => ({ ingredient, rowIndex })).filter(({ ingredient }) => {
    return String(ingredient.name || '').trim() || [ingredient.packPrice, ingredient.packQty, ingredient.usedQty].some((value) => value !== undefined && value !== null && String(value).trim() !== '');
  });
  const lineItems = rows.map(({ ingredient, rowIndex }) => {
    const result = ingredientCost(ingredient);
    return { name: String(ingredient.name || '').trim() || 'Ingredient', rowIndex, ...result };
  });
  const invalid = lineItems.filter((item) => !item.valid);
  const rawIngredientCost = lineItems.reduce((sum, item) => sum + (item.valid ? item.cost : 0), 0);
  const wastePct = nonNegative(recipe.wastePct);
  const ingredientTotal = rawIngredientCost * (1 + wastePct / 100);
  const laborMinutes = nonNegative(recipe.laborMinutes);
  const hourlyRate = nonNegative(recipe.hourlyRate);
  const laborTotal = laborMinutes / 60 * hourlyRate;
  const packagingTotal = nonNegative(recipe.packagingCost);
  const overheadTotal = nonNegative(recipe.overheadCost);
  const batchTotal = ingredientTotal + laborTotal + packagingTotal + overheadTotal;
  const yieldCount = Number(recipe.yieldCount);
  const feePct = nonNegative(recipe.feePct);
  const targetMarginPct = nonNegative(recipe.targetMarginPct);
  const rounding = Number(recipe.rounding);
  const validYield = Number.isFinite(yieldCount) && yieldCount > 0;
  const validTarget = targetMarginPct + feePct < 100;
  const unitCost = validYield ? batchTotal / yieldCount : null;
  const targetUnitPrice = validTarget && unitCost !== null ? unitCost / (1 - (targetMarginPct + feePct) / 100) : null;
  const step = Number.isFinite(rounding) && rounding > 0 ? rounding : 0.01;
  const roundedUnitPrice = targetUnitPrice === null ? null : Math.ceil((targetUnitPrice - 1e-10) / step) * step;
  const profitAtRoundedPrice = roundedUnitPrice === null ? null : roundedUnitPrice * (1 - feePct / 100) - unitCost;
  const marginAtRoundedPrice = roundedUnitPrice && roundedUnitPrice > 0 ? profitAtRoundedPrice / roundedUnitPrice * 100 : 0;
  const currentPrice = Number(recipe.currentPrice);
  const profitAtCurrentPrice = Number.isFinite(currentPrice) && currentPrice >= 0 && unitCost !== null
    ? currentPrice * (1 - feePct / 100) - unitCost
    : null;
  const marginAtCurrentPrice = Number.isFinite(currentPrice) && currentPrice > 0 && profitAtCurrentPrice !== null
    ? profitAtCurrentPrice / currentPrice * 100
    : null;
  return {
    lineItems,
    invalid,
    rawIngredientCost,
    ingredientTotal,
    wastePct,
    laborTotal,
    packagingTotal,
    overheadTotal,
    batchTotal,
    yieldCount: validYield ? yieldCount : null,
    feePct,
    targetMarginPct,
    validTarget: validTarget && validYield,
    unitCost,
    targetUnitPrice,
    roundedUnitPrice,
    profitAtRoundedPrice,
    marginAtRoundedPrice,
    currentPrice: Number.isFinite(currentPrice) && currentPrice >= 0 ? currentPrice : null,
    profitAtCurrentPrice,
    marginAtCurrentPrice
  };
}

export function suggestedPriceAtMargin(unitCost, marginPct, feePct = 0, rounding = 0.01) {
  if (![unitCost, marginPct, feePct, rounding].every(Number.isFinite) || unitCost < 0 || marginPct < 0 || feePct < 0 || marginPct + feePct >= 100 || rounding <= 0) {
    return null;
  }
  const exact = unitCost / (1 - (marginPct + feePct) / 100);
  return Math.ceil((exact - 1e-10) / rounding) * rounding;
}
