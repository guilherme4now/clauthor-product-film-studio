import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRemainingPhotos } from './credits.ts';

test('15 images for 750000 available tokens', () => assert.equal(getRemainingPhotos({ tokens_limit: 750000, tokens_used: 0, tokens_reserved: 0 }), 15));
test('reserved and consumed credits cannot be reused', () => assert.equal(getRemainingPhotos({ tokens_limit: 750000, tokens_used: 50000, tokens_reserved: 100000 }), 12));
test('does not show negative photos', () => assert.equal(getRemainingPhotos({ tokens_limit: 0, tokens_used: 50000, tokens_reserved: 50000 }), 0));
test('partial image is not spendable', () => assert.equal(getRemainingPhotos({ tokens_limit: 49999, tokens_used: 0, tokens_reserved: 0 }), 0));
test('missing amount is not a fake zero', () => assert.equal(getRemainingPhotos({ tokens_limit: null, tokens_used: 0, tokens_reserved: 0 }), null));
test('invalid negative value fails closed', () => assert.equal(getRemainingPhotos({ tokens_limit: 50000, tokens_used: -1, tokens_reserved: 0 }), null));
test('invalid fractional tokens fail closed', () => assert.equal(getRemainingPhotos({ tokens_limit: 50000.5, tokens_used: 0, tokens_reserved: 0 }), null));
test('legacy null reservation follows web formula', () => assert.equal(getRemainingPhotos({ tokens_limit: 50000, tokens_used: 0, tokens_reserved: null }), 1));
