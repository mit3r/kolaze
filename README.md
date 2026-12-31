# Kolażownia

Prosta, lekka aplikacja webowa (**Svelte 5 + TypeScript + Vite**) do tworzenia kolaży i bezszwowych karuzel na Instagrama — **wszystko działa lokalnie w przeglądarce** (bez wysyłania zdjęć na żaden serwer).

## Funkcje

- **22 gotowe szablony** w trzech kategoriach:
  - **Pojedyncze**: klasyczne siatki (1, 2, 3, 4, 6, 9 zdjęć), układy Hero.
  - **Magazyn**: asymetryczne układy edytorial, klisza filmowa 3, polaroidy, bento.
  - **Karuzela IG (2–5 kafelków)**: szerokie kolaże, w których zdjęcia płynnie przechodzą przez granice slajdów, automatycznie dzielone na pojedyncze pliki (pobierane jako paczka **ZIP** albo osobno dla każdego slajdu).
- **Aktualne rozmiary Instagrama**:
  - Portret `4:5` (`1080 × 1350 px`) — standard karuzel i postów
  - Pion `3:4` (`1080 × 1440 px`) — maksymalna wysokość zgodna z siatką profilu IG
  - Kwadrat `1:1` (`1080 × 1080 px`)
  - Story / Reels `9:16` (`1080 × 1920 px`)
  - Poziom `1.91:1` (`1080 × 566 px`)
- **Wygodna edycja**: przeciągnij i upuść zdjęcia, przesuwaj kadr myszką lub dotykiem, powiększaj (suwak / kółko myszy), obracaj o 90°, odbijaj w poziomie, zamieniaj zdjęcia miejscami.
- **Stylizacja i eksport**: kolor tła, marginesy, odstępy, zaokrąglenie rogów, eksport `PNG` (bezstratny) lub `JPG` (z wyborem jakości) w rozdzielczości `1×` (1080 px) lub `2×` (2160 px).

## Dodawanie własnych propozycji kolaży

Wrzuć przykłady / szkice układów do folderu `propozycje-kolazy/` (lub bezpośrednio do `src/data/templates.ts`). Każdy szablon to prosty obiekt z listą pól (`slots`) we współrzędnych znormalizowanych `0..1`.

## Uruchomienie lokalne

```bash
npm install
npm run dev
```

## Build produkcyjny

```bash
npm run build
```

Projekt jest skonfigurowany pod automatyczne wdrożenie na **GitHub Pages** (`.github/workflows/deploy.yml`).
