# IELTS Academic practice

One website with 120 full mock tests: Listening, Reading, Writing and Speaking (30 each).

The whole site is `index.html`. Open it in a browser, or put that one file on any web host. It works offline apart from AI scoring.

## AI scoring

Listening and Reading are marked in the page. Writing and Speaking are scored by Claude and need an API key from [platform.claude.com](https://platform.claude.com/). Each person adds their own key in Settings; it is stored in their browser and sent only to Anthropic. Never put a key in this repository.

## Making changes

Don't edit `index.html` by hand: it is built from these files.

- Tests and answers: `ielts-listening.json`, `ielts-reading.json`, `ielts-writing.json`, `ielts-speaking.json`
- Pages: `src/`

Then, with Node.js installed:

```bash
npm install
```

```bash
npm run build
```
