// Pure i18n helpers for the guest menu (P4-T5).
// No I/O and no Supabase imports so everything here is unit-testable.

export const SUPPORTED_LANGUAGES = ["en", "es", "fr"] as const

export type Language = (typeof SUPPORTED_LANGUAGES)[number]

export const DEFAULT_LANGUAGE: Language = "en"

/** True when `value` is one of the supported guest-menu languages. */
export function isLanguage(value: unknown): value is Language {
  return (
    typeof value === "string" &&
    (SUPPORTED_LANGUAGES as readonly string[]).includes(value)
  )
}

/** One translated name/description pair from `menu_item_translations`. */
export type ItemTranslation = {
  name: string
  description: string | null
}

/** Translations keyed by language for a single menu item. */
export type ItemTranslations = Partial<Record<Language, ItemTranslation>>

export type ItemText = {
  name: string
  description: string
}

const EN_LABELS = {
  tagline: "Seasonal food · Good company",
  chooseLanguage: "Choose language",
  findDish: "Find a dish",
  searchPlaceholder: "Search the menu",
  menuCategories: "Menu categories",
  todaysMenu: "Today's menu",
  heading: "Made for lingering",
  all: "All",
  noResults: "No dishes match your search.",
  callWaiter: "Call waiter",
  waiterNotified: "Your waiter has been notified.",
  closeDetails: "Close details",
  allergens: "Allergens",
  nutrition: "Nutrition",
  none: "None",
  badgeVegetarian: "Vegetarian",
  badgeSpicy: "Spicy",
  badgeChefChoice: "Chef's choice",
} as const

export type UiKey = keyof typeof EN_LABELS

const UI_STRINGS: Record<Language, Record<UiKey, string>> = {
  en: EN_LABELS,
  es: {
    tagline: "Comida de temporada · Buena compañía",
    chooseLanguage: "Elegir idioma",
    findDish: "Buscar un plato",
    searchPlaceholder: "Buscar en el menú",
    menuCategories: "Categorías del menú",
    todaysMenu: "Menú de hoy",
    heading: "Hecho para quedarse",
    all: "Todo",
    noResults: "Ningún plato coincide con tu búsqueda.",
    callWaiter: "Llamar al camarero",
    waiterNotified: "Se ha avisado a tu camarero.",
    closeDetails: "Cerrar detalles",
    allergens: "Alérgenos",
    nutrition: "Nutrición",
    none: "Ninguno",
    badgeVegetarian: "Vegetariano",
    badgeSpicy: "Picante",
    badgeChefChoice: "Elección del chef",
  },
  fr: {
    tagline: "Cuisine de saison · Bonne compagnie",
    chooseLanguage: "Choisir la langue",
    findDish: "Trouver un plat",
    searchPlaceholder: "Rechercher dans le menu",
    menuCategories: "Catégories du menu",
    todaysMenu: "Menu du jour",
    heading: "Fait pour s'attarder",
    all: "Tout",
    noResults: "Aucun plat ne correspond à votre recherche.",
    callWaiter: "Appeler le serveur",
    waiterNotified: "Votre serveur a été prévenu.",
    closeDetails: "Fermer les détails",
    allergens: "Allergènes",
    nutrition: "Nutrition",
    none: "Aucun",
    badgeVegetarian: "Végétarien",
    badgeSpicy: "Épicé",
    badgeChefChoice: "Choix du chef",
  },
}

/** Returns the translated UI label, falling back to English. */
export function t(language: Language, key: UiKey): string {
  return UI_STRINGS[language][key] ?? EN_LABELS[key]
}

const BADGE_KEYS: Record<string, UiKey> = {
  Vegetarian: "badgeVegetarian",
  Spicy: "badgeSpicy",
  "Chef's choice": "badgeChefChoice",
}

/** Translates a known badge label; unknown badges pass through unchanged. */
export function translateBadge(language: Language, badge: string): string {
  const key = BADGE_KEYS[badge]
  return key ? t(language, key) : badge
}

/**
 * Resolves the item name/description for the selected language.
 *
 * English (the default) always uses menu_items.name/description. Missing
 * translations fall back to those English values per field, so a partially
 * translated row never shows an empty name or drops the English description.
 */
export function resolveItemText(
  item: ItemText,
  translations: ItemTranslations | undefined,
  language: Language,
): ItemText {
  if (language === DEFAULT_LANGUAGE || !translations) {
    return { name: item.name, description: item.description }
  }

  const translation = translations[language]

  if (!translation) {
    return { name: item.name, description: item.description }
  }

  return {
    name: translation.name.trim() !== "" ? translation.name : item.name,
    description: translation.description ?? item.description,
  }
}
