const STORAGE_KEY = "rememberWishApp.private.v1";

const recommendations = [
  { emoji: "🌊", name: "沖縄旅行", target: 120000, memo: "海を見ながら、何もしない日を作る。" },
  { emoji: "🏕", name: "キャンプ", target: 45000, memo: "焚き火の前でゆっくりする。" },
  { emoji: "♨", name: "高級旅館", target: 90000, memo: "いいお湯と、いい朝ごはん。" },
  { emoji: "🚐", name: "キャンピングカー", target: 300000, memo: "好きな場所で朝を迎える。" },
  { emoji: "🐟", name: "壱岐旅行", target: 80000, memo: "透明な海とおいしい魚。" }
];

const categories = ["Amazon", "スタバ", "コンビニ", "ガチャ", "服", "外食", "その他"];
const app = document.querySelector("#app");
const modal = document.querySelector("#modal");
const modalContent = document.querySelector("#modalContent");

let state = loadState();
let currentView = "home";
let archiveTab = "sleeping";
fillFocusSlots();
saveState();

function uid() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value) {
  if (!value) return "-";
  const date = new Date(`${value}T00:00:00`);
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

function shortDate() {
  const date = new Date();
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function yen(value) {
  return `${Math.round(value).toLocaleString("ja-JP")}円`;
}

function pct(wish) {
  if (!wish.target) return 0;
  return Math.min(999, Math.floor((wish.current / wish.target) * 100));
}

function averageStep() {
  const records = state.records.slice(-8);
  if (!records.length) return 1200;
  return Math.max(1, records.reduce((sum, item) => sum + item.amount, 0) / records.length);
}

function remaining(wish) {
  return Math.max(0, wish.target - wish.current);
}

function stepsLeft(wish) {
  if (remaining(wish) <= 0) return 0;
  return Math.max(1, Math.ceil(remaining(wish) / averageStep()));
}

function stepsLeftByAmount(wish, amount) {
  if (remaining(wish) <= 0) return 0;
  return Math.max(1, Math.ceil(remaining(wish) / Math.max(1, amount)));
}

function activeWishes() {
  return state.wishes.filter((wish) => wish.status === "active");
}

function focusWishes() {
  const active = activeWishes();
  return state.focusIds.map((id) => active.find((wish) => wish.id === id)).filter(Boolean).slice(0, 3);
}

function recordsForWish(wishId) {
  const wish = state.wishes.find((item) => item.id === wishId) || state.completed.find((item) => item.id === wishId);
  const records = state.records.filter((record) => record.wishSnapshots.some((item) => item.id === wishId));
  if (!wish || !wish.resetAfterRecordId) return records;
  const resetIndex = records.findIndex((record) => record.id === wish.resetAfterRecordId);
  return resetIndex >= 0 ? records.slice(resetIndex + 1) : [];
}

function fillFocusSlots() {
  const active = activeWishes();
  state.focusIds = state.focusIds.filter((id) => active.some((wish) => wish.id === id)).slice(0, 3);
  active.forEach((wish) => {
    if (state.focusIds.length < 3 && !state.focusIds.includes(wish.id)) {
      state.focusIds.push(wish.id);
    }
  });
}

function allCategories() {
  const fromRecords = state.records
    .filter((record) => record.type === "missed" && record.category)
    .map((record) => record.category);
  return [...new Set([...(state.categories || []), ...categories, ...fromRecords])];
}

function ensureStateShape(nextState) {
  return {
    ...nextState,
    categories: allUnique([...(nextState.categories || []), ...categories, ...((nextState.records || []).filter((record) => record.type === "missed").map((record) => record.category))])
  };
}

function allUnique(items) {
  return [...new Set(items.filter(Boolean).map((item) => String(item).trim()).filter(Boolean))];
}

function loadState() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      return ensureStateShape(JSON.parse(saved));
    } catch (error) {
      localStorage.removeItem(STORAGE_KEY);
    }
  }

  const wishes = [
    { id: uid(), emoji: "🏰", name: "ミラコスタ", target: 500000, current: 0, memo: "あのホテルで朝を迎える。", status: "active", createdAt: todayISO() },
    { id: uid(), emoji: "💍", name: "婚約指輪", target: 600000, current: 0, memo: "ちゃんと選んで渡したいもの。", status: "active", createdAt: todayISO() },
    { id: uid(), emoji: "🥩", name: "ジャパンビーフセンター", target: 10000, current: 0, memo: "うまい肉を食べに行く。", status: "active", createdAt: todayISO() },
    { id: uid(), emoji: "💆", name: "高級マッサージ", target: 50000, current: 0, memo: "身体をちゃんと休ませる。", status: "active", createdAt: todayISO() }
  ];

  return {
    wishes,
    focusIds: wishes.slice(0, 3).map((wish) => wish.id),
    records: [],
    categories,
    completed: []
  };
}

function makeSeedRecord(type, category, amount, memo, date, wishes, beforeValues) {
  return {
    id: uid(),
    type,
    category,
    amount,
    memo,
    date,
    wishSnapshots: wishes.map((wish, index) => ({
      id: wish.id,
      before: beforeValues[index],
      after: beforeValues[index] + amount
    }))
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function render() {
  document.querySelectorAll(".nav-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === currentView);
  });

  const views = {
    home: renderHome,
    wishes: renderWishes,
    ranking: renderRanking,
    archive: renderArchive
  };

  app.innerHTML = views[currentView]();
}

function renderHome() {
  const focus = focusWishes();
  const latest = [...state.records].reverse().find((record) => record.type === "missed");
  return `
    <header class="app-header">
      <div>
        <p class="screen-date">${shortDate()}</p>
      </div>
      <button class="header-add" data-open-wish-form aria-label="欲しいものを追加">＋</button>
    </header>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">TOPに上げたもの</h2>
        <span class="subtle">3つまで</span>
      </div>
      ${focus.length ? `<div class="home-stack">${focus.map(homeWishCard).join("")}</div>` : `<div class="empty">TOPには3つまで上げられます。</div>`}
    </section>

    <section class="replace-dock" aria-label="置き換えを記録">
      <div>
        <strong>ちょっと欲しいものを残す</strong>
        <span>思い出せた時だけでいい</span>
      </div>
      <button class="dock-button" data-open-record="missed">残す</button>
    </section>

    <section class="section">
      <div class="section-head">
        <h2 class="section-title">最近の一歩</h2>
      </div>
      ${latest ? recordRow(latest) : `<div class="empty">まだ記録はありません。</div>`}
    </section>

    <section class="section recommendations-section">
      <div class="section-head">
        <h2 class="section-title">候補を追加</h2>
        <span class="subtle">あとで消せます</span>
      </div>
      <div class="recommend-row">
        ${recommendations.map((item, index) => `
          <button class="recommend" data-add-recommend="${index}">
            <span>${item.emoji}</span><span>${item.name}</span>
          </button>
        `).join("")}
      </div>
    </section>
  `;
}

function homeWishCard(wish) {
  const percent = pct(wish);
  return `
    <article class="home-wish" data-open-detail="${wish.id}">
      <div class="home-wish-main">
        <div class="wish-name"><span class="emoji">${wish.emoji}</span><span>${escapeHtml(wish.name)}</span></div>
        <div class="home-percent">${percent}%</div>
      </div>
      <div class="progress slim" style="--value:${Math.min(100, percent)}%"><span></span></div>
      <div class="home-wish-sub">
        <span>${yen(wish.current)} / ${yen(wish.target)}</span>
        <span>あと${yen(remaining(wish))}</span>
      </div>
    </article>
  `;
}

function wishCard(wish) {
  const percent = pct(wish);
  return `
    <article class="card wish-card" data-open-detail="${wish.id}">
      <div class="wish-top">
        <div class="wish-name"><span class="emoji">${wish.emoji}</span><span>${escapeHtml(wish.name)}</span></div>
        <div class="percent">${percent}%</div>
      </div>
      <div class="progress" style="--value:${Math.min(100, percent)}%"><span></span></div>
      <div class="money-line">
        <div class="metric"><small>現在</small><strong>${yen(wish.current)}</strong></div>
        <div class="metric"><small>目標</small><strong>${yen(wish.target)}</strong></div>
        <div class="metric"><small>残り</small><strong>${yen(remaining(wish))}</strong></div>
        <div class="metric"><small>目安</small><strong>あと${stepsLeft(wish)}回</strong></div>
      </div>
    </article>
  `;
}

function renderWishes() {
  const active = activeWishes();
  return `
    <header class="app-header compact">
      <div>
        <p class="screen-date">未来</p>
        <h1>欲しかったもの</h1>
      </div>
      <button class="header-add" data-open-wish-form aria-label="欲しいものを追加">＋</button>
    </header>
    <section class="section">
      <div class="section-head">
        <h2 class="section-title">育てているもの</h2>
        <span class="subtle">${active.length}件</span>
      </div>
      <p class="subtle">TOPに出ていないものも、置き換えで一緒に育ちます。</p>
      ${active.length ? `<div class="future-list">${active.map(wishListItem).join("")}</div>` : `<div class="empty">まだ欲しいものがありません。</div>`}
    </section>
  `;
}

function wishListItem(wish) {
  const isFocus = state.focusIds.includes(wish.id);
  return `
    <article class="future-item" data-open-detail="${wish.id}">
      <div class="future-row">
        <div class="future-name"><span>${wish.emoji}</span><strong>${escapeHtml(wish.name)}</strong>${isFocus ? `<small>TOP</small>` : ""}</div>
        <div class="future-percent">${pct(wish)}%</div>
      </div>
      <div class="progress micro" style="--value:${Math.min(100, pct(wish))}%"><span></span></div>
      <div class="future-money">
        <span>${yen(wish.current)} / ${yen(wish.target)}</span>
        <span>あと${yen(remaining(wish))}</span>
      </div>
    </article>
  `;
}

function renderRanking() {
  const special = activeWishes()
    .map((wish) => ({ ...wish, focused: state.focusIds.includes(wish.id) }))
    .sort((a, b) => Number(b.focused) - Number(a.focused) || pct(b) - pct(a))
    .slice(0, 5);

  return `
    <header class="app-header compact">
      <div>
        <p class="screen-date">記録</p>
        <h1>置き換えたもの</h1>
      </div>
    </header>
    <section class="section action-strip">
      <button class="primary-action" data-open-record="missed">置き換えを残す</button>
    </section>
    <section class="section">
      <h2 class="section-title">履歴</h2>
      ${state.records.length ? `<div class="list">${state.records.slice().reverse().map(recordRow).join("")}</div>` : `<div class="empty">まだ記録はありません。</div>`}
    </section>
    <section class="section">
      <h2 class="section-title">特に欲しい未来</h2>
      <div class="list">
        ${special.map((wish) => `
          <article class="list-item">
            <div class="list-main">
              <div class="list-title"><span>${wish.focused ? "♡" : ""}</span>${wish.emoji} ${escapeHtml(wish.name)}</div>
              <strong>${pct(wish)}%</strong>
            </div>
            <div class="list-note">${yen(wish.current)} / ${yen(wish.target)}　あと${yen(remaining(wish))}</div>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function recordRow(record) {
  return `
    <article class="list-item record-item">
      <div class="list-main">
        <div class="list-title">${record.type === "future" ? "直接使った記録" : record.category}</div>
        <strong>${yen(record.amount)}</strong>
      </div>
      <div class="list-note">
        ${formatDate(record.date)} ${record.type === "future" ? "/ 本当に欲しいものへ使った" : "/ 本当に欲しいものへ置き換え"}${record.memo ? `<br>${escapeHtml(record.memo)}` : ""}
      </div>
    </article>
  `;
}

function renderArchive() {
  const sleeping = state.wishes.filter((wish) => wish.status === "sleeping");
  return `
    <header class="app-header compact">
      <div>
        <p class="screen-date">保管</p>
        <h1>しまってある未来</h1>
      </div>
    </header>
    <section class="section">
      <div class="tabs">
        <button class="tab ${archiveTab === "sleeping" ? "active" : ""}" data-archive-tab="sleeping">おやすみ</button>
        <button class="tab ${archiveTab === "completed" ? "active" : ""}" data-archive-tab="completed">達成した未来</button>
      </div>
      ${archiveTab === "sleeping" ? renderSleeping(sleeping) : renderCompleted()}
    </section>
  `;
}

function renderSleeping(items) {
  if (!items.length) return `<div class="empty">おやすみ中のものはありません。</div>`;
  return `<div class="list">${items.map((wish) => `
    <article class="list-item">
      <div class="list-main">
        <div class="list-title"><span>${wish.emoji}</span>${escapeHtml(wish.name)}</div>
        <strong>${pct(wish)}%</strong>
      </div>
      <div class="button-row">
        <button class="pill" data-restore="${wish.id}">復活</button>
      </div>
    </article>
  `).join("")}</div>`;
}

function renderCompleted() {
  if (!state.completed.length) return `<div class="empty">達成した未来は、ここに残ります。</div>`;
  return `<div class="list">${state.completed.map((wish) => `
    <article class="list-item achievement">
      <div class="list-main">
        <div class="list-title"><span>${wish.emoji}</span>${escapeHtml(wish.name)}</div>
        <strong>${formatDate(wish.completedAt)}</strong>
      </div>
      <div class="list-note">
        未来を選んだ回数 ${wish.choiceCount}回<br>
        育てた日数 ${wish.daysGrown}日<br>
        最初の一歩 ${wish.firstStep || "-"} / 最後の一歩 ${wish.lastStep || "-"}
      </div>
    </article>
  `).join("")}</div>`;
}

function openWishForm(prefill = {}, editId = "") {
  const isEdit = Boolean(editId);
  modalContent.innerHTML = `
    <h2 id="modalTitle" class="modal-title">${isEdit ? "欲しいものを編集" : "欲しいものを登録"}</h2>
    <form class="form" id="wishForm" data-edit-id="${editId}">
      <div class="field"><label>絵文字</label><input name="emoji" maxlength="4" value="${prefill.emoji || "🌿"}"></div>
      <div class="field"><label>名前</label><input name="name" required value="${escapeAttr(prefill.name || "")}" placeholder="ミラコスタ"></div>
      <div class="field"><label>目標金額</label><input name="target" required inputmode="numeric" type="number" min="1" value="${prefill.target || ""}" placeholder="50000"></div>
      <div class="field"><label>メモ</label><textarea name="memo" placeholder="なぜ欲しかったんだっけ？">${escapeHtml(prefill.memo || "")}</textarea></div>
      <button class="primary-action" type="submit">${isEdit ? "保存する" : "育てはじめる"}</button>
    </form>
  `;
  showModal();
}

function openRecordForm(type) {
  const categoryOptions = allCategories();
  modalContent.innerHTML = `
    <h2 id="modalTitle" class="modal-title">置き換えを残す</h2>
    <p class="subtle">買わなかった記録ではなく、本当に欲しいものを思い出した記録です。</p>
    <form class="form" id="recordForm" data-type="missed">
      <div class="field">
        <label>ちょっと欲しいもの</label>
        <select name="categorySelect">
          ${categoryOptions.map((category) => `<option value="${escapeAttr(category)}">${escapeHtml(category)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label>新しく書く 任意</label>
        <input name="categoryCustom" placeholder="例: ユニクロ、ゲーム課金">
      </div>
      <div class="field"><label>金額</label><input name="amount" required inputmode="numeric" type="number" min="1" placeholder="4000"></div>
      <div class="field"><label>きっかけメモ 任意</label><textarea name="memo" placeholder="何を思い出せた？"></textarea></div>
      <button class="primary-action" type="submit">本当に欲しいものへ</button>
    </form>
  `;
  showModal();
}

function openDetail(id) {
  const wish = state.wishes.find((item) => item.id === id) || state.completed.find((item) => item.id === id);
  if (!wish) return;
  const records = recordsForWish(id);
  const first = records[0];
  const recent = records[records.length - 1];
  const completed = wish.status === "completed";

  modalContent.innerHTML = `
    <h2 id="modalTitle" class="modal-title">${wish.emoji} ${escapeHtml(wish.name)}</h2>
    ${completed ? `
      <div class="result">
        <div class="result-icon">🎉</div>
        <h3>達成！</h3>
      </div>
      <div class="meta-grid">
        <div class="metric"><small>達成日</small><strong>${formatDate(wish.completedAt)}</strong></div>
        <div class="metric"><small>積み上げた金額</small><strong>${yen(wish.stackedAmount || wish.current)}</strong></div>
        <div class="metric"><small>育てた日数</small><strong>${wish.daysGrown || 1}日</strong></div>
        <div class="metric"><small>未来を選んだ回数</small><strong>${wish.choiceCount || records.length}回</strong></div>
      </div>
    ` : wishCard(wish)}
    <div class="meta-grid">
      <div class="metric"><small>未来を選んだ回数</small><strong>${records.length || wish.choiceCount || 0}回</strong></div>
      <div class="metric"><small>あと何回</small><strong>あと${stepsLeft(wish)}回</strong></div>
      <div class="metric"><small>最初の一歩</small><strong>${recordLabel(first)}</strong></div>
      <div class="metric"><small>最近の一歩</small><strong>${recordLabel(recent)}</strong></div>
    </div>
    <h3>履歴</h3>
    ${records.length ? `<div class="list">${records.slice().reverse().map((record) => `
      <article class="list-item">
        <div class="list-main">
          <div class="list-title">${record.type === "future" ? "直接使った記録" : "置き換えを残した"}</div>
          <strong>${yen(record.amount)}</strong>
        </div>
        <div class="list-note">${formatDate(record.date)} / ${record.category || "未来"} ${record.memo ? `/ ${escapeHtml(record.memo)}` : ""}</div>
      </article>
    `).join("")}</div>` : `<div class="empty">まだ一歩はありません。</div>`}
    ${completed ? "" : `
      <div class="button-row">
        <button class="pill ${state.focusIds.includes(wish.id) ? "active" : ""}" data-toggle-focus="${wish.id}">${state.focusIds.includes(wish.id) ? "TOPから外す" : "TOPに上げる"}</button>
        <button class="ghost-action" data-edit-wish="${wish.id}">目標を編集</button>
        <button class="danger-action" data-sleep="${wish.id}">おやすみ</button>
      </div>
    `}
  `;
  showModal();
}

function recordLabel(record) {
  if (!record) return "-";
  return `${formatDate(record.date)} ${record.category || "未来"} ${yen(record.amount)}`;
}

function submitWish(form) {
  const editId = form.dataset.editId;
  const existing = editId ? state.wishes.find((item) => item.id === editId) : null;
  if (existing) {
    existing.emoji = form.emoji.value.trim() || "🌿";
    existing.name = form.name.value.trim();
    existing.target = Number(form.target.value);
    existing.memo = form.memo.value.trim();
    if (!existing.name || existing.target <= 0) return;
    if (existing.current >= existing.target) {
      completeReachedWishes("", [existing.id]);
    } else {
      fillFocusSlots();
    }
    saveState();
    closeModal();
    render();
    return;
  }

  const wish = {
    id: uid(),
    emoji: form.emoji.value.trim() || "🌿",
    name: form.name.value.trim(),
    target: Number(form.target.value),
    current: 0,
    memo: form.memo.value.trim(),
    status: "active",
    createdAt: todayISO()
  };
  if (!wish.name || wish.target <= 0) return;
  state.wishes.push(wish);
  fillFocusSlots();
  saveState();
  closeModal();
  currentView = "wishes";
  render();
}

function submitRecord(form) {
  const type = form.dataset.type;
  const amount = Number(form.amount.value);
  if (amount <= 0) return;
  const category = form.categoryCustom.value.trim() || form.categorySelect.value.trim();
  if (!category) return;

  const snapshots = [];
  state.wishes.filter((wish) => wish.status === "active").forEach((wish) => {
    const before = wish.current;
    wish.current += amount;
    snapshots.push({ id: wish.id, before, after: wish.current });
  });

  const record = {
    id: uid(),
    type,
    category,
    amount,
    memo: form.memo.value.trim(),
    date: todayISO(),
    wishSnapshots: snapshots
  };
  state.records.push(record);
  if (type === "missed") {
    state.categories = allUnique([...(state.categories || []), record.category]);
  }

  const reached = reachedWishes();
  if (reached.length > 1) {
    saveState();
    showCompletionChoice(record, reached);
    render();
    return;
  }

  const completedNow = completeReachedWishes(record.id, reached.map((wish) => wish.id));
  saveState();
  showResult(record, completedNow);
  render();
}

function reachedWishes() {
  return state.wishes.filter((wish) => wish.status === "active" && wish.current >= wish.target);
}

function completeReachedWishes(triggerRecordId = "", selectedIds = null) {
  const reached = reachedWishes().filter((wish) => !selectedIds || selectedIds.includes(wish.id));
  const completedNow = [];
  const resetMarker = triggerRecordId || `manual-reset-${uid()}`;
  if (!reached.length) {
    fillFocusSlots();
    return completedNow;
  }

  reached.forEach((wish) => {
    const records = recordsForWish(wish.id);
    const first = records[0];
    const last = records[records.length - 1];
    const created = new Date(`${wish.createdAt}T00:00:00`);
    const completedAt = todayISO();
    const done = new Date(`${completedAt}T00:00:00`);
    const completedWish = {
      ...wish,
      status: "completed",
      completedAt,
      choiceCount: records.length,
      daysGrown: Math.max(1, Math.ceil((done - created) / 86400000) + 1),
      firstStep: recordLabel(first),
      lastStep: recordLabel(last),
      stackedAmount: wish.current,
      completedRecordId: triggerRecordId
    };
    completedNow.push(completedWish);
    state.completed.unshift(completedWish);
  });
  state.wishes = state.wishes.filter((wish) => wish.status !== "active" || wish.current < wish.target);

  state.wishes
    .filter((wish) => wish.status === "active")
    .forEach((wish) => {
      wish.current = 0;
      wish.createdAt = todayISO();
      wish.resetAfterRecordId = resetMarker;
    });

  fillFocusSlots();
  return completedNow;
}

function showCompletionChoice(record, reached) {
  modalContent.innerHTML = `
    <h2 id="modalTitle" class="modal-title">今回達成したもの</h2>
    <p class="subtle">同時に届きそうです。今回叶えたものをひとつ選んでください。</p>
    <div class="choice-list">
      ${reached.map((wish) => `
        <button class="choice-item" data-complete-choice="${wish.id}" data-record-id="${record.id}">
          <span>${wish.emoji}</span>
          <strong>${escapeHtml(wish.name)}</strong>
          <small>${yen(wish.current)} / ${yen(wish.target)}</small>
        </button>
      `).join("")}
    </div>
  `;
  showModal();
}

function chooseCompletion(recordId, wishId) {
  const record = state.records.find((item) => item.id === recordId);
  if (!record) return;
  const completedNow = completeReachedWishes(recordId, [wishId]);
  saveState();
  showResult(record, completedNow);
  render();
}

function showResult(record, completedNow = []) {
  const deltas = record.wishSnapshots.map((snapshot) => {
    const wish = state.wishes.find((item) => item.id === snapshot.id) || state.completed.find((item) => item.id === snapshot.id);
    if (!wish) return "";
    const beforePct = Math.floor((snapshot.before / wish.target) * 100);
    const afterPct = Math.min(999, Math.floor((snapshot.after / wish.target) * 100));
    const fakeWish = { ...wish, current: snapshot.after };
    return `
      <div class="delta">
        <strong>${wish.emoji} ${escapeHtml(wish.name)}</strong>
        <div><span>${beforePct}%</span> <span class="delta-change">→ ${afterPct}%</span></div>
        <div class="subtle">今回くらいなら、あと${stepsLeftByAmount(fakeWish, record.amount)}回</div>
      </div>
    `;
  }).join("");

  modalContent.innerHTML = `
    <div class="result ${completedNow.length ? "celebration-result" : ""}">
      ${completedNow.length ? celebrationPieces() : ""}
      <div class="result-icon">${completedNow.length ? "🎊" : record.type === "future" ? "◎" : "🌱"}</div>
      <div class="result-amount">${yen(record.amount)}分</div>
      <p>${completedNow.length ? "パンパカパーン。達成！" : "本当に欲しかったものを思い出した。"}</p>
      <div class="delta-list">${deltas}</div>
      ${completedNow.length ? `
        <div class="delta-list">
          ${completedNow.map((wish) => `
            <div class="delta">
              <strong>${wish.emoji} ${escapeHtml(wish.name)}</strong>
              <div>達成日 ${formatDate(wish.completedAt)}</div>
              <div class="subtle">未来を選んだ回数 ${wish.choiceCount}回 / 育てた日数 ${wish.daysGrown}日</div>
            </div>
          `).join("")}
        </div>
      ` : ""}
      <h3>今日も一歩。</h3>
      <button class="primary-action" data-close-modal>ホームへ戻る</button>
    </div>
  `;
}

function toggleFocus(id) {
  if (state.focusIds.includes(id)) {
    state.focusIds = state.focusIds.filter((item) => item !== id);
  } else if (state.focusIds.length < 3) {
    state.focusIds.push(id);
  } else {
    modalContent.innerHTML = `
      <div class="result">
        <div class="result-icon">🌿</div>
        <h2 id="modalTitle">TOPに上げられるのは3つまで</h2>
        <p>外しても育ちは続きます。TOPだけ入れ替えられます。</p>
        <button class="primary-action" data-close-modal>わかった</button>
      </div>
    `;
    showModal();
    return;
  }
  saveState();
  render();
}

function celebrationPieces() {
  return `
    <div class="confetti" aria-hidden="true">
      ${Array.from({ length: 18 }, (_, index) => `<span style="--i:${index}"></span>`).join("")}
    </div>
  `;
}

function sleepWish(id) {
  const wish = state.wishes.find((item) => item.id === id);
  if (!wish) return;
  wish.status = "sleeping";
  state.focusIds = state.focusIds.filter((item) => item !== id);
  fillFocusSlots();
  saveState();
  closeModal();
  render();
}

function restoreWish(id) {
  const wish = state.wishes.find((item) => item.id === id);
  if (!wish) return;
  wish.status = "active";
  saveState();
  render();
}

function addRecommendation(index) {
  const item = recommendations[index];
  openWishForm(item);
}

function editWish(id) {
  const wish = state.wishes.find((item) => item.id === id);
  if (!wish) return;
  openWishForm(wish, id);
}

function showModal() {
  modal.classList.remove("hidden");
}

function closeModal() {
  modal.classList.add("hidden");
  modalContent.innerHTML = "";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("button, [data-open-detail]");
  if (!target) return;

  if (target.matches("[data-close-modal]")) closeModal();
  if (target.matches(".nav-button")) {
    currentView = target.dataset.view;
    render();
  }
  if (target.dataset.openRecord) openRecordForm(target.dataset.openRecord);
  if (target.dataset.completeChoice) chooseCompletion(target.dataset.recordId, target.dataset.completeChoice);
  if (target.dataset.addRecommend) addRecommendation(Number(target.dataset.addRecommend));
  if (target.matches("[data-open-wish-form]")) openWishForm();
  if (target.dataset.editWish) editWish(target.dataset.editWish);
  if (target.dataset.openDetail) openDetail(target.dataset.openDetail);
  if (target.dataset.toggleFocus) toggleFocus(target.dataset.toggleFocus);
  if (target.dataset.sleep) sleepWish(target.dataset.sleep);
  if (target.dataset.restore) restoreWish(target.dataset.restore);
  if (target.dataset.archiveTab) {
    archiveTab = target.dataset.archiveTab;
    render();
  }
});

modal.addEventListener("click", (event) => {
  if (event.target === modal) closeModal();
});

document.addEventListener("submit", (event) => {
  event.preventDefault();
  if (event.target.id === "wishForm") submitWish(event.target);
  if (event.target.id === "recordForm") submitRecord(event.target);
});

render();
