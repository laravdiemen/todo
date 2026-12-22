# Todo PWA

A small PWA for recurring tasks: things you do every week, every month or every year.

> **All code in this repository was written by AI.**
> Everything here was created by [Claude](https://claude.ai), Anthropic's AI assistant. I did not write any of the code myself: I described what I wanted, tested the result and asked for changes. This repo is not a reflection of my own programming skills.

## How it works

The app is plain HTML, CSS and JavaScript, with no framework and no build step. Your data is kept on the device and synced to `data.json` in a private repo using the GitHub API. A scheduled GitHub Action in that repo sends the daily notification.
