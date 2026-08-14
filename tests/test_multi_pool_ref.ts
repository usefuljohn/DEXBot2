import assert from 'assert';
import { derivePoolPrice, derivePrice } from '../modules/order/utils/system';

/**
 * Mock BitShares Client for Multi-Pool Testing
 */
function createMockClient() {
  const assets: Record<string, { id: string; symbol: string; precision: number }> = {
    'BTS': { id: '1.3.0', symbol: 'BTS', precision: 5 },
    'XBTSX.USDT': { id: '1.3.100', symbol: 'XBTSX.USDT', precision: 6 },
    'HONEST.USD': { id: '1.3.200', symbol: 'HONEST.USD', precision: 4 },
    'XBTSX.USDC': { id: '1.3.300', symbol: 'XBTSX.USDC', precision: 6 },
  };

  const pools: Record<string, any> = {
    '1.19.48': {
      id: '1.19.48',
      balance_a: '5000000000', // 50,000 BTS (precision 5) -> liquidity 50,000
      balance_b: '10000000000', // 10,000 USDT (precision 6) -> price = 10000/50000 = 0.20
    },
    '1.19.43': {
      id: '1.19.43',
      balance_a: '15000000000', // 150,000 BTS (precision 5) -> liquidity 150,000
      balance_b: '150000000',   // 15,000 HONEST.USD (precision 4) -> price = 15000/150000 = 0.10
    }
  };

  return {
    db: {
      lookup_asset_symbols: async (symbols: string[]) => {
        return symbols.map(s => assets[s] || null);
      },
      get_objects: async (ids: string[]) => {
        return ids.map(id => pools[id] || null);
      }
    }
  };
}

async function runMultiPoolTests() {
  console.log('--- Testing Multi-Pool Weighted Average refPool ---');
  const client = createMockClient();

  // Test 1: String format "1.19.48:BTS:XBTSX.USDT, 1.19.43:BTS:HONEST.USD"
  // Pool 1.19.48: price 0.20, liquidity 50,000
  // Pool 1.19.43: price 0.10, liquidity 150,000
  // Total liquidity = 200,000
  // Liquidity weighted price = (0.20 * 50000 + 0.10 * 150000) / 200000 = 25000 / 200000 = 0.125
  const price1 = await derivePoolPrice(client, 'BTS', 'XBTSX.USDC', '1.19.48:BTS:XBTSX.USDT, 1.19.43:BTS:HONEST.USD');
  assert.ok(price1 !== null, 'Multi-pool string format should return a price');
  assert.strictEqual(price1, 0.125, 'Liquidity-weighted average should be 0.125');
  console.log('  PASS: Multi-pool string format (liquidity-weighted) derived correct price: 0.125');

  // Test 2: Object format with custom weights (e.g. 50% / 50%)
  // Equal weights (0.5 / 0.5) -> (0.20 * 0.5 + 0.10 * 0.5) = 0.15
  const price2 = await derivePoolPrice(client, 'BTS', 'XBTSX.USDC', {
    pools: [
      { poolId: '1.19.48', assetA: 'BTS', assetB: 'XBTSX.USDT', weight: 0.5 },
      { poolId: '1.19.43', assetA: 'BTS', assetB: 'HONEST.USD', weight: 0.5 }
    ],
    weighting: 'custom'
  });
  assert.ok(price2 !== null, 'Custom weighted multi-pool should return a price');
  assert.ok(Math.abs(price2 - 0.15) < 1e-9, 'Custom 50/50 weighted price should be ~0.15');
  console.log('  PASS: Custom equal 50/50 weighted average derived correct price: 0.15');

  // Test 3: Fallback when one pool is offline or invalid
  const price3 = await derivePoolPrice(client, 'BTS', 'XBTSX.USDC', '1.19.48:BTS:XBTSX.USDT, 1.19.999');
  assert.ok(price3 !== null, 'Should fallback gracefully to remaining valid pool');
  assert.strictEqual(price3, 0.20, 'Should fall back to single valid pool price (0.20)');
  console.log('  PASS: Fallback to single valid pool when another is invalid/offline: 0.20');

  // Test 4: Threading through derivePrice auto mode
  const price4 = await derivePrice(client, 'BTS', 'XBTSX.USDC', 'auto', '1.19.48:BTS:XBTSX.USDT, 1.19.43:BTS:HONEST.USD');
  assert.strictEqual(price4, 0.125, 'derivePrice in auto mode threads multi-pool refPool');
  console.log('  PASS: derivePrice(mode=auto) threads multi-pool refPool correctly');

  console.log('✓ All Multi-Pool Weighted Average tests passed!');
}

runMultiPoolTests().catch(err => {
  console.error('Multi-pool test failed:', err);
  process.exit(1);
});
