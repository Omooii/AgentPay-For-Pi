"use strict";
// Pilihan bahasa AgentPay Wallet: id (default), en, zh, ja. Tersimpan lokal.
(function () {
  const KEY = "agentpay-lang";
  const LANGS = ["id", "en", "zh", "ja"];
  // [Indonesia, English, 中文, 日本語]
  const ROWS = [
    ["Cari aset simulasi", "Search simulated assets", "搜索模拟资产", "シミュレーション資産を検索"],
    ["Login Pi", "Pi Login", "Pi 登录", "Pi ログイン"],
    ["AgentPay Wallet · Edisi Pi · Staging · Testnet · Simulasi", "AgentPay Wallet · Pi Edition · Staging · Testnet · Simulation", "AgentPay Wallet · Pi 版 · Staging · 测试网 · 模拟", "AgentPay Wallet · Pi版 · Staging · テストネット · シミュレーション"],
    ["Belum login. Buka di Pi Browser lalu tekan Login Pi.", "Not logged in. Open in Pi Browser and tap Pi Login.", "尚未登录。在 Pi Browser 中打开并点击 Pi 登录。", "未ログインです。Pi Browserで開いてPiログインを押してください。"],
    ["Dompet simulasi (testnet)", "Simulated wallet (testnet)", "模拟钱包（测试网）", "シミュレーションウォレット（テストネット）"],
    ["USD simulasi", "simulated USD", "模拟 USD", "シミュレーションUSD"],
    ["Bukan dana asli/mainnet. Semua saldo dan poin hanya simulasi lokal; poin tidak dijanjikan bisa ditukar Pi.", "Not real/mainnet funds. All balances and points are local simulation only; points are not promised to be convertible to Pi.", "不是真实/主网资金。所有余额和积分仅为本地模拟；不承诺积分可兑换 Pi。", "実際の資金／メインネットではありません。残高とポイントはすべてローカルシミュレーションで、Piへの交換は約束されません。"],
    ["Tambah dana", "Add funds", "添加资金", "入金"],
    ["Kirim", "Send", "发送", "送る"],
    ["Pindai", "Scan", "扫描", "スキャン"],
    ["Kartu", "Card", "卡", "カード"],
    ["Earn", "Earn", "赚取", "Earn"],
    ["Futures", "Futures", "期货", "先物"],
    ["DApp", "DApp", "DApp", "DApp"],
    ["Lainnya", "More", "更多", "その他"],
    ["3 pembelian Test Pi pertama bebas biaya simulasi", "First 3 Test Pi purchases free of simulated fees", "前 3 次 Test Pi 购买免模拟费用", "最初のTest Pi購入3回はシミュレーション手数料無料"],
    ["Promo contoh simulasi testnet, bukan penawaran asli.", "Example testnet simulation promo, not a real offer.", "测试网模拟促销示例，不是真实优惠。", "テストネットのシミュレーション例であり、実際のオファーではありません。"],
    ["0 fees", "0 fees", "0 费用", "手数料0"],
    ["simulasi", "simulation", "模拟", "シミュレーション"],
    ["Pergerakan pasar simulasi", "Simulated market movements", "模拟市场动态", "シミュレーション市場動向"],
    ["Harga contoh simulasi, bukan harga pasar.", "Example simulated prices, not market prices.", "模拟示例价格，不是市场价格。", "シミュレーションの例示価格で、市場価格ではありません。"],
    ["Pasar, aset & produk simulasi", "Simulated market, assets & products", "模拟市场、资产与产品", "シミュレーション市場・資産・商品"],
    ["Harga contoh simulasi, bukan harga pasar dan bukan aset asli. Saldo hanya tersimpan lokal di perangkat ini.", "Example simulated prices, not market prices or real assets. Balances are stored only locally on this device.", "模拟示例价格，不是市场价格也不是真实资产。余额仅保存在本设备。", "シミュレーションの例示価格で、市場価格や実際の資産ではありません。残高はこの端末にのみ保存されます。"],
    ["Hanya watchlist/favorit simulasi", "Simulated watchlist/favorites only", "仅模拟自选/收藏", "シミュレーションのウォッチリストのみ"],
    ["Order beli/jual simulasi", "Simulated buy/sell orders", "模拟买卖订单", "シミュレーション売買注文"],
    ["Pasar simulasi testnet — bukan pasar atau dana asli. Order hanya mengubah saldo lokal.", "Testnet simulated market — not a real market or funds. Orders only change local balances.", "测试网模拟市场——不是真实市场或资金。订单仅改变本地余额。", "テストネットのシミュレーション市場です。実際の市場や資金ではなく、注文はローカル残高のみを変更します。"],
    ["Pasangan simulasi", "Simulated pair", "模拟交易对", "シミュレーションペア"],
    ["Sisi", "Side", "方向", "売買"],
    ["Beli", "Buy", "买入", "買う"],
    ["Jual", "Sell", "卖出", "売る"],
    ["Tipe order", "Order type", "订单类型", "注文タイプ"],
    ["Market simulasi", "Simulated market", "模拟市价", "シミュレーション成行"],
    ["Limit simulasi", "Simulated limit", "模拟限价", "シミュレーション指値"],
    ["Jumlah aset", "Asset amount", "资产数量", "資産数量"],
    ["Harga limit (USD simulasi per aset)", "Limit price (simulated USD per asset)", "限价（每资产模拟 USD）", "指値価格（資産あたりシミュレーションUSD）"],
    ["Pasang order simulasi", "Place simulated order", "下模拟订单", "シミュレーション注文を出す"],
    ["Order limit terbuka simulasi", "Open simulated limit orders", "未成交模拟限价单", "未約定シミュレーション指値注文"],
    ["Buku order contoh simulasi", "Example simulated order book", "模拟订单簿示例", "シミュレーション板情報の例"],
    ["Beli (bid contoh)", "Buy (example bid)", "买入（示例买价）", "買い（例示ビッド）"],
    ["Jual (ask contoh)", "Sell (example ask)", "卖出（示例卖价）", "売り（例示アスク）"],
    ["Swap token simulasi", "Simulated token swap", "模拟代币兑换", "シミュレーショントークンスワップ"],
    ["Swap antar-aset simulasi memakai harga contoh simulasi, biaya 0,3%. Bukan harga pasar.", "Swaps between simulated assets use example simulated prices, 0.3% fee. Not market prices.", "模拟资产兑换使用模拟示例价格，费用 0.3%。不是市场价格。", "シミュレーション資産間のスワップは例示価格を使用し、手数料0.3%です。市場価格ではありません。"],
    ["Dari", "From", "从", "交換元"],
    ["Ke", "To", "到", "交換先"],
    ["Jumlah", "Amount", "数量", "数量"],
    ["Swap simulasi", "Simulated swap", "模拟兑换", "シミュレーションスワップ"],
    ["Bayar merchant simulasi", "Pay simulated merchant", "支付模拟商户", "シミュレーション加盟店へ支払う"],
    ["Agent memeriksa merchant, jumlah, batas belanja, kedaluwarsa, dan replay sebelum pembayaran. Semua layanan simulasi testnet, bukan pemenuhan asli; pembayaran Pi belum diaktifkan.", "The agent checks merchant, amount, spending limit, expiry, and replay before payment. All services are testnet simulations, not real fulfilment; Pi payments are not enabled yet.", "代理在付款前检查商户、金额、消费限额、过期和重放。所有服务均为测试网模拟，不是真实履约；Pi 支付尚未启用。", "エージェントは支払い前に加盟店、金額、利用上限、有効期限、リプレイを確認します。すべてテストネットのシミュレーションで、実際の履行ではなく、Pi支払いは未有効です。"],
    ["Bayar listrik", "Pay electricity", "缴电费", "電気料金を払う"],
    ["Beli pulsa/data", "Buy credit/data", "购买话费/流量", "チャージ／データを買う"],
    ["Barcode minimarket", "Minimarket barcode", "便利店条码", "コンビニバーコード"],
    ["Top up", "Top up", "充值", "チャージ"],
    ["Merchant", "Merchant", "商户", "加盟店"],
    ["Jumlah Test Pi", "Test Pi amount", "Test Pi 数量", "Test Pi数量"],
    ["Batas belanja Test Pi", "Test Pi spending limit", "Test Pi 消费限额", "Test Pi利用上限"],
    ["Periksa invoice", "Check invoice", "检查发票", "請求書を確認"],
    ["Pembayaran belum diaktifkan pada tahap ini.", "Payments are not enabled at this stage.", "此阶段尚未启用支付。", "この段階では支払いは有効ではありません。"],
    ["Beli Test Pi simulasi", "Buy simulated Test Pi", "购买模拟 Test Pi", "シミュレーションTest Piを買う"],
    ["Simulasi testnet saja — bukan pembayaran asli, tidak ada gateway pembayaran, dan jangan masukkan data kartu atau rekening.", "Testnet simulation only — not a real payment, no payment gateway, and do not enter card or account details.", "仅测试网模拟——不是真实支付，没有支付网关，请勿输入卡或账户信息。", "テストネットのシミュレーションのみです。実際の支払いや決済ゲートウェイはなく、カードや口座情報を入力しないでください。"],
    ["Mata uang", "Currency", "货币", "通貨"],
    ["IDR — Rupiah Indonesia", "IDR — Indonesian Rupiah", "IDR — 印尼盾", "IDR — インドネシアルピア"],
    ["USD — Dolar Amerika", "USD — US Dollar", "USD — 美元", "USD — 米ドル"],
    ["CNY — Yuan China", "CNY — Chinese Yuan", "CNY — 人民币", "CNY — 中国人民元"],
    ["JPY — Yen Jepang", "JPY — Japanese Yen", "JPY — 日元", "JPY — 日本円"],
    ["Metode pembayaran simulasi", "Simulated payment method", "模拟支付方式", "シミュレーション支払い方法"],
    ["Transfer bank (simulasi)", "Bank transfer (simulation)", "银行转账（模拟）", "銀行振込（シミュレーション）"],
    ["E-wallet (simulasi)", "E-wallet (simulation)", "电子钱包（模拟）", "電子ウォレット（シミュレーション）"],
    ["Kartu (simulasi)", "Card (simulation)", "卡（模拟）", "カード（シミュレーション）"],
    ["Nominal", "Amount", "金额", "金額"],
    ["Stake simulasi", "Simulated stake", "模拟质押", "シミュレーションステーク"],
    ["Kunci Test Pi simulasi dan lihat estimasi poin simulasi. Poin tidak punya nilai uang dan tidak dijanjikan bisa ditukar Pi.", "Lock simulated Test Pi and see estimated simulated points. Points have no monetary value and are not promised to be convertible to Pi.", "锁定模拟 Test Pi 并查看预估模拟积分。积分没有货币价值，不承诺可兑换 Pi。", "シミュレーションTest Piをロックして推定ポイントを確認します。ポイントに金銭的価値はなく、Piへの交換は約束されません。"],
    ["Jumlah Test Pi simulasi", "Simulated Test Pi amount", "模拟 Test Pi 数量", "シミュレーションTest Pi数量"],
    ["Durasi", "Duration", "期限", "期間"],
    ["7 hari · estimasi 1 poin/hari per Test Pi", "7 days · est. 1 point/day per Test Pi", "7 天 · 每 Test Pi 每天约 1 积分", "7日 · Test Piあたり1日約1ポイント"],
    ["30 hari · estimasi 1,5 poin/hari per Test Pi", "30 days · est. 1.5 points/day per Test Pi", "30 天 · 每 Test Pi 每天约 1.5 积分", "30日 · Test Piあたり1日約1.5ポイント"],
    ["90 hari · estimasi 2 poin/hari per Test Pi", "90 days · est. 2 points/day per Test Pi", "90 天 · 每 Test Pi 每天约 2 积分", "90日 · Test Piあたり1日約2ポイント"],
    ["Lepas stake simulasi", "Release simulated stake", "释放模拟质押", "シミュレーションステークを解除"],
    ["Deposit & withdraw simulasi", "Simulated deposit & withdraw", "模拟存入与提取", "シミュレーション入出金"],
    ["Hanya simulasi lokal — tidak ada alamat deposit asli, jangan kirim aset atau uang ke mana pun dari panel ini.", "Local simulation only — there is no real deposit address; do not send assets or money anywhere from this panel.", "仅本地模拟——没有真实存款地址，请勿从此面板向任何地方发送资产或资金。", "ローカルシミュレーションのみです。実際の入金アドレスはなく、このパネルから資産やお金を送らないでください。"],
    ["Aset simulasi", "Simulated asset", "模拟资产", "シミュレーション資産"],
    ["Deposit simulasi", "Simulated deposit", "模拟存入", "シミュレーション入金"],
    ["Withdraw simulasi", "Simulated withdraw", "模拟提取", "シミュレーション出金"],
    ["Riwayat transaksi & aktivitas simulasi lokal", "Local simulated transaction & activity history", "本地模拟交易与活动记录", "ローカルシミュレーション取引・活動履歴"],
    ["Reset simulasi", "Reset simulation", "重置模拟", "シミュレーションをリセット"],
    ["AgentPay Wallet (Edisi Pi) — Staging/Testnet, simulasi dan hiburan.", "AgentPay Wallet (Pi Edition) — Staging/Testnet, simulation and entertainment.", "AgentPay Wallet（Pi 版）— Staging/测试网，模拟与娱乐。", "AgentPay Wallet（Pi版）— Staging／テストネット、シミュレーションと娯楽。"],
    ["Beranda", "Home", "首页", "ホーム"],
    ["Pasar", "Market", "市场", "市場"],
    ["Trading", "Trading", "交易", "取引"],
    ["Pay", "Pay", "支付", "支払い"],
    ["Dompet", "Wallet", "钱包", "ウォレット"],
    ["Test Pi (simulasi)", "Test Pi (simulation)", "Test Pi（模拟）", "Test Pi（シミュレーション）"],
    ["USDT (simulasi)", "USDT (simulation)", "USDT（模拟）", "USDT（シミュレーション）"],
    ["Bitcoin BTC (simulasi)", "Bitcoin BTC (simulation)", "Bitcoin BTC（模拟）", "Bitcoin BTC（シミュレーション）"],
    ["Ethereum ETH (simulasi)", "Ethereum ETH (simulation)", "Ethereum ETH（模拟）", "Ethereum ETH（シミュレーション）"],
    ["SIM (token simulasi)", "SIM (simulated token)", "SIM（模拟代币）", "SIM（シミュレーショントークン）"],
    ["USDT / Test Pi (simulasi)", "USDT / Test Pi (simulation)", "USDT / Test Pi（模拟）", "USDT / Test Pi（シミュレーション）"],
    ["Bitcoin BTC / Test Pi (simulasi)", "Bitcoin BTC / Test Pi (simulation)", "Bitcoin BTC / Test Pi（模拟）", "Bitcoin BTC / Test Pi（シミュレーション）"],
    ["Ethereum ETH / Test Pi (simulasi)", "Ethereum ETH / Test Pi (simulation)", "Ethereum ETH / Test Pi（模拟）", "Ethereum ETH / Test Pi（シミュレーション）"],
    ["SIM / Test Pi (simulasi)", "SIM / Test Pi (simulation)", "SIM / Test Pi（模拟）", "SIM / Test Pi（シミュレーション）"],
    ["Bahasa", "Language", "语言", "言語"],
    // Dynamic fragments
    ["Meminta persetujuan Pi…", "Requesting Pi approval…", "正在请求 Pi 批准…", "Piの承認をリクエスト中…"],
    ["Pi SDK tidak tersedia. Buka melalui Pi Browser.", "Pi SDK unavailable. Open via Pi Browser.", "Pi SDK 不可用。请通过 Pi Browser 打开。", "Pi SDKを利用できません。Pi Browserで開いてください。"],
    ["Pi SDK tidak tersedia. Buka halaman ini di Pi Browser.", "Pi SDK unavailable. Open this page in Pi Browser.", "Pi SDK 不可用。在 Pi Browser 中打开此页。", "Pi SDKを利用できません。このページをPi Browserで開いてください。"],
    ["Watchlist simulasi kosong. Tekan bintang pada aset untuk menambah favorit.", "Simulated watchlist is empty. Tap the star on an asset to add a favorite.", "模拟自选为空。点击资产上的星标添加收藏。", "シミュレーションのウォッチリストは空です。資産の星を押して追加してください。"],
    ["Tidak ada order limit simulasi terbuka.", "No open simulated limit orders.", "没有未成交的模拟限价单。", "未約定のシミュレーション指値注文はありません。"],
    ["Batalkan", "Cancel", "取消", "キャンセル"],
    ["Pilih dua aset simulasi berbeda dan masukkan jumlah.", "Choose two different simulated assets and enter an amount.", "选择两种不同的模拟资产并输入数量。", "異なるシミュレーション資産を2つ選び、数量を入力してください。"],
    ["Masukkan nominal beli simulasi.", "Enter a simulated buy amount.", "输入模拟购买金额。", "シミュレーション購入額を入力してください。"],
    ["Masukkan jumlah order simulasi.", "Enter a simulated order amount.", "输入模拟订单数量。", "シミュレーション注文数量を入力してください。"],
    ["Masukkan jumlah stake simulasi.", "Enter a simulated stake amount.", "输入模拟质押数量。", "シミュレーションステーク数量を入力してください。"],
    ["Masukkan jumlah simulasi yang valid.", "Enter a valid simulated amount.", "输入有效的模拟数量。", "有効なシミュレーション数量を入力してください。"],
    ["Harga contoh simulasi", "Example simulated price", "模拟示例价格", "シミュレーション例示価格"],
    ["24 jam simulasi", "24h simulation", "24 小时模拟", "24時間シミュレーション"],
    ["bukan harga pasar", "not a market price", "不是市场价格", "市場価格ではありません"],
    ["Estimasi terima", "Estimated receive", "预估收到", "受取見込み"],
    ["setelah biaya 0,3%", "after 0.3% fee", "扣除 0.3% 费用后", "手数料0.3%控除後"],
    ["Kurs contoh simulasi 1 Test Pi =", "Example simulated rate 1 Test Pi =", "模拟示例汇率 1 Test Pi =", "シミュレーション例示レート 1 Test Pi ="],
    ["Bukan pembayaran asli.", "Not a real payment.", "不是真实支付。", "実際の支払いではありません。"],
    ["nilai sekitar", "value about", "价值约", "価値は約"],
    ["pada harga limit", "at limit price", "限价", "指値価格"],
    ["pada harga contoh simulasi", "at example simulated price", "模拟示例价格", "シミュレーション例示価格"],
    ["Bukan pasar asli.", "Not a real market.", "不是真实市场。", "実際の市場ではありません。"],
    ["Estimasi", "Estimated", "预估", "推定"],
    ["poin simulasi untuk", "simulated points for", "模拟积分，期限", "シミュレーションポイント、期間"],
    ["hari. Poin tidak dijanjikan bisa ditukar Pi.", "days. Points are not promised to be convertible to Pi.", "天。不承诺积分可兑换 Pi。", "日。ポイントのPi交換は約束されません。"],
    ["selesai lokal. Bukan dana asli.", "completed locally. Not real funds.", "已在本地完成。不是真实资金。", "ローカルで完了しました。実際の資金ではありません。"],
    ["contoh", "example", "示例", "例"],
    ["simulasi", "simulation", "模拟", "シミュレーション"],
  ];
  const map = new Map(ROWS.map((r) => [r[0], r]));
  const phrases = [...ROWS].sort((a, b) => b[0].length - a[0].length);
  let lang = localStorage.getItem(KEY);
  if (!LANGS.includes(lang)) lang = "id";
  const originals = new WeakMap();

  function translateText(text) {
    if (lang === "id") return text;
    const idx = LANGS.indexOf(lang);
    const trimmed = text.trim();
    if (!trimmed) return text;
    if (map.has(trimmed)) return text.replace(trimmed, map.get(trimmed)[idx]);
    let out = text;
    for (const row of phrases) {
      if (row[0].length >= 4 && out.includes(row[0])) out = out.split(row[0]).join(row[idx]);
    }
    return out;
  }
  let observer;
  function apply() {
    if (observer) observer.disconnect();
    document.documentElement.lang = lang === "zh" ? "zh-CN" : lang;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (!originals.has(node)) originals.set(node, node.nodeValue);
      const orig = originals.get(node);
      // Dynamic nodes change in Indonesian; if current differs from last
      // translated output, treat current as new original when it has ID words.
      const next = translateText(orig);
      if (node.nodeValue !== next) node.nodeValue = next;
    }
    document.querySelectorAll("[placeholder],[aria-label]").forEach((el) => {
      for (const attr of ["placeholder", "aria-label"]) {
        if (!el.hasAttribute(attr)) continue;
        const store = "i18nOrig" + attr;
        if (!el.dataset[store]) el.dataset[store] = el.getAttribute(attr);
        el.setAttribute(attr, translateText(el.dataset[store]));
      }
    });
    const sel = document.querySelector("#lang-select");
    if (sel) sel.value = lang;
    if (observer) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  // Dynamic content is generated in Indonesian after language switch:
  // capture fresh Indonesian text before translating it.
  function refreshDynamic() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const orig = originals.get(node);
      if (orig !== undefined && node.nodeValue !== translateText(orig) && node.nodeValue !== orig) {
        // app.js wrote new Indonesian text over our translation
        originals.set(node, node.nodeValue);
      }
    }
    apply();
  }
  let timer = null;
  observer = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(refreshDynamic, 30);
  });

  const topbar = document.querySelector(".topbar");
  const login = document.querySelector("#login");
  const select = document.createElement("select");
  select.id = "lang-select";
  select.setAttribute("aria-label", "Bahasa / Language");
  select.innerHTML = '<option value="id">ID</option><option value="en">EN</option><option value="zh">中文</option><option value="ja">日本語</option>';
  select.value = lang;
  select.addEventListener("change", () => {
    lang = select.value;
    localStorage.setItem(KEY, lang);
    apply();
  });
  if (topbar && login) topbar.insertBefore(select, login);
  window.AgentPayI18n = { apply, get lang() { return lang; } };
  apply();
})();
