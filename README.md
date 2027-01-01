<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0f0c29,50:302b63,100:24243e&height=220&section=header&text=CAMPUSLY&fontSize=60&fontColor=ffffff&animation=fadeIn&fontAlignY=35&desc=3D%20Campus%20Navigation%20%E2%80%A2%20AI%20Companion%20%E2%80%A2%20QR%20Wayfinding&descAlignY=55&descSize=18&descColor=93c5fd" width="100%"/>

<a href="https://git.io/typing-svg">
  <img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=700&size=24&duration=2600&pause=700&color=818CF8&center=true&vCenter=true&repeat=true&width=800&height=60&lines=Explore+the+Campus+in+3D;GPS-Guided+Walking+Directions;Ask+in+English+or+Roman+Urdu;Your+First+Day%2C+Made+Easy" alt="Typing SVG" />
</a>

<br/>

[![Next.js](https://img.shields.io/badge/Next.js-App%20Router-000000?style=for-the-badge&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Typed-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Groq](https://img.shields.io/badge/Groq-AI%20Companion-F55036?style=for-the-badge)](https://groq.com/)
[![Turso](https://img.shields.io/badge/Turso-libSQL-4FF8D2?style=for-the-badge&logo=turso&logoColor=black)](https://turso.tech/)
[![Playwright](https://img.shields.io/badge/Playwright-E2E-2EAD33?style=for-the-badge)](https://playwright.dev/)

<br/>

**An AI-powered 3D smart campus navigation platform for the University of South Asia, Cantt Campus, Lahore.**

<br/>

<a href="#-system-architecture">
  <img src="https://img.shields.io/badge/🧱-Explore%20Architecture-818CF8?style=for-the-badge" alt="Explore Architecture" />
</a>
<a href="#-quick-start">
  <img src="https://img.shields.io/badge/🔧-Quick%20Start-009688?style=for-the-badge" alt="Quick Start" />
</a>
<a href="#-features">
  <img src="https://img.shields.io/badge/🚀-Features-F55036?style=for-the-badge" alt="Features" />
</a>

</div>

---

## 📌 Overview

**CAMPUSLY** helps students and visitors find their way around campus. Explore real extruded buildings in 3D, follow walking directions, ask an AI companion for help, and scan QR checkpoints at entrances and service desks.

---

## 🚀 Features

### 🗺️ Explore and Navigate
- **3D Campus Explorer**: Orbit, zoom and tap buildings, with a 2D map fallback.
- **Walking Navigation**: GPS-guided turn-by-turn steps, landmark photos, step-free routes and automatic recalculation.
- **QR Indoor Navigation**: Checkpoints give floor, room and wayfinding instructions.

### 🤖 Student Assistance
- **AI Campus Companion**: Ask in plain English or Roman Urdu. Runs on Groq server-side, with a built-in offline guide that never invents a route.
- **First-Day Mode**: A guided checklist from the main gate to your classroom, lab, cafeteria and library.

### 🔍 Search and Personalization
- **Smart Search and Directory**: Suggestions, recent searches, popular destinations and categorized results.
- **Saved Places**: Favorite locations stored in `localStorage`.

### 🛠️ Admin Mapping Console
- Add buildings, destinations, walkway nodes and edges, photos and QR checkpoints.
- Label data honestly: `verified`, `estimated`, `demo` or `unverified`.

---

## 🧱 System Architecture

```mermaid
flowchart TD
    U[Student / Visitor] --> UI[Next.js Web App]
    A[Admin] --> AC[Admin Mapping Console]

    UI --> E[3D Explorer / 2D Map]
    UI --> N[Walking Navigation]
    UI --> Q[QR Checkpoints]
    UI --> C[AI Campus Companion]
    UI --> L[(localStorage<br/>Saved Places)]

    C --> G[Groq API<br/>Server-side]
    C -.->|offline| O[Built-in Guide]

    AC -->|Signed HTTP-only session| S[(Campus Storage<br/>libSQL / Turso)]
    S -.->|seeded from| J[data/campus.json]
```

---

## ⚙️ Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Web App** | `Next.js` (App Router), `TypeScript` | Pages, components and server logic |
| **AI** | `Groq` (`llama-3.3-70b-versatile`) | Campus companion; `Grok` as an alternative |
| **Storage** | `libSQL` / `Turso`, JSON | Durable campus data and admin backups |
| **Testing** | `Playwright`, typecheck, lint, tests | Verification and browser flows |

---

## 🔧 Quick Start

**📋 Prerequisites:** Node.js 20+ and npm 10+

```bash
npm install
cp .env.example .env.local   # then add your keys
npm run dev
```

Open <http://localhost:3000>.

### 🔑 Environment Variables

| Variable | Required | Description |
| :--- | :--- | :--- |
| `GROQ_API_KEY` | Yes | Groq key for the AI Campus Companion |
| `GROQ_MODEL` | Yes | Defaults to `llama-3.3-70b-versatile` |
| `GROK_API_KEY`, `GROK_MODEL` | No | Alternative AI provider |
| `ADMIN_PASSWORD` | For Admin | Unique password, 8+ characters |
| `ADMIN_SESSION_SECRET` | For Admin | Random secret, 32+ characters |
| `DATABASE_URL`, `DATABASE_AUTH_TOKEN` | For production saves | libSQL / Turso storage |

<details>
<summary><b>🔐 Enable the Admin Console</b></summary>

Admin stays locked until both admin variables are set. Generate a session secret with:

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Keep both values private and restart the dev server after changing them. Sessions use signed, HTTP-only cookies.
</details>

<details>
<summary><b>💾 Durable Campus Storage</b></summary>

- **Local:** set `DATABASE_URL=file:./data/campus.db`.
- **Hosted:** use your Turso database URL and auth token.
- **Unset:** local development uses `data/campus.json`, and production saves are disabled.

Tables are created automatically and seeded from `data/campus.json`. Each admin save keeps the previous dataset in a backup table.
</details>

---

## 📜 Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run prepare:data` | Regenerate `data/campus.json` |
| `npm run prepare:images` | Convert `Images/` to WebP in `public/images/campus/` |

---

## 🧪 Tests

```bash
npm run verify                    # typecheck + lint + test + build
npx playwright install chromium   # first time only
npm run test:e2e                  # browser flows on port 3186
```

---

## 📁 Project Structure

```text
.
├── src/
│   ├── app/          # Next.js App Router pages
│   ├── components/   # React components
│   └── lib/          # Types, utilities, helpers
├── data/             # Campus dataset (campus.json)
├── Images/           # Source campus photographs
├── public/           # Static assets (WebP images)
└── scripts/          # Data preparation scripts
```

---

## 📄 License

This project is provided for educational and competition purposes.

<div align="center">

### Built with obsession by **Salik Ahmad** 🤖

<p>
  <a href="https://salikahmad.vercel.app/" target="_blank">
    <img src="https://img.shields.io/badge/Website-salikahmad.vercel.app-818CF8?style=for-the-badge&logo=vercel&logoColor=white&labelColor=0d0d0d" alt="Website" />
  </a>
  <a href="https://www.linkedin.com/in/salik-ahmad-programmer/" target="_blank">
    <img src="https://img.shields.io/badge/LinkedIn-Salik%20Ahmad-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white&labelColor=0d0d0d" alt="LinkedIn" />
  </a>
  <a href="https://github.com/SalikAhmad702" target="_blank">
    <img src="https://img.shields.io/badge/GitHub-SalikAhmad702-181717?style=for-the-badge&logo=github&logoColor=white&labelColor=0d0d0d" alt="GitHub" />
  </a>
</p>

<br/>

<a href="https://salikahmad.vercel.app/">
  <img src="https://readme-typing-svg.herokuapp.com?font=JetBrains+Mono&size=16&duration=4000&pause=1000&color=818CF8&center=true&vCenter=true&width=700&lines=AI%2FML+Engineer;Multimodal+RAG+Architect;Copyright+%C2%A9+2026+Salik+Ahmad." alt="Footer Typing" />
</a>

<br/>

<img src="https://capsule-render.vercel.app/api?type=shark&color=0:0f0c29,50:302b63,100:24243e&height=140&section=footer" width="100%"/>

</div>
