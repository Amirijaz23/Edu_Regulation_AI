# EduReg AI Advisor

EduReg is a web app for questions about Pakistan's higher-education regulations. It uses a React/Vite frontend, a Django API, MySQL, Groq, and a local ChromaDB knowledge base.

## Run locally on Windows

Install Python 3.10+, Node.js, and MySQL 8. Create the database once:

```sql
CREATE DATABASE edureg_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

1. Configure the backend:

   ```powershell
   cd server
   copy .env.example .env
   notepad .env
   ```

   Add your MySQL password and `GROQ_API_KEY`, then save the file.

2. Install and start the API:

   ```powershell
   python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
   python -m pip install -r requirements.txt
   python manage.py migrate
   python manage.py createsuperuser
   python manage.py shell -c "from core.models import User; u=User.objects.get(username='YOUR_USERNAME'); u.role='admin'; u.save()"
   python manage.py runserver
   ```

   Replace `YOUR_USERNAME` with the superuser name you created.

3. In a second terminal, start the frontend:

   ```powershell
   cd client
   npm install
   npm run dev
   ```

   Open <http://127.0.0.1:5173>.

### Download and install the knowledge base

Before starting the API, download the knowledge-base release from [EduReg AI knowledge base](https://github.com/Amirijaz23/Edu_Regulation_AI/releases/tag/knowledge). Download the archive attached to the release and extract the `Knowledge base(ChromaDB)` folder into the project root, alongside `client` and `server`. The folder should directly contain `chroma.sqlite3` and the collection-data subfolder; avoid extracting it into an extra nested folder. The server reads this local ChromaDB data when answering questions.

The knowledge-base folder is large local data and is excluded from Git. If it was already tracked, remove it from Git once with `git rm -r --cached "Knowledge base(ChromaDB)"`; this keeps the local files.

The API warms up the local embedding model and ChromaDB when `runserver` starts (`RAG_WARMUP=true`). Model loading uses the local Hugging Face cache only by default (`EMBEDDING_MODEL_LOCAL_FILES_ONLY=true`), preventing repeated network retries. The first startup can take a little while as the model initializes. If the model is not cached, stop the server, set `EMBEDDING_MODEL_LOCAL_FILES_ONLY=false` while internet access is available so it can download once, then set it back to `true`. Groq is a remote API and is used when a question is asked; network or provider rate limits can still temporarily prevent answers even when local startup warm-up succeeds.

### How question answering works

When a user asks a question, the Django API finds relevant passages in the local ChromaDB knowledge base and sends the question and retrieved context to Groq. The assistant checks that the passages cover the question and compares apparent conflicts by regulator, scope, and effective period. It reports unresolved conflicts rather than claiming an online check or guessing which rule is current, while still answering supported parts. Groq generates an answer grounded in that context. Configure `GROQ_API_KEY` in `server/.env` as described above; the API needs network access to send requests to Groq. The default Groq model is configurable with `GROQ_MODEL`. For a quick local setup without MySQL, set `USE_SQLITE=true` in the environment before starting Django.

## Hosting

Build the frontend with `npm ci` and `npm run build`. Run the Django API from `server` after installing `requirements.txt` and applying migrations. Set production secrets and database settings using `server/.env.example`, and keep the ChromaDB directory on persistent storage. Never commit secrets or local database files.
