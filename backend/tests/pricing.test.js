import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAmountPaise } from '../src/pricing.js';
test('tractor at 1000 INR for 1.5 hours', () => assert.equal(calculateAmountPaise(100000,1500),150000));
test('discount floors at zero', () => assert.equal(calculateAmountPaise(90000,1000,95000),0));
test('reject negative input', () => assert.throws(() => calculateAmountPaise(-1,1000)));
