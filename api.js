// -------------------------
// Local Data Loader
// -------------------------

let cachedData = null;

/* Load local cafes.json */
async function loadLocalCafes() {
  const response = await fetch("data/cafes.json");
  return response.json();
}

/* Load local menus.json */
async function loadLocalMenus() {
  const response = await fetch("data/menus.json");
  return response.json();
}

/* Get local like counts from LocalStorage */
function getLocalLikeCounts() {
  try {
    return JSON.parse(localStorage.getItem("like_counts") || "{}");
  } catch {
    return {};
  }
}

/* Save local like counts */
function saveLocalLikeCounts(likeCounts) {
  localStorage.setItem("like_counts", JSON.stringify(likeCounts));
}

// -------------------------
// Price Normalization
// -------------------------
/* Convert any price value to a clean integer.
   Examples:
   "₩4,500원" → 4500
   "4,800" → 4800
   5500 → 5500
*/
function normalizePrice(price) {
  if (typeof price === "number" && Number.isFinite(price)) return price;

  if (typeof price === "string") {
    const num = parseInt(price.replace(/[^0-9]/g, ""));
    return Number.isFinite(num) ? num : 0;
  }

  return 0;
}

// -------------------------
// Merge Cafes + Menus
// -------------------------
async function fetchMenusWithCafesLocal() {
  if (cachedData) return cachedData;

  const [cafes, menus] = await Promise.all([
    loadLocalCafes(),
    loadLocalMenus()
  ]);

  const likeCounts = getLocalLikeCounts();

  const merged = menus
    .map((menu, index) => {
      const cafe = cafes.find((c) => c.id === menu.cafe_id);
      if (!cafe) return null;

      const menuId =
        menu.id || `${menu.cafe_id}-${menu.menu_name}-${index}`;

      return {
        // Menu info
        menu_id: menuId,
        menu_name: menu.menu_name || null,
        category: menu.category || null,
        price: normalizePrice(menu.price),

        // Cafe info
        cafe_id: cafe.id,
        cafe_name: cafe.name,
        address: cafe.address,
        lat: cafe.lat,
        lng: cafe.lng,
        accepts_local_gift_card: cafe.accepts_local_gift_card || false,
        has_discount: cafe.has_discount || false,

        // Like count info
        like_count: likeCounts[menuId] || 0,
      };
    })
    .filter(Boolean);

  cachedData = merged;
  return merged;
}

// -------------------------
// Like System (Local Mode)
// -------------------------

/* Increase like count */
function addLikeLocal(menuId) {
  const likeCounts = getLocalLikeCounts();
  likeCounts[menuId] = (likeCounts[menuId] || 0) + 1;
  saveLocalLikeCounts(likeCounts);
}

/* Get like count */
function getLikeCountLocal(menuId) {
  const likeCounts = getLocalLikeCounts();
  return likeCounts[menuId] || 0;
}

// -------------------------
// Export (ES6 modules)
// -------------------------
export {
  fetchMenusWithCafesLocal,
  addLikeLocal,
  getLikeCountLocal,
};

// Also export to window for backward compatibility
window.api = {
  fetchMenusWithCafesLocal,
  addLikeLocal,
  getLikeCountLocal,
};
