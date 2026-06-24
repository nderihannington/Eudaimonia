# Open-Source Digital Wellness Engine

An interactive, AI-driven digital workspace engineered to prevent developer burnout and promote mental clarity. Built as a lightweight, deployable framework, this project unifies **Journaling**, **Dynamic Planning**, and **Micro-Habit Tracking** into a single cohesive interface.

---

## 🌟 Key Features

*   **Intelligent Journaling:** A private, reflective space designed for cognitive offloading and emotional tracking.
*   **Structured Planner:** An intuitive day-planning layer to prevent task overload and organize core priorities.
*   **Atomic Habit Tracker:** A streak-based micro-habit routine builder engineered for sustainable daily consistency.
*   **AI-Studio Native Integration:** Deeply integrated architectural hooks to easily bind AI insights (like contextual sentiment analysis or personalized routine scheduling) directly into user data.

---

## 🛠️ Tech Stack & Architecture

This repository provides a modular, production-ready environment built on modern web technologies:
*   **Frontend Framework:** Vite + TypeScript (Type-safe, lightning-fast HMR architecture)
*   **Database & Deployment:** Google Firebase (Applet, Firestore rules, and blueprint assets pre-configured)
*   **Runtime Environment:** Node.js

---

## 🚀 Getting Started

### Prerequisites
*   Node.js (v18 or higher recommended)
*   A Gemini API Key (Optional, for advanced AI features)

### Local Setup
1. **Clone the repository:**
   ```bash
   git clone https://github.com
   cd Eudaimonia
   ```

2.  **Install project dependencies:**
    ```bash
    npm install
    ```
3.  **Configure environment variables:**
    Create a `.env.local` file in the root directory and append your key:
    ```bash
    GEMINI_API_KEY=your_actual_api_key_here
    ```
4.  **Launch the local development environment:**
    ```bash
    npm run dev
    ```

---

## 🗺️ Open-Source Ecosystem Roadmap

We are scaling this project from a standalone app into an embeddable developer tool primitive. Our upcoming pipeline focuses on:
*   [ ] Abstracting the journaling engine into a reusable npm module.
*   [ ] Creating a headless CLI variant for terminal-bound developers.
*   [ ] Implementing automated context-window optimizations for offline-first AI processing.

---

## 📄 License & Contributions

This project is open-source and available under the **MIT License**. Contributions, feature requests, and bug reports are highly encouraged to help combat industry-wide developer burnout.
