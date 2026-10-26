const API = "https://api.coingecko.com/api/v3";
let allCoins = [];
let watchlist = JSON.parse(
    localStorage.getItem("cryptolive_watchlist") || "[]",
);
let showWatchlist = false;
let activeSort = "rank";
let prevPrices = {};
let countdown = 60;
let timerInterval = null;

const fmt = {
    usd: (v) =>
        v >= 1e9
            ? `$${(v / 1e9).toFixed(2)}B`
            : v >= 1e6
                ? `$${(v / 1e6).toFixed(1)}M`
                : `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    price: (v) => {
        if (v >= 1)
            return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        if (v >= 0.01) return `$${v.toFixed(4)}`;
        return `$${v.toFixed(8)}`;
    },
    pct: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`,
};

async function fetchCoins() {
    try {
        const res = await fetch(
            `${API}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=30&page=1&sparkline=true&price_change_percentage=24h`,
        );
        if (!res.ok) throw new Error("API error");
        const data = await res.json();
        prevPrices = {};
        allCoins.forEach((c) => (prevPrices[c.id] = c.current_price));
        allCoins = data;
        render();
        updateStats();
    } catch (e) {
        document.getElementById("table-body").innerHTML =
            `<tr><td colspan="8"><div class="error-box">⚠ Could not load data. Check your connection or try again.<br><small>${e.message}</small></div></td></tr>`;
    }
}

function updateStats() {
    const coins = allCoins;
    const totalMcap = coins.reduce((s, c) => s + (c.market_cap || 0), 0);
    const totalVol = coins.reduce((s, c) => s + (c.total_volume || 0), 0);
    const btc = coins.find((c) => c.id === "bitcoin");
    const btcDom = btc
        ? ((btc.market_cap / totalMcap) * 100).toFixed(1) + "%"
        : "—";
    const gainer = [...coins].sort(
        (a, b) =>
            (b.price_change_percentage_24h || 0) -
            (a.price_change_percentage_24h || 0),
    )[0];

    document.getElementById("stat-mcap").textContent = fmt.usd(totalMcap);
    document.getElementById("stat-vol").textContent = fmt.usd(totalVol);
    document.getElementById("stat-btc").textContent = btcDom;
    if (gainer) {
        document.getElementById("stat-gainer").textContent = fmt.pct(
            gainer.price_change_percentage_24h,
        );
        document.getElementById("stat-gainer-name").textContent = gainer.name;
    }
}

function drawSparkline(canvas, prices, change) {
    if (!prices || prices.length < 2) return;
    const dpr = window.devicePixelRatio || 1;
    const W = 100,
        H = 36;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const range = max - min || 1;
    const xStep = W / (prices.length - 1);
    const pad = 4;
    const color = change >= 0 ? "#00e5a0" : "#ff4d6d";
    ctx.beginPath();
    prices.forEach((p, i) => {
        const x = i * xStep;
        const y = pad + (1 - (p - min) / range) * (H - pad * 2);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineJoin = "round";
    ctx.stroke();
    // Fill
    ctx.lineTo((prices.length - 1) * xStep, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, color + "33");
    grad.addColorStop(1, color + "00");
    ctx.fillStyle = grad;
    ctx.fill();
}

function getFiltered() {
    let coins = [...allCoins];
    const q = document
        .getElementById("search-input")
        .value.trim()
        .toLowerCase();
    if (showWatchlist)
        coins = coins.filter((c) => watchlist.includes(c.id));
    if (q)
        coins = coins.filter(
            (c) =>
                c.name.toLowerCase().includes(q) ||
                c.symbol.toLowerCase().includes(q),
        );
    if (activeSort === "price")
        coins.sort((a, b) => b.current_price - a.current_price);
    if (activeSort === "change")
        coins.sort(
            (a, b) =>
                (b.price_change_percentage_24h || 0) -
                (a.price_change_percentage_24h || 0),
        );
    if (activeSort === "mcap")
        coins.sort((a, b) => (b.market_cap || 0) - (a.market_cap || 0));
    return coins;
}

function render() {
    const coins = getFiltered();
    const tbody = document.getElementById("table-body");
    if (coins.length === 0) {
        tbody.innerHTML = `<tr class="empty-row"><td colspan="8">No coins found.</td></tr>`;
        return;
    }
    tbody.innerHTML = "";
    coins.forEach((coin, idx) => {
        const chg = coin.price_change_percentage_24h || 0;
        const isUp = chg >= 0;
        const isWatched = watchlist.includes(coin.id);
        const prev = prevPrices[coin.id];
        let priceClass = "";
        if (prev && coin.current_price > prev) priceClass = "flash-green";
        if (prev && coin.current_price < prev) priceClass = "flash-red";

        const tr = document.createElement("tr");
        tr.innerHTML = `
        <td class="rank">${coin.market_cap_rank || idx + 1}</td>
        <td>
          <div class="coin-info">
            <img class="coin-img" src="${coin.image}" alt="${coin.name}" loading="lazy" onerror="this.style.display='none'"/>
            <div>
              <div class="coin-name">${coin.name}</div>
              <div class="coin-symbol">${coin.symbol.toUpperCase()}</div>
            </div>
          </div>
        </td>
        <td><span class="price ${priceClass}">${fmt.price(coin.current_price)}</span></td>
        <td><span class="change ${isUp ? "up" : "down"}">${fmt.pct(chg)}</span></td>
        <td class="market-cap">${fmt.usd(coin.market_cap || 0)}</td>
        <td class="vol">${fmt.usd(coin.total_volume || 0)}</td>
        <td class="spark-cell"><canvas class="spark" data-id="${coin.id}"></canvas></td>
        <td>
          <button class="star-btn ${isWatched ? "active" : ""}" data-id="${coin.id}" title="Add to watchlist">★</button>
        </td>
      `;
        tbody.appendChild(tr);

        // Draw sparkline
        const canvas = tr.querySelector("canvas.spark");
        if (coin.sparkline_in_7d && coin.sparkline_in_7d.price) {
            drawSparkline(canvas, coin.sparkline_in_7d.price, chg);
        }
    });

    // Watchlist buttons
    tbody.querySelectorAll(".star-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const id = btn.dataset.id;
            if (watchlist.includes(id))
                watchlist = watchlist.filter((x) => x !== id);
            else watchlist.push(id);
            localStorage.setItem(
                "cryptolive_watchlist",
                JSON.stringify(watchlist),
            );
            btn.classList.toggle("active");
            if (showWatchlist) render();
        });
    });
}

// Sort buttons
document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        document
            .querySelectorAll(".filter-btn")
            .forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeSort = btn.dataset.sort;
        render();
    });
});

// Search
document.getElementById("search-input").addEventListener("input", render);

// Watchlist toggle
const wBtn = document.getElementById("watchlist-btn");
wBtn.addEventListener("click", () => {
    showWatchlist = !showWatchlist;
    wBtn.classList.toggle("active", showWatchlist);
    render();
});

// Auto-refresh countdown
function startCountdown() {
    countdown = 60;
    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
        countdown--;
        const el = document.getElementById("refresh-timer");
        if (countdown <= 0) {
            el.textContent = "Refreshing...";
            clearInterval(timerInterval);
            fetchCoins().then(() => startCountdown());
        } else {
            el.textContent = `Next update in ${countdown}s`;
        }
    }, 1000);
}

// Init
fetchCoins().then(startCountdown);