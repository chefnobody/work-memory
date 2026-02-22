# Work Memory

A lightweight daily debrief tool that helps you remember what you learned at work. Speak or type answers to a few end-of-day questions, then quiz yourself later to solidify retention.

## Features

- **Debrief** — Five guided questions about your workday. Supports voice input (Web Speech API).
- **Log** — Browse, expand, and manage past entries stored in localStorage.
- **Review** — AI-generated quiz questions from your journal entries to test your recall (powered by Claude).

## Quick Start

```bash
# Clone the repo
git clone https://github.com/YOUR_USERNAME/work-memory.git
cd work-memory

# Install dependencies
npm install

# Copy env and add your Anthropic API key
cp .env.example .env

# Run locally with Vercel CLI (handles both Vite + serverless functions)
npx vercel dev
```

Open [http://localhost:3000](http://localhost:3000).

### Alternative: Vite-only (no quiz feature)

If you just want the debrief and log without the AI quiz:

```bash
npm run dev
```

The quiz "Generate" button will fail without the serverless function, but everything else works.

## Deploy to Vercel

```bash
# Install Vercel CLI if needed
npm i -g vercel

# Deploy
vercel

# Set your API key in Vercel dashboard:
#   Settings → Environment Variables → ANTHROPIC_API_KEY
```

After deploying, add the URL to your phone's home screen for quick daily access.

## Project Structure

```
work-memory/
├── api/
│   └── quiz.js          # Vercel serverless function (proxies to Anthropic)
├── src/
│   ├── main.jsx         # React entry point
│   └── App.jsx          # Full application
├── index.html
├── package.json
├── vite.config.js
├── vercel.json
├── .env.example
└── .gitignore
```

## Tech Stack

- React 18 + Vite
- Web Speech API (voice input)
- localStorage (data persistence)
- Claude API via Vercel serverless function (quiz generation)

## Notes

- Voice input works best in Chrome and Edge.
- All data stays in your browser's localStorage — nothing is sent anywhere except journal text to generate quizzes.
- The serverless function keeps your Anthropic API key server-side and secure.
