import { describe, expect, it } from "vitest"

import {
  DEFAULT_LANGUAGE,
  SUPPORTED_LANGUAGES,
  isLanguage,
  resolveItemText,
  t,
  translateBadge,
  type ItemTranslations,
} from "@/lib/i18n"

const item = {
  name: "Tiramisu",
  description: "Espresso-soaked ladyfingers & mascarpone",
}

const translations: ItemTranslations = {
  es: {
    name: "Tiramisú",
    description: "Bizcochos bañados en espresso y mascarpone",
  },
  fr: {
    name: "Tiramisu",
    description: null,
  },
}

describe("isLanguage", () => {
  it.each(SUPPORTED_LANGUAGES)("accepts %s", (language) => {
    expect(isLanguage(language)).toBe(true)
  })

  it("rejects unsupported values", () => {
    expect(isLanguage("de")).toBe(false)
    expect(isLanguage("EN")).toBe(false)
    expect(isLanguage("")).toBe(false)
    expect(isLanguage(null)).toBe(false)
    expect(isLanguage(undefined)).toBe(false)
    expect(isLanguage(1)).toBe(false)
  })
})

describe("resolveItemText", () => {
  it("uses the default English text for English", () => {
    expect(resolveItemText(item, translations, DEFAULT_LANGUAGE)).toEqual(item)
  })

  it("returns the selected translation", () => {
    expect(resolveItemText(item, translations, "es")).toEqual({
      name: "Tiramisú",
      description: "Bizcochos bañados en espresso y mascarpone",
    })
  })

  it("falls back to English when the selected language is missing", () => {
    expect(resolveItemText(item, { es: translations.es }, "fr")).toEqual(item)
  })

  it("falls back to English when there are no translations", () => {
    expect(resolveItemText(item, undefined, "es")).toEqual(item)
    expect(resolveItemText(item, {}, "fr")).toEqual(item)
  })

  it("falls back to the English description when the translated description is null", () => {
    expect(resolveItemText(item, translations, "fr")).toEqual({
      name: "Tiramisu",
      description: item.description,
    })
  })

  it("falls back to the English name when the translated name is blank", () => {
    expect(
      resolveItemText(
        item,
        { es: { name: "   ", description: "Descripción" } },
        "es",
      ),
    ).toEqual({ name: item.name, description: "Descripción" })
  })
})

describe("t", () => {
  it("returns translated UI labels", () => {
    expect(t("en", "searchPlaceholder")).toBe("Search the menu")
    expect(t("es", "searchPlaceholder")).toBe("Buscar en el menú")
    expect(t("fr", "searchPlaceholder")).toBe("Rechercher dans le menu")
  })

  it("translates the call-waiter flow", () => {
    expect(t("en", "callWaiter")).toBe("Call waiter")
    expect(t("es", "callWaiter")).toBe("Llamar al camarero")
    expect(t("fr", "callWaiter")).toBe("Appeler le serveur")
  })

  it("returns a non-empty label for every language and key", () => {
    const keys = [
      "tagline",
      "chooseLanguage",
      "findDish",
      "searchPlaceholder",
      "menuCategories",
      "todaysMenu",
      "heading",
      "all",
      "noResults",
      "callWaiter",
      "waiterNotified",
      "closeDetails",
      "allergens",
      "nutrition",
      "none",
      "badgeVegetarian",
      "badgeSpicy",
      "badgeChefChoice",
    ] as const

    for (const language of SUPPORTED_LANGUAGES) {
      for (const key of keys) {
        expect(t(language, key).trim().length).toBeGreaterThan(0)
      }
    }
  })
})

describe("translateBadge", () => {
  it("translates known badge labels", () => {
    expect(translateBadge("en", "Vegetarian")).toBe("Vegetarian")
    expect(translateBadge("es", "Vegetarian")).toBe("Vegetariano")
    expect(translateBadge("fr", "Chef's choice")).toBe("Choix du chef")
  })

  it("passes unknown badges through unchanged", () => {
    expect(translateBadge("es", "New")).toBe("New")
  })
})
