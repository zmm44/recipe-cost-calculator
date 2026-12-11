import { UNITS, calculateRecipe, CURRENCY_OPTIONS, ingredientCost, suggestedPriceAtMargin, unitFamily } from './costing.js';

const DRAFT_KEY = 'ovenledger.draft.v1';
const RECIPES_KEY = 'ovenledger.recipes.v1';
const INGREDIENTS_KEY = 'ovenledger.ingredients.v1';
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const sampleRecipe = {
  name: 'Chocolate chunk cookies', currency: 'AUD',
  ingredients: [
    { name: 'Butter', packPrice: '4.90', packQty: '250', packUnit: 'g', usedQty: '125', usedUnit: 'g' },
    { name: 'Plain flour', packPrice: '2.50', packQty: '1', packUnit: 'kg', usedQty: '300', usedUnit: 'g' },
    { name: 'Brown sugar', packPrice: '3.20', packQty: '1', packUnit: 'kg', usedQty: '180', usedUnit: 'g' },
    { name: 'Chocolate chunks', packPrice: '4.20', packQty: '250', packUnit: 'g', usedQty: '200', usedUnit: 'g' },
    { name: 'Eggs', packPrice: '7.20', packQty: '12', packUnit: 'each', usedQty: '2', usedUnit: 'each' }
  ],
  laborMinutes: '45', hourlyRate: '28', packagingCost: '1.20', overheadCost: '2.50',
  wastePct: '4', yieldCount: '12', feePct: '2.9', targetMarginPct: '40', rounding: '0.25', currentPrice: ''
};

let savedRecipes = readJSON(RECIPES_KEY, []);
let savedIngredients = readJSON(INGREDIENTS_KEY, []);
let rowSequence = 0;
let toastTimer;

function readJSON(key, fallback) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return Array.isArray(fallback) ? (Array.isArray(parsed) ? parsed : fallback) : (parsed && typeof parsed === 'object' ? parsed : fallback);
  } catch { return fallback; }
}

function setInput(selector, value) {
  const el = $(selector);
  if (el && value !== undefined && value !== null) el.value = value;
}

function setFormData(data) {
  setInput('#recipe-name', data.name || '');
  setInput('#currency', CURRENCY_OPTIONS.includes(data.currency) ? data.currency : 'AUD');
  const fields = ['laborMinutes', 'hourlyRate', 'packagingCost', 'overheadCost', 'wastePct', 'yieldCount', 'feePct', 'targetMarginPct', 'rounding', 'currentPrice'];
  for (const field of fields) setInput('[data-field="' + field + '"]', data[field] === undefined ? sampleRecipe[field] : data[field]);
  $('#ingredients').replaceChildren();
  for (const item of data.ingredients || []) addIngredientRow(item);
  if (!data.ingredients || data.ingredients.length === 0) addIngredientRow();
  updateCurrencySymbols();
  update();
  saveDraft();
}

function valueOf(el) {
  if (!el || el.value.trim() === '') return NaN;
  const value = Number(el.value);
  return Number.isFinite(value) ? value : NaN;
}

function getFormData() {
  return {
    name: $('#recipe-name').value.trim(), currency: $('#currency').value,
    ingredients: $$('.ingredient-row', $('#ingredients')).map((row) => ({
      name: $('.ingredient-name-input', row).value.trim(),
      packPrice: $('.ingredient-price-input', row).value,
      packQty: $('.ingredient-pack-qty', row).value,
      packUnit: $('.ingredient-pack-unit', row).value,
      usedQty: $('.ingredient-used-qty', row).value,
      usedUnit: $('.ingredient-used-unit', row).value
    })),
    laborMinutes: $('#labor-minutes').value,
    hourlyRate: $('#hourly-rate').value,
    packagingCost: $('#packaging-cost').value,
    overheadCost: $('#overhead-cost').value,
    wastePct: $('#waste-pct').value,
    yieldCount: $('#yield-count').value,
    feePct: $('#fee-pct').value,
    targetMarginPct: $('#target-margin').value,
    rounding: $('#rounding').value,
    currentPrice: $('#current-price').value
  };
}

function saveDraft() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(getFormData()));
    const note = $('.autosave-note');
    if (note) note.innerHTML = '<span class="save-dot"></span>Draft saved on this device';
  } catch {
    const note = $('.autosave-note');
    if (note) note.textContent = 'Download a backup to keep this draft';
  }
}

function unitOptions(family) {
  return Object.entries(UNITS[family]).map(([key, unit]) => ({ value: key, label: unit.label }));
}

function buildSelect(className, options, selected) {
  const select = document.createElement('select');
  select.className = className;
  for (const option of options) {
    const el = document.createElement('option');
    el.value = option.value;
    el.textContent = option.label;
    if (option.value === selected) el.selected = true;
    select.append(el);
  }
  return select;
}

function buildAmountInput(className, value, label) {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.step = 'any';
  input.inputMode = 'decimal';
  input.className = className;
  input.value = value === undefined || value === null ? '' : value;
  input.setAttribute('aria-label', label);
  return input;
}

function buildLabeledCell(className, labelText) {
  const wrapper = document.createElement('div');
  wrapper.className = className;
  const label = document.createElement('label');
  label.textContent = labelText;
  wrapper.append(label);
  return { wrapper, label };
}

function addIngredientRow(item = {}) {
  const rowId = ++rowSequence;
  const row = document.createElement('div');
  row.className = 'ingredient-row';
  row.dataset.rowId = String(rowId);

  const nameCell = buildLabeledCell('ingredient-name ingredient-cell', 'Ingredient');
  const nameInput = document.createElement('input');
  nameInput.type = 'text'; nameInput.maxLength = 60; nameInput.autocomplete = 'off';
  nameInput.className = 'ingredient-name-input'; nameInput.placeholder = 'e.g. Butter';
  nameInput.value = item.name || ''; nameInput.id = 'ingredient-name-' + rowId;
  nameInput.setAttribute('aria-label', 'Ingredient name'); nameInput.setAttribute('list', 'ingredient-suggestions');
  nameCell.label.htmlFor = nameInput.id;
  nameCell.label.append(nameInput);
  row.append(nameCell.wrapper);

  const priceCell = buildLabeledCell('ingredient-price ingredient-cell', 'Pack price');
  const priceWrap = document.createElement('div'); priceWrap.className = 'input-with-prefix';
  const symbol = document.createElement('span'); symbol.className = 'currency-symbol'; symbol.textContent = '$';
  const priceInput = document.createElement('input');
  priceInput.type = 'number'; priceInput.min = '0'; priceInput.step = '0.01'; priceInput.inputMode = 'decimal';
  priceInput.className = 'ingredient-price-input'; priceInput.value = item.packPrice === undefined ? '' : item.packPrice;
  priceInput.setAttribute('aria-label', 'Package price');
  priceWrap.append(symbol, priceInput); priceCell.label.append(priceWrap); row.append(priceCell.wrapper);

  const packCell = buildLabeledCell('ingredient-package ingredient-cell', 'Pack size');
  const packPair = document.createElement('span'); packPair.className = 'quantity-pair';
  const packUnit = item.packUnit || 'g'; const family = unitFamily(packUnit) || 'mass';
  const packQty = buildAmountInput('ingredient-pack-qty', item.packQty, 'Amount in package');
  const packUnits = Object.entries(UNITS).flatMap(([group, units]) => Object.entries(units).map(([key, entry]) => ({ value: key, label: entry.label, group })));
  const packUnitSelect = buildSelect('ingredient-pack-unit', packUnits, packUnit);
  packUnitSelect.setAttribute('aria-label', 'Package unit');
  packPair.append(packQty, packUnitSelect); packCell.label.append(packPair); row.append(packCell.wrapper);

  const usedCell = buildLabeledCell('ingredient-used ingredient-cell', 'Recipe uses');
  const usedPair = document.createElement('span'); usedPair.className = 'quantity-pair';
  const usedQty = buildAmountInput('ingredient-used-qty', item.usedQty, 'Amount used in recipe');
  const usedUnit = item.usedUnit && unitFamily(item.usedUnit) === family ? item.usedUnit : defaultUnit(family);
  const usedUnitSelect = buildSelect('ingredient-used-unit', unitOptions(family), usedUnit);
  usedUnitSelect.setAttribute('aria-label', 'Recipe amount unit');
  usedPair.append(usedQty, usedUnitSelect); usedCell.label.append(usedPair); row.append(usedCell.wrapper);

  const cost = document.createElement('div'); cost.className = 'ingredient-cost'; cost.textContent = '—'; cost.setAttribute('aria-label', 'Ingredient cost'); row.append(cost);

  const saveButton = document.createElement('button');
  saveButton.className = 'save-ingredient'; saveButton.type = 'button'; saveButton.textContent = 'save price';
  saveButton.setAttribute('aria-label', 'Save this package price to the ingredient price book');
  saveButton.addEventListener('click', () => saveIngredientFromRow(row));
  row.append(saveButton);

  const removeButton = document.createElement('button');
  removeButton.className = 'remove-ingredient'; removeButton.type = 'button'; removeButton.textContent = '×';
  removeButton.setAttribute('aria-label', 'Remove ingredient');
  removeButton.addEventListener('click', () => {
    row.remove();
    if ($$('.ingredient-row', $('#ingredients')).length === 0) addIngredientRow();
    update(); saveDraft();
  });
  row.append(removeButton);

  packUnitSelect.addEventListener('change', () => {
    const nextFamily = unitFamily(packUnitSelect.value);
    if (unitFamily(usedUnitSelect.value) !== nextFamily) usedUnitSelect.replaceChildren(...unitOptions(nextFamily).map((option) => {
      const el = document.createElement('option'); el.value = option.value; el.textContent = option.label; return el;
    }));
    update(); saveDraft();
  });
  nameInput.addEventListener('change', () => {
    const match = savedIngredients.find((entry) => entry.name.toLowerCase() === nameInput.value.trim().toLowerCase());
    if (match) applySavedIngredient(row, match);
    update(); saveDraft();
  });
  row.addEventListener('input', () => { update(); saveDraft(); });
  $('#ingredients').append(row);
  updateIngredientCount();
  return row;
}

function defaultUnit(family) {
  return { mass: 'g', volume: 'ml', count: 'each' }[family];
}

function updateIngredientCount() {
  const count = $$('.ingredient-row', $('#ingredients')).filter((row) => $('.ingredient-name-input', row).value.trim()).length;
  $('#ingredient-count').textContent = count + (count === 1 ? ' ingredient' : ' ingredients');
}

function applySavedIngredient(row, item) {
  $('.ingredient-name-input', row).value = item.name;
  $('.ingredient-price-input', row).value = item.packPrice;
  $('.ingredient-pack-qty', row).value = item.packQty;
  $('.ingredient-pack-unit', row).value = item.packUnit;
  const family = unitFamily(item.packUnit);
  const usedSelect = $('.ingredient-used-unit', row);
  usedSelect.replaceChildren(...unitOptions(family).map((option) => {
    const el = document.createElement('option'); el.value = option.value; el.textContent = option.label; return el;
  }));
  usedSelect.value = defaultUnit(family);
}

function saveIngredientFromRow(row) {
  const item = {
    name: $('.ingredient-name-input', row).value.trim(),
    packPrice: $('.ingredient-price-input', row).value,
    packQty: $('.ingredient-pack-qty', row).value,
    packUnit: $('.ingredient-pack-unit', row).value
  };
  if (!item.name || !Number.isFinite(Number(item.packPrice)) || item.packPrice === '' || !Number.isFinite(Number(item.packQty)) || Number(item.packQty) <= 0) {
    announce('Add a name, package price and package size before saving an ingredient.');
    return;
  }
  const existingIndex = savedIngredients.findIndex((entry) => entry.name.toLowerCase() === item.name.toLowerCase());
  if (existingIndex >= 0) savedIngredients[existingIndex] = item;
  else savedIngredients.push(item);
  persistLibrary(); renderIngredientBook(); announce(item.name + ' saved to your ingredient price book.');
}

function renderIngredientBook() {
  const target = $('#saved-ingredients');
  target.replaceChildren();
  if (!savedIngredients.length) {
    const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'Save an ingredient from a row to build your price book.'; target.append(empty); return;
  }
  const list = document.createElement('div'); list.className = 'saved-item-list';
  savedIngredients.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((item) => {
    const chip = document.createElement('div'); chip.className = 'saved-chip';
    const load = document.createElement('button'); load.type = 'button'; load.className = 'saved-chip-load';
    load.setAttribute('aria-label', 'Use saved ' + item.name + ' package price');
    load.textContent = item.name + ' · ' + money(Number(item.packPrice), $('#currency').value) + ' / ' + item.packQty + ' ' + labelForUnit(item.packUnit);
    load.addEventListener('click', () => {
      const blank = $$('.ingredient-row', $('#ingredients')).find((row) => !$('.ingredient-name-input', row).value.trim());
      const row = blank || addIngredientRow();
      applySavedIngredient(row, item); update(); saveDraft();
      $('#recipe-editor').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('.ingredient-used-qty', row).focus();
    });
    const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×';
    remove.setAttribute('aria-label', 'Remove ' + item.name + ' from price book');
    remove.addEventListener('click', () => { savedIngredients = savedIngredients.filter((entry) => entry !== item); persistLibrary(); renderIngredientBook(); });
    chip.append(load, remove); list.append(chip);
  });
  target.append(list);
}

function persistLibrary() {
  try {
    localStorage.setItem(RECIPES_KEY, JSON.stringify(savedRecipes));
    localStorage.setItem(INGREDIENTS_KEY, JSON.stringify(savedIngredients));
  } catch { announce('Browser storage is full. Download a JSON backup before closing this tab.'); }
}

function loadRecipeList() {
  const target = $('#saved-recipes'); target.replaceChildren();
  if (!savedRecipes.length) {
    const empty = document.createElement('p'); empty.className = 'empty-state'; empty.textContent = 'No saved recipes yet. Save this recipe to find it here next time.'; target.append(empty); return;
  }
  const list = document.createElement('div'); list.className = 'recipe-list';
  savedRecipes.slice().sort((a, b) => b.updatedAt - a.updatedAt).forEach((item) => {
    const row = document.createElement('div'); row.className = 'recipe-item';
    const load = document.createElement('button'); load.type = 'button'; load.className = 'recipe-item-name';
    load.textContent = item.data.name || 'Untitled recipe';
    load.addEventListener('click', () => { setFormData(item.data); announce('Loaded ' + (item.data.name || 'recipe') + '.'); $('#recipe-editor').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    const date = document.createElement('small'); date.textContent = new Date(item.updatedAt).toLocaleDateString();
    const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'recipe-item-delete'; remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove saved recipe ' + (item.data.name || 'Untitled recipe'));
    remove.addEventListener('click', () => { savedRecipes = savedRecipes.filter((entry) => entry.id !== item.id); persistLibrary(); loadRecipeList(); announce('Saved recipe removed.'); });
    row.append(load, date, remove); list.append(row);
  });
  target.append(list);
}

function updateCurrencySymbols() {
  const code = $('#currency').value;
  const symbol = new Intl.NumberFormat(undefined, { style: 'currency', currency: code, minimumFractionDigits: 0, maximumFractionDigits: 0 }).formatToParts(0).find((part) => part.type === 'currency')?.value || code;
  $$('.currency-symbol').forEach((node) => { node.textContent = symbol; });
}

function numberFromForm(selector) { return valueOf($(selector)); }

function money(value, currency = $('#currency')?.value || 'AUD') {
  if (!Number.isFinite(value)) return '—';
  try { return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value); }
  catch { return currency + ' ' + value.toFixed(2); }
}

function formatPercent(value) { return Number.isFinite(value) ? value.toFixed(1).replace(/\.0$/, '') + '%' : '—'; }
function setText(selector, text) { const node = $(selector); if (node) node.textContent = text; }

function validationErrors(data, result) {
  const errors = result.invalid.map((item) => (item.name === 'Ingredient' ? 'Name each ingredient row with an incomplete amount.' : item.name + ': ' + item.error));
  if (!result.lineItems.length) errors.push('Add at least one ingredient to see a price.');
  const yieldCount = Number(data.yieldCount);
  if (!Number.isFinite(yieldCount) || yieldCount <= 0) errors.push('Enter how many sellable items the batch makes.');
  const targetMargin = data.targetMarginPct.trim() === '' ? NaN : Number(data.targetMarginPct);
  const feePct = data.feePct.trim() === '' ? NaN : Number(data.feePct);
  const nonNegativeFields = [
    ['laborMinutes', 'active time'], ['hourlyRate', 'hourly value'],
    ['packagingCost', 'packaging cost'], ['overheadCost', 'overhead'],
    ['wastePct', 'ingredient waste'], ['currentPrice', 'current price']
  ];
  for (const [field, label] of nonNegativeFields) {
    if (data[field].trim() !== '' && (!Number.isFinite(Number(data[field])) || Number(data[field]) < 0)) errors.push('Enter a zero or positive ' + label + '.');
  }
  if (Number.isFinite(Number(data.wastePct)) && Number(data.wastePct) > 1000) errors.push('Ingredient waste must be 1,000% or less.');
  if (!Number.isFinite(targetMargin) || targetMargin < 0 || !Number.isFinite(feePct) || feePct < 0 || targetMargin + feePct >= 100) errors.push('Your target margin plus selling fee must be below 100%.');
  return errors;
}

function update() {
  updateIngredientCount();
  const data = getFormData();
  const result = calculateRecipe(data);
  const errors = validationErrors(data, result);
  const yieldCount = numberFromForm('#yield-count');
  const targetMargin = numberFromForm('#target-margin');
  const feePct = numberFromForm('#fee-pct');
  const ready = errors.length === 0;
  const errorBox = $('#ingredient-error');
  errorBox.hidden = !errors.length;
  errorBox.textContent = errors.join(' ');

  setText('#ingredient-total', money(result.ingredientTotal));
  setText('#labor-total', money(result.laborTotal));
  setText('#packaging-total', money(result.packagingTotal));
  setText('#overhead-total', money(result.overheadTotal));
  setText('#batch-total', money(result.batchTotal));
  setText('#unit-cost', ready ? money(result.unitCost) : '—');
  setText('#waste-caption', result.wastePct ? 'includes ' + formatPercent(result.wastePct) + ' allowance' : 'no waste allowance added');
  setText('#labor-caption', (Number.isFinite(numberFromForm('#labor-minutes')) ? numberFromForm('#labor-minutes') : 0) + ' min at ' + money(Number.isFinite(numberFromForm('#hourly-rate')) ? numberFromForm('#hourly-rate') : 0) + '/hr');
  setText('#yield-caption', Number.isFinite(yieldCount) && yieldCount > 0 ? 'based on ' + yieldCount + ' ' + (yieldCount === 1 ? 'item' : 'items') : 'enter a sellable yield');

  const title = data.name || 'Your recipe';
  const targetPrice = ready ? result.targetUnitPrice : null;
  const roundedPrice = ready ? result.roundedUnitPrice : null;
  setText('#suggested-price', roundedPrice === null ? '—' : money(roundedPrice));
  setText('#suggestion-caption', ready ? 'per item at ' + formatPercent(targetMargin) + ' margin after ' + formatPercent(feePct) + ' fees' : 'Finish the highlighted fields to calculate a price.');
  setText('#rounded-margin', ready ? formatPercent(result.marginAtRoundedPrice) + ' margin' : '—');
  setText('#hero-price', roundedPrice === null ? '—' : money(roundedPrice));
  document.title = title ? 'Free Recipe Cost Calculator for Bakeries | Al Wafra Food Cost Toolkit' : document.title;

  const current = $('#current-price-result');
  const currentPrice = numberFromForm('#current-price');
  if (ready && Number.isFinite(currentPrice) && currentPrice > 0) {
    current.hidden = false;
    const profit = result.profitAtCurrentPrice;
    current.innerHTML = 'At <strong>' + escapeHTML(money(currentPrice)) + '</strong> each, your estimated profit is <strong>' + escapeHTML(money(profit)) + '</strong> per item (' + escapeHTML(formatPercent(result.marginAtCurrentPrice)) + ' margin).';
  } else current.hidden = true;

  $$('.ingredient-row', $('#ingredients')).forEach((row) => {
    const rowData = {
      name: $('.ingredient-name-input', row).value.trim(),
      packPrice: valueOf($('.ingredient-price-input', row)),
      packQty: valueOf($('.ingredient-pack-qty', row)),
      packUnit: $('.ingredient-pack-unit', row).value,
      usedQty: valueOf($('.ingredient-used-qty', row)),
      usedUnit: $('.ingredient-used-unit', row).value
    };
    const hasInput = rowData.name || $('.ingredient-price-input', row).value !== '' || $('.ingredient-pack-qty', row).value !== '' || $('.ingredient-used-qty', row).value !== '';
    const lineCost = $('.ingredient-cost', row);
    const item = hasInput ? ingredientCost(rowData) : null;
    lineCost.textContent = item && item.valid ? money(item.cost) : '—';
    lineCost.setAttribute('aria-label', item && item.valid ? 'Ingredient cost ' + money(item.cost) : 'Ingredient cost not ready');
  });
  renderPriceLadder(result, ready, Number.isFinite(feePct) ? feePct : 0, Number.isFinite(Number(data.rounding)) ? Number(data.rounding) : 0.01);
  renderPrintSheet(data, result, ready, targetPrice, roundedPrice);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function renderPriceLadder(result, ready, feePct, rounding) {
  const target = $('#price-ladder-rows'); target.replaceChildren();
  if (!ready) { const p = document.createElement('p'); p.className = 'empty-state'; p.textContent = 'Price examples appear when your costing sheet is complete.'; target.append(p); return; }
  [25, 35, 45, 55].filter((margin) => margin + feePct < 100).forEach((margin) => {
    const price = suggestedPriceAtMargin(result.unitCost, margin, feePct, rounding);
    const profit = price * (1 - feePct / 100) - result.unitCost;
    const row = document.createElement('div'); row.className = 'ladder-row';
    const marginTag = document.createElement('span'); marginTag.textContent = margin + '% goal'; marginTag.className = 'margin-tag';
    const priceTag = document.createElement('strong'); priceTag.textContent = money(price);
    const profitTag = document.createElement('strong'); profitTag.textContent = money(profit);
    row.append(marginTag, priceTag, profitTag); target.append(row);
  });
}

function renderPrintSheet(data, result, ready, targetPrice, roundedPrice) {
  const sheet = $('#print-sheet'); sheet.replaceChildren();
  const title = document.createElement('h1'); title.textContent = data.name || 'Recipe costing'; sheet.append(title);
  const meta = document.createElement('p'); meta.className = 'print-meta';
  meta.textContent = 'Al Wafra Food Cost Toolkit · Recipe cost sheet · ' + new Date().toLocaleDateString() + ' · Currency: ' + data.currency;
  sheet.append(meta);
  const table = document.createElement('table'); table.className = 'print-ingredients';
  const head = document.createElement('thead');
  const headRow = document.createElement('tr');
  ['Ingredient', 'Recipe amount', 'Package price and size', 'Cost in batch'].forEach((text) => { const th = document.createElement('th'); th.textContent = text; headRow.append(th); });
  head.append(headRow); table.append(head);
  const body = document.createElement('tbody');
  result.lineItems.forEach((item, index) => {
    const rowData = data.ingredients[item.rowIndex] || {};
    const row = document.createElement('tr');
    [item.name, rowData.usedQty + ' ' + labelForUnit(rowData.usedUnit), money(Number(rowData.packPrice), data.currency) + ' / ' + rowData.packQty + ' ' + labelForUnit(rowData.packUnit), item.valid ? money(item.cost, data.currency) : 'Incomplete'].forEach((text) => { const td = document.createElement('td'); td.textContent = text; row.append(td); });
    body.append(row);
  });
  table.append(body); sheet.append(table);
  const lines = [
    ['Ingredients (with waste)', result.ingredientTotal],
    ['Active labor', result.laborTotal],
    ['Packaging', result.packagingTotal],
    ['Other overhead', result.overheadTotal],
    ['Full batch cost', result.batchTotal]
  ];
  lines.forEach(([label, value]) => { const line = document.createElement('div'); line.className = 'print-total'; const left = document.createElement('span'); left.textContent = label; const right = document.createElement('strong'); right.textContent = money(value, data.currency); line.append(left, right); sheet.append(line); });
  const targetLine = document.createElement('div'); targetLine.className = 'print-target';
  targetLine.textContent = ready ? 'Cost per item: ' + money(result.unitCost, data.currency) + ' · Target price before rounding: ' + money(targetPrice, data.currency) + ' · Rounded price: ' + money(roundedPrice, data.currency) + ' · Target margin: ' + formatPercent(result.targetMarginPct) : 'Complete all recipe fields to calculate a target price.';
  sheet.append(targetLine);
}

function labelForUnit(unit) {
  for (const family of Object.values(UNITS)) if (family[unit]) return family[unit].label;
  return unit || '';
}

function saveRecipe() {
  const data = getFormData();
  const result = calculateRecipe(data);
  if (!data.name) { announce('Give this recipe a name before saving it.'); $('#recipe-name').focus(); return; }
  const errors = validationErrors(data, result);
  if (errors.length) { announce(errors.join(' ')); $('#ingredient-error').focus(); return; }
  const old = savedRecipes.find((item) => item.data.name.toLowerCase() === data.name.toLowerCase());
  const entry = { id: old ? old.id : (globalThis.crypto?.randomUUID?.() || String(Date.now())), updatedAt: Date.now(), data };
  if (old) savedRecipes = savedRecipes.map((item) => item.id === old.id ? entry : item);
  else savedRecipes.push(entry);
  persistLibrary(); loadRecipeList(); announce(old ? 'Saved recipe updated.' : 'Recipe saved on this device.');
}

function recipeSummary() {
  const data = getFormData(); const result = calculateRecipe(data);
  const ready = !result.invalid.length && result.lineItems.length > 0 && Number.isFinite(result.unitCost) && Number.isFinite(result.roundedUnitPrice) && Number.isFinite(result.targetUnitPrice);
  if (!ready) return 'Finish each ingredient, batch yield and margin before copying a complete costing summary.';
  const currency = data.currency;
  return [
    (data.name || 'Recipe') + ' — Al Wafra Food Cost Toolkit',
    'Ingredients (including ' + formatPercent(result.wastePct) + ' waste): ' + money(result.ingredientTotal, currency),
    'Active labor: ' + money(result.laborTotal, currency),
    'Packaging: ' + money(result.packagingTotal, currency),
    'Other overhead: ' + money(result.overheadTotal, currency),
    'True batch cost: ' + money(result.batchTotal, currency),
    'Sellable items: ' + result.yieldCount,
    'Cost per item: ' + money(result.unitCost, currency),
    'Target margin: ' + formatPercent(result.targetMarginPct) + ' after ' + formatPercent(result.feePct) + ' selling fees',
    'Price before rounding: ' + money(result.targetUnitPrice, currency),
    'Suggested price: ' + money(result.roundedUnitPrice, currency) + ' (' + formatPercent(result.marginAtRoundedPrice) + ' margin after rounding)',
    'This is a cost calculation, not a market price recommendation.'
  ].join('\n');
}

async function copySummary() {
  const text = recipeSummary();
  try {
    if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
    else {
      const field = document.createElement('textarea'); field.value = text; field.style.position = 'fixed'; field.style.opacity = '0'; document.body.append(field); field.select();
      const copied = document.execCommand('copy'); field.remove();
      if (!copied) throw new Error('Clipboard unavailable');
    }
    announce('Costing summary copied.');
  } catch { announce('Could not access the clipboard. Select and copy the result text from the browser instead.'); }
}

function downloadBackup() {
  const backup = { format: 'ovenledger-backup', version: 1, exportedAt: new Date().toISOString(), currentDraft: getFormData(), recipes: savedRecipes, ingredients: savedIngredients };
  downloadBlob(JSON.stringify(backup, null, 2), slugify(getFormData().name || 'recipe') + '-ovenledger.json', 'application/json');
  announce('JSON backup downloaded.');
}

function downloadBlob(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(text) { return String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'recipe'; }

function importBackup(file) {
  if (!file) return;
  if (file.size > 2 * 1024 * 1024) { announce('That backup is over 2 MB. Choose a smaller OvenLedger JSON backup.'); return; }
  const reader = new FileReader();
  reader.addEventListener('load', () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      if (parsed.format !== 'ovenledger-backup' || parsed.version !== 1 || !parsed.currentDraft || !Array.isArray(parsed.recipes) || !Array.isArray(parsed.ingredients)) throw new Error('not an OvenLedger backup');
      savedRecipes = parsed.recipes.filter((item) => item && item.data && Array.isArray(item.data.ingredients));
      savedIngredients = parsed.ingredients.filter((item) => item && typeof item.name === 'string' && item.packUnit);
      persistLibrary(); renderIngredientBook(); loadRecipeList(); setFormData(parsed.currentDraft); announce('Backup opened. Your current local library was replaced by the backup.');
    } catch { announce('This file is not a valid OvenLedger JSON backup.'); }
    $('#import-recipe').value = '';
  });
  reader.addEventListener('error', () => announce('Could not read that backup file.'));
  reader.readAsText(file);
}

function announce(message) {
  const node = $('#status-message'); node.textContent = message; node.classList.add('visible');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('visible'), 3500);
}

function clearLocalData() {
  savedRecipes = []; savedIngredients = [];
  try { localStorage.removeItem(DRAFT_KEY); localStorage.removeItem(RECIPES_KEY); localStorage.removeItem(INGREDIENTS_KEY); } catch { /* Storage may be unavailable. */ }
  renderIngredientBook(); loadRecipeList();
  setFormData({ ...sampleRecipe, name: '', ingredients: [], laborMinutes: '', hourlyRate: '', packagingCost: '', overheadCost: '', wastePct: '', yieldCount: '', feePct: '', targetMarginPct: '', currentPrice: '' });
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* Storage may be unavailable. */ }
  const draftNote = $('.autosave-note');
  if (draftNote) draftNote.textContent = 'Local draft cleared';
  announce('Saved recipes, price book and local draft cleared.');
}

function init() {
  const suggestionList = document.createElement('datalist'); suggestionList.id = 'ingredient-suggestions';
  document.body.append(suggestionList);
  const saved = readJSON(DRAFT_KEY, null);
  setFormData(saved || sampleRecipe);
  renderIngredientBook(); loadRecipeList();
  $('#add-ingredient').addEventListener('click', () => { const row = addIngredientRow(); $('.ingredient-name-input', row).focus(); saveDraft(); });
  $('#save-recipe').addEventListener('click', saveRecipe);
  $('#reset-example').addEventListener('click', () => { setFormData(sampleRecipe); announce('Example recipe restored.'); });
  $('#copy-summary').addEventListener('click', copySummary);
  $('#download-recipe').addEventListener('click', downloadBackup);
  $('#print-recipe').addEventListener('click', () => window.print());
  $('#import-recipe').addEventListener('change', (event) => importBackup(event.target.files[0]));
  $('#clear-local-data').addEventListener('click', clearLocalData);
  document.addEventListener('input', (event) => {
    if (event.target.matches('[data-field]')) { updateCurrencySymbols(); update(); saveDraft(); }
  });
  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-field]')) { updateCurrencySymbols(); update(); saveDraft(); }
  });
}

init();
