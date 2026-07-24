# AI Marketing Advisor

A final-year graduation project focused on building an explainable AI decision-support solution for small and medium-sized enterprises (SMEs). The system helps business owners understand their marketing data, identify what is working, what is underperforming, and what decisions to make based on evidence rather than intuition.

## Project Vision

Many SMEs do not have the time, budget, or technical expertise to interpret marketing analytics deeply. This project addresses that gap by providing:

- a clear and explainable recommendation engine,
- business-friendly decision labels such as STOP, IMPROVE, GROW, and WAIT,
- evidence-backed recommendations derived from campaign metrics,
- a simple interface that supports non-technical users.

The goal is to make data-driven marketing decisions accessible to SMEs, especially those that currently rely on instinct or guesswork.

## What the System Does

The platform accepts campaign performance data in CSV or Excel format and analyzes it using a rule-based Explainable AI workflow.

It generates:

- campaign decisions based on performance thresholds,
- root-cause explanations,
- recommended next actions,
- impact estimates for budget and campaign planning,
- business-style summaries for easier interpretation.

## Key Features

- Upload and analyze marketing campaign data
- Explainable decision outputs using a transparent rule-based framework
- Support for CSV and Excel ingestion
- AI-generated plain-language explanations using Gemini
- Dashboard-style interface for summaries and campaign insights
- PostgreSQL storage with pgvector support
- React + Vite frontend and FastAPI backend

## Tech Stack

### Backend
- Python
- FastAPI
- SQLAlchemy
- PostgreSQL
- Redis
- Google Gemini API

### Frontend
- React
- Vite
- React Router
- Recharts

### Infrastructure
- Docker Compose

## Project Structure

```text
backend/      FastAPI backend and decision engine
frontend/     React frontend application
test_data/    Sample CSV/Excel data for testing
docker-compose.yml   PostgreSQL and Redis services
ARCHITECTURE.md      Detailed system design and thesis rationale
TECHNICAL_AUDIT.md  Technical project audit notes
```

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/asmaeissa25/-AI-Marketing-Advisor.git
cd -AI-Marketing-Advisor
```

### 2. Start the required databases

```bash
docker compose up -d
```

### 3. Set up the backend environment

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file with the necessary environment variables, for example:

```env
DATABASE_URL=postgresql+psycopg2://myuser:mypassword@localhost:5433/ai_advisor
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-2.5-flash
```

### 4. Run the backend

```bash
uvicorn main:app --reload
```

### 5. Run the frontend

```bash
cd ../frontend
npm install
npm run dev
```

## How This Project Supports SMEs

This solution is designed for business owners and decision-makers who need more than raw analytics. It converts marketing metrics into understandable recommendations such as:

- Stop spending on a weak campaign
- Improve an underperforming campaign
- Grow a profitable one
- Wait for more data before making a decision

Instead of relying purely on intuition, the system helps users interpret performance based on measurable evidence.

## Graduation Project Context

This repository represents a final master graduation project focused on practical, explainable AI for business decision support. The platform combines:

- business-oriented AI recommendations,
- transparency in decision-making,
- practical data analysis for SMEs,
- a user-friendly decision-support interface.

## License

This project is intended for academic and portfolio demonstration purposes.

## Acknowledgements

This project was developed as part of a graduation thesis focused on applying explainable AI to real-world SME marketing decisions.
