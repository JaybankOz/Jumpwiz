export default async (req) => {
  try {
    const url = new URL(req.url);
    const address = url.searchParams.get('address');
    const chainId = url.searchParams.get('chainId');

    if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) {
      return json({ error: 'Invalid address' }, 400);
    }
    if (!chainId) {
      return json({ error: 'Missing chainId' }, 400);
    }

    const headers = { 'Content-Type': 'application/json' };
    const apiKey = Netlify.env.get('LIFI_API_KEY');
    if (apiKey) headers['x-lifi-api-key'] = apiKey;

    // LiFi wallet balance endpoint — returns all token balances in one call
    const res = await fetch(
      `https://li.quest/v1/wallet/balances?wallet=${address}&chains=${chainId}`,
      { headers }
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return json({ error: err.message || 'LiFi API error' });
    }

    const data = await res.json();

    // Response: { [chainId]: [ { address, symbol, name, decimals, logoURI, amount } ] }
    const chainTokens = data[chainId] || data[String(chainId)] || [];

    const tokens = chainTokens
      .filter(t => t.amount && t.amount !== '0')
      .map(t => ({
        address: t.address,
        symbol: t.symbol,
        name: t.name,
        decimals: t.decimals,
        logoURI: t.logoURI,
        balance: parseFloat(t.amount) / Math.pow(10, t.decimals)
      }))
      .filter(t => t.balance > 0)
      .sort((a, b) => b.balance - a.balance);

    return json({ tokens });

  } catch (err) {
    return json({ error: err.message });
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

export const config = {
  path: '/api/tokens'
};
