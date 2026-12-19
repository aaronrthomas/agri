import test from 'node:test';
import assert from 'node:assert/strict';
import { charge, refund } from '../src/pricing.js';
test('tractor 4 hours at 1000 rupees',()=>assert.equal(charge(100000,'HOUR',{hours:4}),400000));
test('seed drill 3.5 acres at 900 rupees',()=>assert.equal(charge(90000,'ACRE',{acres:3.5}),315000));
test('tool three days',()=>assert.equal(charge(30000,'DAY',{days:3}),90000));
test('refund capped at deposit',()=>assert.equal(refund(100000,120000),0));
