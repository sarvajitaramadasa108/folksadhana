# Sadhana Tracker

A small installable PWA for tracking daily sadhana for a group of boys.

## What it includes

- Daily practice checklist
- Individual streaks
- Notes per boy per day
- Group completion stats
- Offline cache via service worker
- Local-only storage in the browser

## Run it locally

Open `index.html` through a local static server so the service worker can register.

For example:

```bash
npx serve .
```

or

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
