var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');
var orders = require('../lib/orders');

test('CURRENT BEHAVIOUR: order pricing uses HSN slabs and taxes the discounted taxable value', function () {
  var items = [
    { id: 1, name: 'Rice', hsn: '1006', price: 100, qty: 2 },
    { id: 2, name: 'Tea', hsn: '0902', price: 100, qty: 1 }
  ];

  assert.deepEqual(pricing.computeTotals(items, ''), {
    subtotal: 300,
    discount: 0,
    taxable: 300,
    tax: 28,
    cgst: 14,
    sgst: 14,
    total: 328,
    lines: [
      { id: 1, name: 'Rice', hsn: '1006', gstPercent: 5, gross: 200, discount: 0, taxable: 200, tax: 10, net: 210 },
      { id: 2, name: 'Tea', hsn: '0902', gstPercent: 18, gross: 100, discount: 0, taxable: 100, tax: 18, net: 118 }
    ]
  });

  var discounted = pricing.computeTotals([{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }], 'WELCOME');
  assert.equal(discounted.discount, 30);
  assert.equal(discounted.tax, 28.5); // GST is applied to ₹570 after the coupon.
  assert.equal(discounted.total, 598.5);
});

test('CURRENT BEHAVIOUR: invoice matches order pricing for HSN GST and coupon treatment', function () {
  var order = {
    items: [{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }],
    coupon: 'WELCOME',
    total: 598.5
  };

  assert.deepEqual(invoice.computeInvoiceFigures(order), {
    subtotal: 600,
    discount: 30,
    tax: 28.5,
    cgst: 14.25,
    sgst: 14.25,
    total: 598.5,
    rows: [{ name: 'Rice', sku: '-', hsn: '1006', qty: 1, price: 600, gstPercent: 5, line: 600, lineTax: 28.5 }]
  });
});

test('invoice reflects the HSN GST and discount-adjusted totals used to bill the customer', function () {
  var order = {
    items: [{ id: 1, name: 'Rice', hsn: '1006', price: 600, qty: 1 }],
    coupon: 'WELCOME',
    subtotal: 600,
    discount: 30,
    tax: 28.5,
    total: 598.5
  };

  assert.deepEqual(invoice.computeInvoiceFigures(order), {
    subtotal: 600,
    discount: 30,
    tax: 28.5,
    cgst: 14.25,
    sgst: 14.25,
    total: 598.5,
    rows: [{ name: 'Rice', sku: '-', hsn: '1006', qty: 1, price: 600, gstPercent: 5, line: 600, lineTax: 28.5 }]
  });
});

test('CURRENT BEHAVIOUR: invoice and order pricing both accept decimal gstRate values', function () {
  var item = { id: 1, name: 'Oil', hsn: '1512', price: 100, qty: 1, gstRate: 5 };

  assert.equal(pricing.computeTotals([item], '').tax, 5);
  assert.equal(invoice.computeInvoiceFigures({ items: [item] }).tax, 5);
  item.gstRate = 0.05;
  assert.equal(pricing.computeTotals([item], '').tax, 5);
  assert.equal(invoice.computeInvoiceFigures({ items: [item] }).tax, 5);
});

test('CURRENT BEHAVIOUR: rendering shows no mismatch when invoice figures agree with the recorded total', function () {
  var html = invoice.render({
    id: 73,
    date: '2026-11-28',
    customer: 'Test Customer',
    items: [{ name: 'Rice', hsn: '1006', price: 600, qty: 1 }],
    coupon: 'WELCOME',
    total: 598.5
  });

  assert.match(html, /Invoice Total<\/td><td class="r">₹598\.50/);
  assert.doesNotMatch(html, /Accountant Reconciliation Notice/);
});

test('CURRENT BEHAVIOUR: order records can be created and invoice figures derived with only in-memory objects', function () {
  var db = { nextOrderId: 1, orders: [] };
  var order = orders.add(db, {
    date: '2026-11-28',
    items: [{ name: 'Tea', hsn: '0902', price: 100, qty: 1 }],
    subtotal: 100,
    discount: 0,
    tax: 18,
    total: 118
  });

  assert.equal(order.id, 1);
  assert.equal(db.orders[0], order);
  assert.equal(invoice.computeInvoiceFigures(order).total, 118);
});
