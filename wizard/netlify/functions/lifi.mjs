const NATIVE = '0x0000000000000000000000000000000000000000';
const isAddress = (v) => /^0x[0-9a-fA-F]{40}$/.test(v);
const LIFI_BASE = 'https://li.quest/v1';

const NATIVE_SYMBOLS = new Set(['eth', 'matic', 'bnb', 'avax', 'ftm', 'xdai']);

async function resolveToken(tokenInput, chainId, headers) {
  const input = String(tokenInput).trim();
  if (input === NATIVE || NATIVE_SYMBOLS.has(input.toLowerCase())) {
    return { address: NATIVE, decimals: 18 };
  }
  if (isAddress(input)) {
    try {
      const res = await fetch(`${LIFI_BASE}/token?chain=${chainId}&token=${input}`, { headers });
      if (res.ok) { const d = await res.json(); return { address: input, decimals: d.decimals ?? 18 }; }
    } catch {}
    return { address: input, decimals: 18 };
  }
  const res = await fetch(`${LIFI_BASE}/token?chain=${chainId}&token=${encodeURIComponent(input)}`, { headers });
  if (!res.ok) throw new Error(`Token "${input}" not found on chain ${chainId}`);
  const data = await res.json();
  if (!data.address) throw new Error(`No address for token "${input}" on chain ${chainId}`);
  return { address: data.address, decimals: data.decimals ?? 18 };
}

function toWei(humanAmount, decimals) {
  const s = String(humanAmount);
  const [whole, frac = ''] = s.split('.');
  const fracPadded = frac.padEnd(decimals, '0').slice(0, decimals);
  return (BigInt(whole) * (10n ** BigInt(decimals)) + BigInt(fracPadded || '0')).toString();
}

function jsonResp(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

export default async (req) => {
  try {
    const url = new URL(req.url);
    const p = url.searchParams;

    for (const param of ['fromChain', 'toChain', 'fromToken', 'toToken', 'fromAddress']) {
      if (!p.get(param)) return jsonResp({ error: `Missing: ${param}` }, 400);
    }
    if (!isAddress(p.get('fromAddress'))) return jsonResp({ error: 'Invalid wallet address' }, 400);

    const lifiHeaders = { 'Content-Type': 'application/json' };
    const apiKey = Netlify.env.get('LIFI_API_KEY');
    if (apiKey) lifiHeaders['x-lifi-api-key'] = apiKey;

    const fromChain = p.get('fromChain');
    const toChain = p.get('toChain');

    let fromToken, toToken, fromDecimals;
    try {
      const [from, to] = await Promise.all([
        resolveToken(p.get('fromToken'), fromChain, lifiHeaders),
        resolveToken(p.get('toToken'), toChain, lifiHeaders),
      ]);
      fromToken = from.address;
      toToken = to.address;
      fromDecimals = from.decimals;
    } catch (e) {
      return jsonResp({ error: e.message });
    }

    let fromAmount;
    const humanAmount = p.get('fromAmountHuman');
    if (humanAmount && !isNaN(parseFloat(humanAmount))) {
      fromAmount = toWei(parseFloat(humanAmount), fromDecimals);
    } else if (p.get('fromAmount')) {
      fromAmount = p.get('fromAmount');
    } else {
      return jsonResp({ error: 'Missing fromAmount' }, 400);
    }

    const qs = new URLSearchParams({
      fromChain, toChain, fromToken, toToken, fromAmount,
      fromAddress: p.get('fromAddress'),
      toAddress: p.get('toAddress') || p.get('fromAddress'),
      slippage: p.get('slippage') || '0.03',
      integrator: 'jumper-agent',
      order: 'RECOMMENDED',
    });

    const res = await fetch(`${LIFI_BASE}/quote?${qs}`, { headers: lifiHeaders });
    const data = await res.json();
    if (!res.ok) return jsonResp({ error: data.message || 'No route found', debug: { fromToken, toToken, fromChain, toChain, fromAmount } });
    return jsonResp(data);

  } catch (err) {
    return jsonResp({ error: err.message }, 500);
  }
};

export const config = { path: '/api/lifi-quote' };
