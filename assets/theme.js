(function () {
  var root = document.documentElement;
  root.classList.remove("no-js");

  function qs(sel, ctx) { return (ctx || document).querySelector(sel); }
  function qsa(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  function openDrawer(id, open) {
    var el = qs(id);
    if (!el) return;
    el.classList.toggle("is-open", open);
    document.body.style.overflow = open ? "hidden" : "";
    if (open) {
      var close = el.querySelector("[data-close]");
      if (close) close.focus();
    }
  }

  qsa("[data-open]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      openDrawer(btn.getAttribute("data-open"), true);
    });
  });
  qsa("[data-close]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var target = btn.getAttribute("data-close");
      if (target) openDrawer(target, false);
    });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      openDrawer("#MenuDrawer", false);
      openDrawer("#CartDrawer", false);
      var search = qs("#SearchPanel");
      if (search) search.classList.remove("is-open");
    }
  });

  var searchPanel = qs("#SearchPanel");
  qsa("[data-search-toggle]").forEach(function (searchToggle) {
    searchToggle.addEventListener("click", function () {
      if (!searchPanel) return;
      var open = searchPanel.classList.toggle("is-open");
      if (open) {
        var input = searchPanel.querySelector("input");
        if (input) input.focus();
      }
    });
  });

  var searchInput = qs("[data-predictive]");
  var searchResults = qs("[data-predictive-results]");
  var searchTimer;
  if (searchInput && searchResults) {
    searchInput.addEventListener("input", function () {
      var q = searchInput.value.trim();
      clearTimeout(searchTimer);
      if (q.length < 2) { searchResults.innerHTML = ""; return; }
      searchTimer = setTimeout(function () {
        fetch("/search/suggest.json?q=" + encodeURIComponent(q) + "&resources[type]=product&resources[limit]=6&resources[options][unavailable_products]=last")
          .then(function (r) { return r.json(); })
          .then(function (data) {
            var products = (data.resources && data.resources.results && data.resources.results.products) || [];
            searchResults.innerHTML = products.map(function (p) {
              var img = p.image ? "<img src=\"" + p.image + "\" alt=\"\">" : "";
              return "<a class=\"search-hit\" href=\"" + p.url + "\">" + img + "<span><span class=\"serif\" style=\"font-size:1.4rem;display:block\">" + p.title + "</span><span class=\"muted\">" + (p.price || "") + "</span></span></a>";
            }).join("") || "<p class=\"muted\">No pieces match.</p>";
          })
          .catch(function () { searchResults.innerHTML = ""; });
      }, 180);
    });
  }

  var announce = qs("[data-announce]");
  if (announce && sessionStorage.getItem("samora-announce") === "off") announce.remove();
  var dismiss = qs("[data-announce-dismiss]");
  if (dismiss && announce) {
    dismiss.addEventListener("click", function () {
      sessionStorage.setItem("samora-announce", "off");
      announce.remove();
    });
  }

  function money(cents) {
    var currency = (window.Shopify && Shopify.currency && Shopify.currency.active) || "USD";
    try {
      return new Intl.NumberFormat(document.documentElement.lang || "en-US", { style: "currency", currency: currency }).format(cents / 100);
    } catch (e) {
      return (cents / 100).toFixed(2);
    }
  }

  function renderCart(cart) {
    var box = qs("[data-cart-items]");
    var sub = qs("[data-cart-subtotal]");
    var count = qs("[data-cart-count]");
    if (count) {
      count.textContent = cart.item_count;
      count.hidden = cart.item_count < 1;
    }
    if (sub) sub.textContent = money(cart.total_price);
    if (!box) return;
    if (!cart.items.length) {
      box.innerHTML = "<p class=\"muted\">Your cart is empty. The collections are the place to begin.</p>";
      return;
    }
    box.innerHTML = cart.items.map(function (item) {
      var img = item.image ? "<img src=\"" + item.image + "\" alt=\"\">" : "";
      return "<div class=\"cart-line\"><a href=\"" + item.url + "\">" + img + "</a><div><a class=\"serif\" style=\"font-size:1.5rem\" href=\"" + item.url + "\">" + item.product_title + "</a><p class=\"muted\">" + (item.variant_title && item.variant_title !== "Default Title" ? item.variant_title : "") + "</p><p>" + money(item.final_line_price) + "</p><div style=\"display:flex;gap:.6rem;align-items:center;margin-top:.4rem\"><label class=\"visually-hidden\" for=\"q-" + item.key + "\">Quantity</label><input class=\"qty\" id=\"q-" + item.key + "\" data-line-key=\"" + item.key + "\" type=\"number\" min=\"0\" value=\"" + item.quantity + "\"><button type=\"button\" data-remove-key=\"" + item.key + "\">Remove</button></div></div></div>";
    }).join("");
  }

  function refreshCart() {
    return fetch("/cart.js", { headers: { Accept: "application/json" } })
      .then(function (r) { return r.json(); })
      .then(function (cart) { renderCart(cart); return cart; });
  }

  function changeLine(key, quantity) {
    return fetch("/cart/change.js", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ id: key, quantity: quantity })
    }).then(function (r) { return r.json(); }).then(function (cart) { renderCart(cart); });
  }

  document.addEventListener("change", function (e) {
    var input = e.target.closest("[data-line-key]");
    if (!input) return;
    changeLine(input.getAttribute("data-line-key"), Number(input.value));
  });
  document.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-remove-key]");
    if (!btn) return;
    changeLine(btn.getAttribute("data-remove-key"), 0);
  });

  qsa("form.product-form").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      if (form.getAttribute("data-native") === "true") return;
      e.preventDefault();
      var data = new FormData(form);
      fetch("/cart/add.js", { method: "POST", headers: { Accept: "application/json" }, body: data })
        .then(function (r) {
          if (!r.ok) throw new Error("add");
          return refreshCart();
        })
        .then(function () { openDrawer("#CartDrawer", true); })
        .catch(function () {
          form.setAttribute("data-native", "true");
          form.submit();
        });
    });
  });

  qsa("[data-product-json]").forEach(function (node) {
    var product;
    try { product = JSON.parse(node.textContent); } catch (err) { return; }
    var form = node.closest("form") || qs("form.product-form");
    if (!form || !product || !product.variants) return;
    var priceEl = qs("[data-price]");
    var idInput = form.querySelector("[name='id']");
    function selectedOptions() {
      return qsa("[data-option]", form).map(function (el) {
        if (el.type === "radio") return el.checked ? el.value : null;
        return el.value;
      }).filter(Boolean);
    }
    function sync() {
      var opts = selectedOptions();
      var variant = product.variants.find(function (v) {
        return opts.every(function (val, i) { return v.options[i] === val; });
      }) || product.variants.find(function (v) { return String(v.id) === String(idInput && idInput.value); });
      if (!variant) return;
      if (idInput) idInput.value = variant.id;
      if (priceEl) priceEl.textContent = money(variant.price);
      var submit = form.querySelector("[type='submit']");
      if (submit) {
        submit.disabled = !variant.available;
        submit.textContent = variant.available ? submit.getAttribute("data-add-label") : submit.getAttribute("data-sold-label");
      }
      var url = new URL(window.location.href);
      url.searchParams.set("variant", variant.id);
      window.history.replaceState({}, "", url);
      var main = qs("[data-main-wrap] img");
      if (main) {
        var src = variant.featured_image && variant.featured_image.src;
        if (!src && variant.featured_media && variant.featured_media.preview_image) src = variant.featured_media.preview_image.src;
        if (src) main.src = src;
      }
    }
    form.addEventListener("change", function (e) {
      if (e.target.matches("[data-option]")) sync();
    });
  });

  qsa("[data-recommend]").forEach(function (el) {
    var url = el.getAttribute("data-url");
    if (!url) return;
    fetch(url)
      .then(function (r) { return r.text(); })
      .then(function (html) {
        var doc = new DOMParser().parseFromString(html, "text/html");
        var next = doc.querySelector("[data-recommend]");
        if (next) el.innerHTML = next.innerHTML;
      })
      .catch(function () {});
  });

  document.addEventListener("click", function (e) {
    var thumb = e.target.closest("[data-thumb]");
    if (!thumb) return;
    e.preventDefault();
    var main = qs("[data-main-wrap] img");
    var next = thumb.getAttribute("data-thumb");
    if (main && next) {
      main.removeAttribute("srcset");
      main.removeAttribute("sizes");
      main.src = next;
    }
    qsa("[data-thumb]").forEach(function (b) { b.classList.remove("is-active"); });
    thumb.classList.add("is-active");
  });

  refreshCart().catch(function () {});
})();
