# The Boring App

A simple, relaxing cleaning game you play in the browser. Nothing to win. Nothing to lose. No scores, no timers, no point — just a few quietly satisfying things to do with your hands.

**Play it:** [boring-app-omega.vercel.app](https://boring-app-omega.vercel.app)

Best with sound on. Works with a finger or a mouse.

## The games

Four little cleaning jobs. Each one is done when the surface looks clean, and then you can start another.

- **Power Washer** — Blast years of grime off brick, decking, and paving. Heavy stains need a pass of soap before the water can lift them.
- **Car Wash** — Soap up a filthy car and rinse it back to a showroom shine.
- **Pavement Chalk** — Hose hopscotch, muddy footprints, and soggy leaves off the pavement. Water is enough.
- **Window Wash** — Rinse off the grime, soap the bird mess, then squeegee the pane until it is streak-free.

A quiet note of what you have cleaned stays in this browser. It is a tally, not a score.

## How to play

Drag across the surface to spray. A finger, a pen, or the left mouse button all work the same way.

- Press **Space** to toggle a hands-free spray, then steer it with the mouse.
- **[** and **]** change the nozzle size. The on-screen minus and plus buttons do the same.
- **Q**, or the number keys **1–3**, switches tools when a game has more than one. You can also tap the tool button.
  - Power Washer and Car Wash: water and soap.
  - Pavement Chalk: water only.
  - Window Wash: water, soap, and a squeegee.
- The back arrow returns to the menu. The refresh button starts a fresh surface. The speaker button mutes the sound.

The percentage in the corner is how clean the surface is. When it is finished, you get another one. There is no clock.

## Local development

You need [Node.js](https://nodejs.org) 20.9 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run build   # production build
npm start       # serve that build
npm run lint
```

The app is a [Next.js](https://nextjs.org) project. Cleaning happens on a canvas in the browser, and nothing you do is sent anywhere.
