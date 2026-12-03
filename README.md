# WebGenius

A dark, modern AI website generator. Users describe a site, the server sends the prompt to the OpenAI Responses API, and the generated HTML is shown in a sandboxed live preview. Users can export the result as a standalone HTML file.

## Requirements

- Node.js 20 or newer
- An OpenAI API key with API billing/usage enabled

## Run locally

1. Install Node.js from https://nodejs.org/ if it is not already installed.
2. Open a terminal in this `webgenius` folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Create your local environment file by copying `.env.example` to `.env`.
   - Windows PowerShell: `Copy-Item .env.example .env`
   - macOS/Linux: `cp .env.example .env`
5. Open `.env` and replace `your_api_key_here` with your OpenAI API key. Keep this key private. Never put it in `public/app.js` or commit `.env` to Git.
6. Start the app:

   ```bash
   npm start
   ```

7. Visit http://localhost:3000 in your browser.

For development with automatic server restarts, use `npm run dev`.

## Configuration

- `OPENAI_API_KEY`: required secret API key.
- `OPENAI_MODEL`: model used for generation; defaults to `gpt-4.1-mini`. Change it to a model enabled for your API project if needed.
- `PORT`: local server port; defaults to `3000`.

## What is included

- Responsive dark-mode WebGenius interface
- Example prompt buttons
- Real server-side OpenAI Responses API integration
- Sandboxed HTML preview
- Desktop/mobile preview sizing
- HTML export
- Basic request validation and per-IP rate limiting
- API key kept on the server

## Before launching publicly

This is a functional starter project, not yet a complete SaaS business. Before public launch, add user accounts, persistent project storage, per-user quotas, billing, stronger abuse prevention, monitoring, and deployment secrets. The included rate limit is a basic per-IP safeguard and is not a replacement for account-based usage limits. Generated websites are untrusted content; the preview uses a sandboxed iframe, but production deployments should add further isolation and review the security model.
