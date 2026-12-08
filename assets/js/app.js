/* AL SULTAN GLOBAL — shared app script
   Renders the navigation, wires the Back button, and keeps the demo
   account state (balances, cards, transactions, settings) on this device. */
(function () {
  "use strict";

  var STORAGE_KEY = "asg-state-v1";

  var PAGES = [
    { href: "index.html", id: "home", label: "الرئيسية", icon: "🏠" },
    { href: "transfers.html", id: "transfers", label: "التحويلات", icon: "💸" },
    { href: "cards.html", id: "cards", label: "البطاقات", icon: "💳" },
    { href: "wallet.html", id: "wallet", label: "المحفظة", icon: "💰" },
    { href: "currencies.html", id: "currencies", label: "العملات", icon: "🌍" },
    { href: "transactions.html", id: "transactions", label: "المعاملات", icon: "📊" },
    { href: "settings.html", id: "settings", label: "الإعدادات", icon: "⚙️" }
  ];

  // Indicative rates: units of each currency per 1 USD.
  var CURRENCIES = {
    USD: { name: "الدولار الأمريكي", symbol: "$", flag: "🇺🇸", rate: 1 },
    EUR: { name: "اليورو", symbol: "€", flag: "🇪🇺", rate: 0.92 },
    GBP: { name: "الجنيه الإسترليني", symbol: "£", flag: "🇬🇧", rate: 0.79 },
    SAR: { name: "الريال السعودي", symbol: "SAR", flag: "🇸🇦", rate: 3.75 },
    AED: { name: "الدرهم الإماراتي", symbol: "AED", flag: "🇦🇪", rate: 3.6725 },
    KWD: { name: "الدينار الكويتي", symbol: "KWD", flag: "🇰🇼", rate: 0.307 },
    QAR: { name: "الريال القطري", symbol: "QAR", flag: "🇶🇦", rate: 3.64 },
    BHD: { name: "الدينار البحريني", symbol: "BHD", flag: "🇧🇭", rate: 0.376 },
    OMR: { name: "الريال العماني", symbol: "OMR", flag: "🇴🇲", rate: 0.3845 },
    JOD: { name: "الدينار الأردني", symbol: "JOD", flag: "🇯🇴", rate: 0.709 },
    EGP: { name: "الجنيه المصري", symbol: "EGP", flag: "🇪🇬", rate: 48.5 }
  };

  var TX_TYPES = {
    deposit: { label: "إيداع", icon: "⬇️" },
    transfer: { label: "تحويل", icon: "💸" },
    exchange: { label: "تحويل عملة", icon: "🔁" },
    card: { label: "بطاقة", icon: "💳" }
  };

  function defaultState() {
    return {
      balances: { USD: 0 },
      transactions: [],
      cards: [],
      beneficiaries: [],
      settings: {
        name: "",
        email: "",
        phone: "",
        defaultCurrency: "USD",
        notifications: true,
        hideBalance: false,
        confirmTransfers: true
      }
    };
  }

  function load() {
    var base = defaultState();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      var s = JSON.parse(raw);
      return {
        balances: Object.assign({}, base.balances, s.balances || {}),
        transactions: Array.isArray(s.transactions) ? s.transactions : [],
        cards: Array.isArray(s.cards) ? s.cards : [],
        beneficiaries: Array.isArray(s.beneficiaries) ? s.beneficiaries : [],
        settings: Object.assign({}, base.settings, s.settings || {}),
        walletId: typeof s.walletId === "string" ? s.walletId : undefined
      };
    } catch (e) {
      return base;
    }
  }

  var state = load();

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      toast("تعذّر حفظ البيانات على هذا الجهاز", true);
    }
  }

  function reset() {
    state = defaultState();
    save();
  }

  /* ---------- Helpers ---------- */

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function fmtNumber(n, digits) {
    var d = digits == null ? 2 : digits;
    return Number(n || 0).toLocaleString("en-US", {
      minimumFractionDigits: d,
      maximumFractionDigits: d
    });
  }

  function fmt(amount, code) {
    var c = CURRENCIES[code] || { symbol: code };
    return c.symbol + " " + fmtNumber(amount);
  }

  function convert(amount, from, to) {
    var f = CURRENCIES[from], t = CURRENCIES[to];
    if (!f || !t) return 0;
    return (Number(amount) / f.rate) * t.rate;
  }

  function totalIn(code) {
    var sum = 0;
    Object.keys(state.balances).forEach(function (k) {
      sum += convert(state.balances[k] || 0, k, code);
    });
    return round2(sum);
  }

  function balance(code) {
    return round2(state.balances[code] || 0);
  }

  function adjust(code, delta) {
    state.balances[code] = round2((state.balances[code] || 0) + delta);
  }

  var dateFmt;
  try {
    dateFmt = new Intl.DateTimeFormat("ar-u-nu-latn", { dateStyle: "medium", timeStyle: "short" });
  } catch (e) {
    dateFmt = { format: function (d) { return d.toLocaleString(); } };
  }
  function fmtDate(iso) {
    return dateFmt.format(new Date(iso));
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function ref() {
    return "ASG" + Date.now().toString().slice(-8) + Math.floor(Math.random() * 90 + 10);
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function addTransaction(tx) {
    var full = Object.assign(
      { id: uid(), ref: ref(), date: new Date().toISOString(), status: "completed" },
      tx
    );
    state.transactions.unshift(full);
    return full;
  }

  function currencyOptions(selected) {
    return Object.keys(CURRENCIES)
      .map(function (k) {
        var c = CURRENCIES[k];
        return '<option value="' + k + '"' + (k === selected ? " selected" : "") + ">" +
          c.flag + " " + k + " — " + c.name + "</option>";
      })
      .join("");
  }

  var toastEl, toastTimer;
  function toast(msg, isError) {
    if (!isError && state.settings && state.settings.notifications === false) return;
    if (!toastEl) {
      toastEl = document.createElement("div");
      toastEl.className = "toast";
      toastEl.setAttribute("role", "status");
      toastEl.setAttribute("aria-live", "polite");
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.toggle("err", !!isError);
    // force reflow so the transition replays
    void toastEl.offsetWidth;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2800);
  }

  function setFieldError(input, msg) {
    var box = document.getElementById(input.id + "-error");
    if (msg) {
      input.setAttribute("aria-invalid", "true");
      if (box) box.textContent = msg;
    } else {
      input.removeAttribute("aria-invalid");
      if (box) box.textContent = "";
    }
  }

  function txRow(tx) {
    var t = TX_TYPES[tx.type] || { label: tx.type, icon: "•" };
    var sign = tx.direction === "in" ? "+" : "−";
    var cls = tx.direction === "in" ? "amt-in" : "amt-out";
    var badge = tx.status === "completed"
      ? '<span class="badge badge-ok">مكتملة</span>'
      : '<span class="badge badge-warn">قيد المعالجة</span>';
    return '<li data-id="' + esc(tx.id) + '">' +
      '<div class="l-ico" aria-hidden="true">' + t.icon + "</div>" +
      '<div class="l-main"><div class="l-title">' + esc(tx.title) + "</div>" +
      '<div class="l-sub">' + esc(t.label) + " · " + esc(fmtDate(tx.date)) + " · " + badge + "</div></div>" +
      '<div class="l-amt ' + cls + '">' + sign + " " + esc(fmt(tx.amount, tx.currency)) + "</div>" +
      "</li>";
  }

  // Promise-based confirmation using <dialog>, with a native fallback.
  function confirmDialog(title, bodyHtml, okLabel, infoOnly) {
    return new Promise(function (resolve) {
      var dlg = document.createElement("dialog");
      if (typeof dlg.showModal !== "function") {
        if (infoOnly) { window.alert(title); resolve(true); }
        else resolve(window.confirm(title));
        return;
      }
      dlg.innerHTML = "<h3>" + esc(title) + "</h3>" +
        '<div class="dlg-body">' + (bodyHtml || "") + "</div>" +
        '<div class="btn-row"><button type="button" data-ok>' + esc(okLabel || "تأكيد") + "</button>" +
        (infoOnly ? "" : '<button type="button" class="btn-ghost" data-cancel>إلغاء</button>') + "</div>";
      document.body.appendChild(dlg);
      function done(v) {
        dlg.close();
        dlg.remove();
        resolve(v);
      }
      dlg.querySelector("[data-ok]").addEventListener("click", function () { done(true); });
      var cancelBtn = dlg.querySelector("[data-cancel]");
      if (cancelBtn) cancelBtn.addEventListener("click", function () { done(false); });
      dlg.addEventListener("cancel", function (e) { e.preventDefault(); done(false); });
      dlg.showModal();
    });
  }

  function walletId() {
    if (!state.walletId) {
      var digits = "";
      for (var i = 0; i < 10; i++) digits += Math.floor(Math.random() * 10);
      state.walletId = "ASG-" + digits;
      save();
    }
    return state.walletId;
  }

  /* ---------- Navigation ---------- */

  function currentPageId() {
    return document.body.getAttribute("data-page") || "home";
  }

  function renderNav() {
    var mount = document.getElementById("app-nav");
    if (!mount) return;
    var current = currentPageId();
    var items = PAGES.map(function (p) {
      return '<li><a href="' + p.href + '"' + (p.id === current ? ' aria-current="page"' : "") + ">" +
        '<span class="nav-ico" aria-hidden="true">' + p.icon + "</span>" + p.label + "</a></li>";
    }).join("");
    mount.className = "app-nav";
    mount.setAttribute("aria-label", "التنقل الرئيسي");
    mount.innerHTML = "<ul>" + items + "</ul>";
  }

  function goBack() {
    var sameOrigin = false;
    try {
      sameOrigin = !!document.referrer && new URL(document.referrer).origin === location.origin;
    } catch (e) { /* ignore */ }
    if (sameOrigin && history.length > 1) {
      history.back();
    } else {
      location.href = "index.html";
    }
  }

  function wireBackButtons() {
    document.querySelectorAll("[data-back]").forEach(function (btn) {
      btn.addEventListener("click", function (e) {
        e.preventDefault();
        goBack();
      });
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    renderNav();
    wireBackButtons();
  });

  window.ASG = {
    get state() { return state; },
    save: save,
    reset: reset,
    CURRENCIES: CURRENCIES,
    TX_TYPES: TX_TYPES,
    fmt: fmt,
    fmtNumber: fmtNumber,
    fmtDate: fmtDate,
    convert: convert,
    totalIn: totalIn,
    balance: balance,
    adjust: adjust,
    round2: round2,
    uid: uid,
    esc: esc,
    addTransaction: addTransaction,
    currencyOptions: currencyOptions,
    toast: toast,
    setFieldError: setFieldError,
    txRow: txRow,
    confirm: confirmDialog,
    info: function (title, bodyHtml) { return confirmDialog(title, bodyHtml, "إغلاق", true); },
    walletId: walletId,
    goBack: goBack
  };
})();
