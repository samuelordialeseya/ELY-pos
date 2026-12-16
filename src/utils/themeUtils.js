// Owners name categories freely in Inventory, so the pill always shows the
// product's own category (the same text as the POS filter tab). Familiar names
// keep a matching colour and icon; any other name gets a colour picked from its
// text, so one category looks the same on every card and every device.
const KNOWN_CATEGORIES = [
  { test: /fruit|prutas/, tone: "orange", icon: "fruit" },
  { test: /veg|gulay|green|leaf|herb/, tone: "green", icon: "leaf" },
  { test: /root|tuber|spice|onion|garlic|rekado/, tone: "amber", icon: "root" },
  { test: /fish|sea ?food|isda|shrimp|seafood/, tone: "blue", icon: "fish" },
  { test: /egg|itlog/, tone: "amber", icon: "egg" },
  { test: /drink|juice|beverage|water|inumin/, tone: "cyan", icon: "drop" },
  { test: /snack|bread|bake|pastry|tinapay|kakanin/, tone: "rose", icon: "cookie" }
];

const OTHER_TONES = ["blue", "purple", "pink", "teal", "indigo", "cyan"];

export const DEFAULT_CATEGORY = "Produce";

export function getCategoryStyle(category) {
  const label = String(category ?? "").trim() || DEFAULT_CATEGORY;
  const key = label.toLowerCase();
  const known = KNOWN_CATEGORIES.find(entry => entry.test.test(key));
  if (known) return { label, tone: known.tone, icon: known.icon };
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return { label, tone: OTHER_TONES[hash % OTHER_TONES.length], icon: "tag" };
}

export function formatPeso(amount) {
  return "₱" + Number(amount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}
