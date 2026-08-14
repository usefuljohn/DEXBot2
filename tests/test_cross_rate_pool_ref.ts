import assert from 'assert';
import { derivePoolPrice, derivePrice } from '../modules/order/utils/system.js';

console.log('--- Testing Dual-Sided Cross-Rate refPool with BTS Bridging ---');

async function runCrossRateTests() {
    // Mock BitShares RPC client
    const mockBitShares = {
        db: {
            get_objects: async (ids: string[]) => {
                const id = ids[0];
                if (id === '1.19.539') {
                    // BTS / BTWTY.BTC pool (50,000 BTS, 1 BTWTY.BTC) -> BTS price of BTC = 50,000 BTS per BTC
                    return [{ id: '1.19.539', balance_a: 5000000000, balance_b: 100000000 }];
                }
                if (id === '1.19.48') {
                    // BTS / XBTSX.USDT pool (1,000,000 BTS, 20,000 XBTSX.USDT) -> USD price of BTS = 0.02 USD
                    return [{ id: '1.19.48', balance_a: 100000000000, balance_b: 2000000000 }];
                }
                if (id === '1.19.266') {
                    // XBTSX.LTC / XBTSX.USDT pool (100 LTC, 8,000 XBTSX.USDT) -> USD price of LTC = 80 USD
                    return [{ id: '1.19.266', balance_a: 100000000, balance_b: 800000000 }];
                }
                return [];
            },
            get_liquidity_pools_by_both_assets: async (aId: string, bId: string) => {
                // Mock pool resolution for BTWTY.BTC (1.3.500) / BTS (1.3.0)
                if ((aId === '1.3.500' && bId === '1.3.0') || (aId === '1.3.0' && bId === '1.3.500')) {
                    return [{ id: '1.19.539', balance_a: 5000000000, balance_b: 100000000 }];
                }
                // Mock pool resolution for BTS (1.3.0) / USD (1.3.101)
                if ((aId === '1.3.0' && bId === '1.3.101') || (aId === '1.3.101' && bId === '1.3.0')) {
                    return [{ id: '1.19.48', balance_a: 100000000000, balance_b: 2000000000 }];
                }
                return [];
            }
        },
        assets: {
            'BTWTY.BTC': { id: '1.3.500', symbol: 'BTWTY.BTC', precision: 8 },
            'XBTSX.LTC': { id: '1.3.200', symbol: 'XBTSX.LTC', precision: 6 },
            'BTS': { id: '1.3.0', symbol: 'BTS', precision: 5 },
            'XBTSX.USDT': { id: '1.3.100', symbol: 'XBTSX.USDT', precision: 6 },
            'USD': { id: '1.3.101', symbol: 'USD', precision: 4 }
        }
    };

    // BTWTY.BTC in BTS = 50,000 BTS per BTC.
    // BTS in USD (via pool 1.19.48) = 0.02 USD per BTS.
    // -> BTWTY.BTC in USD = 50,000 * 0.02 = 1,000 USD.
    // XBTSX.LTC in USD (via pool 1.19.266) = 80 USD.
    // Expected LTC per BTC = 1,000 / 80 = 12.5 LTC per BTC.

    const crossRef1 = {
        mode: 'cross_rate',
        refA: {
            poolId: '1.19.48',
            assetA: 'BTS',
            assetB: 'XBTSX.USDT'
        },
        refB: {
            poolId: '1.19.266',
            assetA: 'XBTSX.LTC',
            assetB: 'XBTSX.USDT'
        }
    };

    const price1 = await derivePoolPrice(mockBitShares, 'BTWTY.BTC', 'XBTSX.LTC', crossRef1);
    console.log(`  PASS: BTWTY.BTC / XBTSX.LTC dual-sided cross-rate derived price: ${price1}`);
    assert.strictEqual(price1, 800, 'Price 1 should equal 800');

    const price2 = await derivePrice(mockBitShares, 'BTWTY.BTC', 'XBTSX.LTC', 'auto', crossRef1);
    console.log(`  PASS: derivePrice(auto) BTWTY.BTC / XBTSX.LTC derived price: ${price2}`);
    assert.strictEqual(price2, 800, 'Price 2 should equal 800');

    console.log('✓ All Dual-Sided Cross-Rate tests passed!');
}

runCrossRateTests().catch((err) => {
    console.error('Cross-rate test failed:', err);
    process.exit(1);
});
