# WebhookPulse frontend

This is a zero-build static frontend. Deploy this directory to Vercel, Netlify, GitHub Pages, or any static host.

## Connect it to the API

The frontend uses same-origin requests by default, which is ideal when FastAPI serves `/app`. For a separate static deployment, set the API URL in one of these ways:

- Copy `config.example.js` to `config.js` and replace the URL. Load it before `js/config.js` in the HTML files.
- Open any page once with `?api=https://your-api.example.com`; the value is saved in the browser.

The API must allow the static site's origin through CORS. On Vercel, set the project root to `webhookPulse/frontend`.
